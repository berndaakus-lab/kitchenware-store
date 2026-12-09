"use server";

import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { z } from "zod";
import { safeAdminNext } from "@/lib/admin/auth";
import { errorState, formValues, type FormState } from "@/lib/admin/form-state";
import { adminClockCookieOptions, ADMIN_CLOCK_COOKIE, startAdminClock } from "@/lib/admin/session-clock";
import { allow, visitor } from "@/lib/rate-limit";
import { createClient } from "@/lib/supabase/server";

const credentials = z.object({
  email: z.string().trim().pipe(z.email("Enter the email address you signed up with.")),
  password: z.string().min(1, "Enter your password."),
});

export async function signIn(_prev: FormState, formData: FormData): Promise<FormState> {
  const values = formValues(formData);
  const parsed = credentials.safeParse(values);
  if (!parsed.success) {
    const errors: Record<string, string> = {};
    for (const issue of parsed.error.issues) errors[String(issue.path[0])] ??= issue.message;
    return errorState("Check the highlighted fields.", errors, { email: values.email ?? "" });
  }

  // Per address, per address and account, and per account from anywhere (stricter than for customers).
  if (
    !(await allow("signInVisitor")) ||
    !(await allow("signIn", `${parsed.data.email}|${await visitor()}`)) ||
    !(await allow("adminSignInAccount", parsed.data.email))
  ) {
    return errorState("Too many attempts. Please wait a few minutes and try again.", undefined, { email: parsed.data.email });
  }

  const supabase = await createClient();
  const { data, error } = await supabase.auth.signInWithPassword(parsed.data);
  if (error || !data.user) {
    return errorState("The email or password is incorrect.", undefined, { email: parsed.data.email });
  }

  // The session now lives on this client, so this read runs as the user and is subject to RLS.
  const { data: profile } = await supabase.from("profiles").select("role").eq("id", data.user.id).maybeSingle();
  if (profile?.role !== "admin") {
    // Only this session: a customer who tried the admin page stays signed in on their other devices.
    await supabase.auth.signOut({ scope: "local" });
    return errorState("This account doesn't have admin access.", undefined, { email: parsed.data.email });
  }

  // Starts the idle and 12-hour clock the proxy enforces on every admin request.
  (await cookies()).set(ADMIN_CLOCK_COOKIE, startAdminClock(data.user.id, Date.now()), adminClockCookieOptions());
  redirect(safeAdminNext(values.next));
}
