import { describe, expect, it } from "vitest";
import { ADMIN_IDLE_MS, ADMIN_MAX_MS, checkAdminClock, startAdminClock } from "./session-clock";

const user = "0f6c1e0e-1111-4222-8333-444455556666";
const t0 = 1_800_000_000_000;

describe("admin session clock", () => {
  it("accepts a fresh sign-in without rewriting the cookie", () => {
    expect(checkAdminClock(startAdminClock(user, t0), user, t0 + 5_000)).toEqual({ status: "ok", renewed: null });
  });

  it("renews the last-seen time once a minute has passed", () => {
    const result = checkAdminClock(startAdminClock(user, t0), user, t0 + 5 * 60_000);
    expect(result).toEqual({ status: "ok", renewed: `${user}:${t0}:${t0 + 5 * 60_000}` });
  });

  it("expires after the idle limit", () => {
    expect(checkAdminClock(startAdminClock(user, t0), user, t0 + ADMIN_IDLE_MS + 1)).toEqual({ status: "expired", reason: "idle" });
    expect(checkAdminClock(startAdminClock(user, t0), user, t0 + ADMIN_IDLE_MS - 1).status).toBe("ok");
  });

  it("keeps a busy admin signed in, but only up to the total limit", () => {
    // Active every 10 minutes for just under 12 hours.
    const nearEnd = t0 + ADMIN_MAX_MS - 60_000;
    expect(checkAdminClock(`${user}:${t0}:${nearEnd - 10 * 60_000}`, user, nearEnd).status).toBe("ok");
    // Active a minute ago, but the sign-in is older than 12 hours.
    const past = t0 + ADMIN_MAX_MS + 60_000;
    expect(checkAdminClock(`${user}:${t0}:${past - 60_000}`, user, past)).toEqual({ status: "expired", reason: "limit" });
  });

  it("treats a missing, damaged, foreign or future clock as expired", () => {
    const now = t0 + 1000;
    for (const raw of [undefined, "", "garbage", `${user}:abc:def`, `${user}:${t0}`, `${user}:${t0 + 10}:${t0}`, `other:${t0}:${t0}`, `${user}:${now + 3_600_000}:${now + 3_600_000}`]) {
      expect(checkAdminClock(raw, user, now)).toEqual({ status: "expired", reason: "missing" });
    }
  });
});
