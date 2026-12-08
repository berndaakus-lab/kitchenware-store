import { createHash } from "node:crypto";

const NUMBER = /^KW-\d{6,}$/;
const TOKEN = /^[\w-]{43}$/;

export function looksLikeOrderNumber(number: string): boolean {
  return NUMBER.test(number);
}

/** True when both look like a real order number and secret token. Cheap check before any database call. */
export function looksLikeOrderAccess(number: string, token: string): boolean {
  return NUMBER.test(number) && TOKEN.test(token);
}

/** Only this hash is stored; the token itself exists in the customer's link. */
export function hashToken(token: string): string {
  return createHash("sha256").update(token).digest("hex");
}
