import { NextRequest, NextResponse } from "next/server";
import { beforeEach, describe, expect, it, vi } from "vitest";

const signOut = vi.fn();
let role: string | null = "admin";
const supabase = {
  auth: { signOut },
  from: () => ({ select: () => ({ eq: () => ({ maybeSingle: async () => ({ data: role ? { role } : null }) }) }) }),
};
let claims: { sub: string } | null = { sub: "u-1" };
vi.mock("@/lib/supabase/session", () => ({
  refreshSession: async () => ({ response: NextResponse.next(), supabase, claims }),
  carryCookies: (_from: NextResponse, to: NextResponse) => to,
}));

import { ADMIN_CLOCK_COOKIE, ADMIN_IDLE_MS, ADMIN_MAX_MS, startAdminClock } from "@/lib/admin/session-clock";
import { proxy } from "./proxy";

const call = (path: string, cookie?: string) =>
  proxy(new NextRequest(`https://shop.test${path}`, { headers: cookie ? { cookie } : {} }));
const clockCookie = (startedAgo: number, lastAgo = startedAgo) =>
  `${ADMIN_CLOCK_COOKIE}=u-1:${Date.now() - startedAgo}:${Date.now() - lastAgo}`;

beforeEach(() => {
  role = "admin";
  claims = { sub: "u-1" };
  signOut.mockReset().mockResolvedValue({});
});

describe("admin gate", () => {
  it("lets an admin with a live clock through", async () => {
    const res = await call("/admin/orders", `${ADMIN_CLOCK_COOKIE}=${startAdminClock("u-1", Date.now() - 1000)}`);
    expect(res.status).toBe(200);
    expect(signOut).not.toHaveBeenCalled();
  });

  it("renews the clock for an admin who is still working", async () => {
    const res = await call("/admin/orders", clockCookie(20 * 60_000, 5 * 60_000));
    expect(res.status).toBe(200);
    expect(res.cookies.get(ADMIN_CLOCK_COOKIE)?.value).toMatch(/^u-1:\d+:\d+$/);
  });

  it("signs an idle admin out and explains why", async () => {
    const res = await call("/admin/orders", `sb-x-auth-token=abc; ${clockCookie(ADMIN_IDLE_MS + 60_000)}`);
    expect(res.status).toBe(307);
    const to = new URL(res.headers.get("location")!);
    expect(to.pathname).toBe("/admin/login");
    expect(to.searchParams.get("expired")).toBe("idle");
    expect(to.searchParams.get("next")).toBe("/admin/orders");
    expect(signOut).toHaveBeenCalledWith({ scope: "local" });
    expect(res.cookies.get("sb-x-auth-token")?.value).toBe("");
    expect(res.cookies.get(ADMIN_CLOCK_COOKIE)?.value).toBe("");
  });

  it("ends a session older than the total limit even if it is busy", async () => {
    const res = await call("/admin/orders", clockCookie(ADMIN_MAX_MS + 60_000, 30_000));
    expect(new URL(res.headers.get("location")!).searchParams.get("expired")).toBe("limit");
  });

  it("does not trust a Supabase session that has no clock", async () => {
    const res = await call("/admin/orders", "sb-x-auth-token=abc");
    expect(res.status).toBe(307);
    expect(signOut).toHaveBeenCalled();
  });

  it("still signs out when revoking the session fails", async () => {
    signOut.mockRejectedValue(new Error("network"));
    const res = await call("/admin/orders");
    expect(res.status).toBe(307);
  });

  it("leaves the login page and the shop alone", async () => {
    expect((await call("/admin/login")).status).toBe(200);
    expect((await call("/account")).status).toBe(200);
    expect(signOut).not.toHaveBeenCalled();
  });

  it("keeps refusing a signed-in customer", async () => {
    role = "customer";
    expect((await call("/admin", `${ADMIN_CLOCK_COOKIE}=${startAdminClock("u-1", Date.now())}`)).status).toBe(403);
  });
});
