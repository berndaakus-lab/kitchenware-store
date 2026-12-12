/**
 * Admin idle timeout. A signed "last active" stamp lives in a cookie; the proxy checks it on every
 * admin request and signs the admin out when more than IDLE_LIMIT_MS has passed since the last one.
 * Supabase alone would keep a session alive for as long as it is refreshed.
 *
 * Only requests count as activity (opening a page, saving a form), never background work, so a
 * page left open on an unattended computer cannot keep itself alive. The stamp is signed so it
 * can't be edited to buy more time. No server-only imports: the proxy and tests use this too.
 */

export const IDLE_LIMIT_MS = 60 * 60 * 1000;
export const IDLE_COOKIE = "admin_active";

// Rewrite the stamp at most once a minute, so most requests don't set a cookie.
const TOUCH_AFTER_MS = 60 * 1000;
// A stamp from the future (a wrong clock, or a forgery) is not trusted beyond this.
const CLOCK_SKEW_MS = 5 * 60 * 1000;

const hex = (buf: ArrayBuffer) => [...new Uint8Array(buf)].map((b) => b.toString(16).padStart(2, "0")).join("");

async function mac(secret: string, text: string): Promise<string> {
  const key = await crypto.subtle.importKey("raw", new TextEncoder().encode(secret), { name: "HMAC", hash: "SHA-256" }, false, ["sign"]);
  return hex(await crypto.subtle.sign("HMAC", key, new TextEncoder().encode(text)));
}

function sameText(a: string, b: string): boolean {
  if (a.length !== b.length) return false;
  let diff = 0;
  for (let i = 0; i < a.length; i++) diff |= a.charCodeAt(i) ^ b.charCodeAt(i);
  return diff === 0;
}

/** The cookie value for "active at `now`". */
export async function signStamp(now: number, secret: string): Promise<string> {
  return `${now}.${await mac(secret, `admin-active:${now}`)}`;
}

/** The time in the cookie, or null when it is malformed or was not signed with `secret`. */
export async function readStamp(value: string, secret: string): Promise<number | null> {
  const [time, signature, ...rest] = value.split(".");
  if (rest.length > 0 || !time || !signature || !/^\d{10,15}$/.test(time)) return null;
  return sameText(signature, await mac(secret, `admin-active:${time}`)) ? Number(time) : null;
}

export type IdleDecision = {
  /** Signed out for inactivity (or an unreadable stamp). */
  expired: boolean;
  /** Write a fresh stamp on the response. */
  touch: boolean;
};

/**
 * No cookie means a session that started before this check existed, or a cleared cookie: start the
 * clock now rather than lock the admin out. An unreadable or forged stamp counts as expired.
 */
export async function decideIdle(cookie: string | undefined, now: number, secret: string): Promise<IdleDecision> {
  if (cookie === undefined) return { expired: false, touch: true };
  const stamp = await readStamp(cookie, secret);
  if (stamp === null || stamp > now + CLOCK_SKEW_MS || now - stamp > IDLE_LIMIT_MS) return { expired: true, touch: false };
  return { expired: false, touch: now - stamp >= TOUCH_AFTER_MS };
}

/** Lasts a week, longer than any idle limit, so closing the browser doesn't reset the clock. */
export const idleCookieOptions = {
  httpOnly: true,
  sameSite: "lax" as const,
  secure: process.env.NODE_ENV === "production",
  path: "/admin",
  maxAge: 7 * 24 * 60 * 60,
};
