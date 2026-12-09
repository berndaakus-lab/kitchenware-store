"use server";

import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { ADMIN_CLOCK_COOKIE } from "@/lib/admin/session-clock";
import { createClient } from "@/lib/supabase/server";

export async function signOut() {
  const supabase = await createClient();
  await supabase.auth.signOut();
  (await cookies()).set(ADMIN_CLOCK_COOKIE, "", { path: "/admin", maxAge: 0 });
  redirect("/admin/login");
}
