"use server";

import { redirect } from "next/navigation";
import { siteConfig } from "@/config/site";
import { getUserId } from "@/lib/account/auth";
import type { AccountState } from "@/lib/account/state";
import {
  emailLinkSchema,
  emailSchema,
  fieldErrors,
  newPasswordSchema,
  safeAccountNext,
  signInSchema,
  signUpSchema,
} from "@/lib/account/validation";
import { errorState, formValues } from "@/lib/admin/form-state";
import { hasPublicSupabaseEnv } from "@/lib/env";
import { allow, visitor } from "@/lib/rate-limit";
import { createClient } from "@/lib/supabase/server";

const UNAVAILABLE = "Accounts aren't available right now. You can still check out as a guest.";
const TOO_MANY = "Too many attempts. Please wait a few minutes and try again.";
const GENERIC = "Something went wrong. Please try again.";
const CHECK = "Check the highlighted fields.";

const isRateLimit = (code: string | undefined) => code === "over_request_rate_limit" || code === "over_email_send_rate_limit";

export async function signUp(_prev: AccountState, formData: FormData): Promise<AccountState> {
  const values = formValues(formData);
  const keep = { name: values.name ?? "", email: values.email ?? "" };
  const parsed = signUpSchema.safeParse(values);
  if (!parsed.success) return errorState(CHECK, fieldErrors(parsed.error), keep);
  if (!hasPublicSupabaseEnv()) return errorState(UNAVAILABLE, undefined, keep);

  const { name, email, password } = parsed.data;
  if (!(await allow("signUp"))) return errorState(TOO_MANY, undefined, keep);
  const supabase = await createClient();
  const { data, error } = await supabase.auth.signUp({
    email,
    password,
    options: { data: { full_name: name }, emailRedirectTo: `${siteConfig.url}/login` },
  });

  // The same answer whether or not the address already has an account, so this form can't be used to find out.
  const sent: AccountState = {
    status: "success",
    message: `Check ${email} for a link to confirm your account. If you already have one, sign in or reset your password instead.`,
  };
  if (error) {
    if (error.code === "user_already_exists" || error.code === "email_exists") return sent;
    if (error.code === "weak_password") return errorState(CHECK, { password: "Choose a stronger password." }, keep);
    if (isRateLimit(error.code)) return errorState(TOO_MANY, undefined, keep);
    if (error.code === "signup_disabled") return errorState("New accounts aren't open right now.", undefined, keep);
    console.error("signUp failed", error.code, error.message);
    return errorState(GENERIC, undefined, keep);
  }
  if (data.session) {
    // "Confirm email" is switched off in Supabase. Refuse: a confirmed address is what lets someone see
    // the guest orders placed with it.
    console.error("Sign-up returned a session. Turn on 'Confirm email' in Supabase Auth settings.");
    await supabase.auth.signOut({ scope: "local" });
    return errorState(UNAVAILABLE, undefined, keep);
  }
  return sent;
}

export async function signIn(_prev: AccountState, formData: FormData): Promise<AccountState> {
  const values = formValues(formData);
  const keep = { email: values.email ?? "" };
  const parsed = signInSchema.safeParse(values);
  if (!parsed.success) return errorState(CHECK, fieldErrors(parsed.error), keep);
  if (!hasPublicSupabaseEnv()) return errorState(UNAVAILABLE, undefined, keep);

  // Per visitor and account together (guessing one password) and per visitor overall (trying many accounts).
  // The third check is per account whatever the address, so guesses spread over many addresses still run out.
  if (
    !(await allow("signInVisitor")) ||
    !(await allow("signIn", `${parsed.data.email}|${await visitor()}`)) ||
    !(await allow("signInAccount", parsed.data.email))
  ) {
    return errorState(TOO_MANY, undefined, keep);
  }

  const supabase = await createClient();
  const { error } = await supabase.auth.signInWithPassword(parsed.data);
  if (error) {
    if (error.code === "email_not_confirmed") {
      return {
        ...errorState("Confirm your email before signing in. The link is in your inbox.", undefined, keep),
        unconfirmedEmail: parsed.data.email,
      };
    }
    return errorState(isRateLimit(error.code) ? TOO_MANY : "The email or password is incorrect.", undefined, keep);
  }
  redirect(safeAccountNext(values.next));
}

