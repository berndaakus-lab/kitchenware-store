import { normalizePhone } from "@/lib/phone";

export type ProfileInput = { name: string; phone: string | null };

/** Checks the "Your details" form. The phone number is optional; when given it is stored in international form. */
export function parseProfile(
  values: Record<string, string | undefined>,
  callingCode: string,
): { ok: true; data: ProfileInput } | { ok: false; errors: Record<string, string> } {
  const errors: Record<string, string> = {};
  const name = (values.name ?? "").trim().replace(/\s+/g, " ");
  if (!name) errors.name = "Enter your name.";
  else if (name.length > 120) errors.name = "That name is too long.";

  const rawPhone = (values.phone ?? "").trim();
  const phone = rawPhone ? normalizePhone(rawPhone, callingCode) : null;
  if (rawPhone && !phone) errors.phone = "Enter a phone number we can reach you on, like 024 123 4567, or leave it empty.";

  return Object.keys(errors).length ? { ok: false, errors } : { ok: true, data: { name, phone } };
}

/** The word a customer types to confirm they want their account deleted. */
export const DELETE_WORD = "DELETE";
export const isDeleteConfirmed = (typed: string | undefined) => (typed ?? "").trim().toUpperCase() === DELETE_WORD;
