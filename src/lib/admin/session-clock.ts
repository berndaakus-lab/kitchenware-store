/**
 * How long an admin may stay signed in. A signed-in admin who stops using the admin area is signed out
 * after ADMIN_IDLE_MS, and nobody stays signed in for longer than ADMIN_MAX_MS in total, however busy.
 *
 * The clock is a cookie (userId:startedAt:lastSeen), not a database row. It is written when the admin
 * signs in and renewed by the proxy on admin requests. It is httpOnly, so scripts on the page can't
 * read it. A missing, damaged or foreign clock counts as expired, so a session cookie copied without
 * it (a stolen or old Supabase session) doesn't open the admin area.
 *
 * Pure functions, no server-only imports: the proxy and the tests both use them.
 */
export const ADMIN_CLOCK_COOKIE = "efb-admin-clock";
export const ADMIN_IDLE_MS = 30 * 60 * 1000;
export const ADMIN_MAX_MS = 12 * 60 * 60 * 1000;
/** Renew the cookie at most this often, so a busy admin doesn't rewrite it on every request. */
const RENEW_AFTER_MS = 60 * 1000;
/** Allowed difference between the server's clock and a time it wrote itself. */
const SKEW_MS = 5 * 60 * 1000;

export type ClockCheck =
  | { status: "ok"; renewed: string | null }
  | { status: "expired"; reason: "idle" | "limit" | "missing" };

export function startAdminClock(userId: string, now: number): string {
  return `${userId}:${now}:${now}`;
}

export function checkAdminClock(raw: string | undefined, userId: string, now: number): ClockCheck {
  const parts = raw?.split(":") ?? [];
  if (parts.length !== 3 || parts[0] !== userId) return { status: "expired", reason: "missing" };
  const started = Number(parts[1]);
  const last = Number(parts[2]);
  if (!Number.isFinite(started) || !Number.isFinite(last) || last < started) return { status: "expired", reason: "missing" };
  if (started > now + SKEW_MS || last > now + SKEW_MS) return { status: "expired", reason: "missing" };

  if (now - started > ADMIN_MAX_MS) return { status: "expired", reason: "limit" };
  if (now - last > ADMIN_IDLE_MS) return { status: "expired", reason: "idle" };

  return { status: "ok", renewed: now - last > RENEW_AFTER_MS ? `${userId}:${started}:${now}` : null };
}

export function adminClockCookieOptions() {
  return {
    httpOnly: true,
    sameSite: "lax" as const,
    secure: process.env.NODE_ENV === "production",
    path: "/admin",
    maxAge: Math.floor(ADMIN_MAX_MS / 1000),
  };
}