export async function resendConfirmation(_prev: AccountState, formData: FormData): Promise<AccountState> {
  const parsed = emailSchema.safeParse(formValues(formData));
  if (!parsed.success || !hasPublicSupabaseEnv()) return errorState(GENERIC);
  if (!(await allow("email")) || !(await allow("email", parsed.data.email))) return errorState(TOO_MANY);
  const supabase = await createClient();
  const { error } = await supabase.auth.resend({ type: "signup", email: parsed.data.email });
  if (error) {
    if (isRateLimit(error.code)) return errorState(TOO_MANY);
    console.error("resend failed", error.code, error.message);
  }
  return { status: "success", message: "We've sent a new link. It can take a few minutes to arrive." };
}

export async function requestPasswordReset(_prev: AccountState, formData: FormData): Promise<AccountState> {
  const values = formValues(formData);
  const keep = { email: values.email ?? "" };
  const parsed = emailSchema.safeParse(values);
  if (!parsed.success) return errorState(CHECK, fieldErrors(parsed.error), keep);
  if (!hasPublicSupabaseEnv()) return errorState(UNAVAILABLE, undefined, keep);
  // Limited per address too, so nobody can fill a stranger's inbox from many places.
  if (!(await allow("email")) || !(await allow("email", parsed.data.email))) return errorState(TOO_MANY, undefined, keep);

  const supabase = await createClient();
  const { error } = await supabase.auth.resetPasswordForEmail(parsed.data.email, {
    redirectTo: `${siteConfig.url}/account/password`,
  });
  // Always the same answer: an error here would reveal which addresses have accounts.
  if (error) console.error("resetPasswordForEmail failed", error.code, error.message);
  return {
    status: "success",
    message: `If there's an account for ${parsed.data.email}, we've sent it a link to choose a new password.`,
  };
}

/**
 * Confirms a link from an email. It runs on a button press, not when the page opens, because some
 * mail scanners open every link and would otherwise use it up before the customer does.
 */
export async function confirmEmailLink(_prev: AccountState, formData: FormData): Promise<AccountState> {
  const expired = errorState("This link has expired or has already been used.");
  const parsed = emailLinkSchema.safeParse(formValues(formData));
  if (!parsed.success) return expired;
  if (!hasPublicSupabaseEnv()) return errorState(UNAVAILABLE);

  const supabase = await createClient();
  const { error } = await supabase.auth.verifyOtp(parsed.data);
  if (error) return isRateLimit(error.code) ? errorState(TOO_MANY) : expired;
  redirect(parsed.data.type === "recovery" ? "/account/password" : "/account?welcome=1");
}

export async function updatePassword(_prev: AccountState, formData: FormData): Promise<AccountState> {
  const parsed = newPasswordSchema.safeParse(formValues(formData));
  if (!parsed.success) return errorState(CHECK, fieldErrors(parsed.error));
  if (!(await getUserId())) return errorState("Your session has ended. Ask for a new reset link, or sign in again.");

  const supabase = await createClient();
  const { error } = await supabase.auth.updateUser({ password: parsed.data.password });
  if (error) {
    if (error.code === "same_password") return errorState(CHECK, { password: "That's your current password. Choose a new one." });
    if (error.code === "weak_password") return errorState(CHECK, { password: "Choose a stronger password." });
    if (error.code === "reauthentication_needed") {
      return errorState("For your security, sign out, sign in again, then change your password.");
    }
    console.error("updateUser failed", error.code, error.message);
    return errorState(isRateLimit(error.code) ? TOO_MANY : GENERIC);
  }
  // Anyone else signed in with the old password is signed out.
  await supabase.auth.signOut({ scope: "others" });
  redirect("/account?password=updated");
}

export async function signOut(): Promise<void> {
  if (hasPublicSupabaseEnv()) {
    const supabase = await createClient();
    await supabase.auth.signOut({ scope: "local" });
  }
  redirect("/");
}
