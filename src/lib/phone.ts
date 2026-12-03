/**
 * Turn what a customer typed into international format (+2348012345678), or null if it can't be
 * a phone number. Local numbers starting with 0 get the store's country code.
 * Accepts spaces, dashes, dots and brackets: "0801 234 5678", "+234 (801) 234-5678", "2348012345678".
 */
export function normalizePhone(raw: string, callingCode = "234"): string | null {
  let s = raw.trim().replace(/[\s().-]/g, "");
  if (s === "") return null;
  if (s.startsWith("00")) s = `+${s.slice(2)}`;

  let digits: string;
  if (s.startsWith("+")) {
    digits = s.slice(1);
  } else if (s.startsWith("0")) {
    digits = callingCode + s.slice(1);
  } else if (s.startsWith(callingCode) && s.length > 11) {
    digits = s; // already includes the country code
  } else {
    digits = callingCode + s;
  }

  if (!/^\d+$/.test(digits)) return null;
  // A local number we had to add the country code to needs a plausible length of its own.
  if (!s.startsWith("+") && digits.startsWith(callingCode) && digits.length - callingCode.length < 7) return null;
  const e164 = `+${digits}`;
  return /^\+[1-9][0-9]{7,14}$/.test(e164) ? e164 : null;
}
