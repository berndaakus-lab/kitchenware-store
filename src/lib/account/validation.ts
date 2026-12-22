import { z } from "zod";

const email = z.string().trim().toLowerCase().pipe(z.email("Enter your email address."));
// Supabase stores passwords with bcrypt, which ignores anything past 72 characters.
const newPassword = z.string().min(8, "Use at least 8 characters.").max(72, "Use 72 characters or fewer.");

export const signUpSchema = z.object({
  name: z.string().trim().min(1, "Enter your name.").max(120, "That name is too long."),
  email,
  password: newPassword,
});
export const signInSchema = z.object({ email, password: z.string().min(1, "Enter your password.") });
export const profileSchema = z.object({
  name: z.string().trim().min(1, "Enter your name.").max(120, "That name is too long."),
  phone: z.string().trim().max(40, "That phone number is too long."),
});
export const deleteAccountSchema = z.object({ password: z.string().min(1, "Enter your password to confirm.") });
export const emailSchema = z.object({ email });
export const newPasswordSchema = z.object({ password: newPassword });

/** The values carried by the links in our confirmation and password-reset emails. */
export const emailLinkSchema = z.object({
  token_hash: z.string().regex(/^[\w-]{10,200}$/),
  type: z.enum(["email", "signup", "recovery"]),
});

export function fieldErrors(error: z.ZodError): Record<string, string> {
  const errors: Record<string, string> = {};
  for (const issue of error.issues) errors[String(issue.path[0])] ??= issue.message;
  return errors;
}

/** Only follow ?next= values that point at a page of ours that needs a customer. */
export function safeAccountNext(next: string | null | undefined): string {
  return next && /^\/(account(\/[\w-]+)*|checkout)$/.test(next) ? next : "/account";
}
