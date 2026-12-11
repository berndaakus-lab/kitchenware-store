/**
 * Mobile Money in Ghana: the networks Paystack can charge, and how to read a customer's number.
 * Safe on both server and client: no secrets here.
 */

/** Paystack's provider codes for Ghana. */
export const MOMO_NETWORKS = ["mtn", "vod", "atl"] as const;
export type MomoNetwork = (typeof MOMO_NETWORKS)[number];

export const MOMO_NETWORK_LABEL: Record<MomoNetwork, string> = {
  mtn: "MTN MoMo",
  vod: "Telecel Cash",
  atl: "AirtelTigo Money",
};

export const isMomoNetwork = (v: unknown): v is MomoNetwork => typeof v === "string" && (MOMO_NETWORKS as readonly string[]).includes(v);

/** Mobile Money is charged in cedis only. */
export const MOMO_CURRENCY = "GHS";

/**
 * How long a customer gets to approve the prompt before a "failed" from the network is believed.
 * Networks sometimes report failure early, while the prompt is still on the customer's phone.
 */
export const MIN_APPROVAL_SECONDS = 120;

const PREFIXES: Record<MomoNetwork, string[]> = {
  mtn: ["024", "025", "053", "054", "055", "059"],
  vod: ["020", "050"],
  atl: ["026", "027", "056", "057"],
};

/**
 * A Ghana mobile number as the networks write it: 10 digits starting with 0 (0241234567).
 * Accepts spaces, dashes and the +233 / 233 country code. Returns null for anything else.
 */
export function localMomoNumber(input: string): string | null {
  let digits = input.replace(/[\s\-().]/g, "");
  if (digits.startsWith("+")) digits = digits.slice(1);
  if (!/^\d+$/.test(digits)) return null;
  if (digits.startsWith("233") && digits.length === 12) digits = `0${digits.slice(3)}`;
  else if (digits.length === 9 && !digits.startsWith("0")) digits = `0${digits}`;
  // Ghana mobile numbers start 02 or 05; 03 is a landline.
  return /^0[25]\d{8}$/.test(digits) ? digits : null;
}

/** The network a number belongs to, from its first three digits, or null when it can't be told. */
export function detectNetwork(input: string): MomoNetwork | null {
  const local = localMomoNumber(input);
  if (!local) return null;
  const prefix = local.slice(0, 3);
  for (const network of MOMO_NETWORKS) if (PREFIXES[network].includes(prefix)) return network;
  return null;
}

/** 0241234567 → 024 123 4567, easier to check by eye. */
export function spacedNumber(local: string): string {
  return local.length === 10 ? `${local.slice(0, 3)} ${local.slice(3, 6)} ${local.slice(6)}` : local;
}
