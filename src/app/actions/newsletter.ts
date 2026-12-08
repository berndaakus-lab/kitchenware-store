"use server";

import { hasPublicSupabaseEnv } from "@/lib/env";
import { errorState, type FormState } from "@/lib/admin/form-state";
import { allow } from "@/lib/rate-limit";
import { createAdminClient } from "@/lib/supabase/admin";

const EMAIL = /^[^@\s]+@[^@\s]+\.[^@\s]{2,}$/;

/**
 * Newsletter sign-up. The table has no public grants, so this runs with the service role and
 * only ever inserts one validated address.
 *
 * - Honeypot field `website`: bots fill it in, people never see it. Bots get a fake success.
 * - Duplicates look like success so the form can't be used to discover who is subscribed.
 * - Sign-ups are rate limited. Addresses are stored unconfirmed: nothing emails them yet, and any
 *   future mailing must confirm each address first and offer an unsubscribe link.
 */
export async function subscribeNewsletter(_prev: FormState, formData: FormData): Promise<FormState> {
  const email = String(formData.get("email") ?? "").trim().toLowerCase();
  const honeypot = String(formData.get("website") ?? "");

  if (honeypot) return { status: "success", message: "Thanks, you're on the list." };

  if (email.length > 254 || !EMAIL.test(email)) {
    return errorState("Enter a valid email address.", { email: "Enter a valid email address." }, { email });
  }
  if (!hasPublicSupabaseEnv()) {
    return errorState("Sign-up isn't available right now. Please try again later.", undefined, { email });
  }

  if (!(await allow("newsletter"))) {
    return errorState("Too many sign-ups from here. Please try again later.", undefined, { email });
  }

  try {
    const { error } = await createAdminClient()
      .from("newsletter_subscribers")
      .insert({ email, source: "website" });
    // 23505 = already subscribed. Treated as success on purpose.
    if (error && error.code !== "23505") throw error;
  } catch {
    return errorState("We couldn't save that just now. Please try again.", undefined, { email });
  }
  return { status: "success", message: "Thanks, you're on the list." };
}
