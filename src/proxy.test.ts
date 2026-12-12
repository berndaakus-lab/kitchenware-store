import { NextRequest, NextResponse } from "next/server";
import { beforeEach, describe, expect, it, vi } from "vitest";

vi.mock("server-only", () => ({}));

const SECRET = "service-role-secret";
vi.mock("@/lib/env.server", () => ({ serverEnv: () => ({ SUPABASE_SERVICE_ROLE_KEY: SECRET }) }));

const signOut = vi.fn(async () => ({ error: null }));
let role: string | null = "admin";
let signedIn = true;

vi.mock("@/lib/supabase/session", () => ({
  carryCookies: (_from: NextResponse, to: NextResponse) => to,
  refreshSession: async () => ({
    response: NextResponse.next(),
    claims: signedIn ? { sub: "admin-1" } : null,
    supabase: {
      auth: { signOut },
      from: () => ({ select: () => ({ eq: () => ({ maybeSingle: async () => ({ data: role ? { role } : null }) }) }) }),
    },
  }),
}));

import { proxy } from "@/proxy";
import { IDLE_COOKIE, IDLE_LIMIT_MS, signStamp } from "@/lib/admin/idle";

const MIN = 60 * 1000;

function request(path: string, cookies: Record<string, string> = {}) {
  const header = Object.entries(cookies).map(([k, v]) => `${k}=${v}`).join("; ");
  return new NextRequest(`http://localhost:3000${path}`, { headers: header ? { cookie: header } : {} });
}
const stamp = (msAgo: number) => signStamp(Date.now() - msAgo, SECRET);
const setCookie = (res: Response, name: string) => res.headers.getSetCookie().find((c) => c.startsWith(`${name}=`));

beforeEach(() => {
  signOut.mockClear();
  role = "admin";
  signedIn = true;
});

describe("admin idle timeout (the gate)", () => {
  it("lets an admin who was active a minute ago straight in", async () => {
    const res = await proxy(request("/admin/orders", { [IDLE_COOKIE]: await stamp(MIN / 2) }));
    expect(res.status).toBe(200);
    expect(res.headers.get("location")).toBeNull();
    expect(signOut).not.toHaveBeenCalled();
  });

  it("signs the admin out after more than an hour, and sends them back to where they were", async () => {
    const res = await proxy(request("/admin/orders", { [IDLE_COOKIE]: await stamp(IDLE_LIMIT_MS + MIN), "sb-abc-auth-token": "x", "sb-abc-auth-token.1": "y", cart: "keep" }));
    expect(res.status).toBe(307);
    const to = new URL(res.headers.get("location")!);
    expect(to.pathname).toBe("/admin/login");
    expect(to.searchParams.get("reason")).toBe("idle");
    expect(to.searchParams.get("next")).toBe("/admin/orders");
    expect(signOut).toHaveBeenCalledWith({ scope: "local" });
    // Session cookies and the stamp are cleared; unrelated cookies are left alone.
    expect(setCookie(res, "sb-abc-auth-token")).toMatch(/Max-Age=0/);
    expect(setCookie(res, "sb-abc-auth-token.1")).toMatch(/Max-Age=0/);
    expect(setCookie(res, IDLE_COOKIE)).toMatch(/Max-Age=0/);
    expect(setCookie(res, "cart")).toBeUndefined();
  });

  it("applies to every admin request, including a Server Action POST", async () => {
    const req = new NextRequest("http://localhost:3000/admin/products/abc", {
      method: "POST",
      headers: { cookie: `${IDLE_COOKIE}=${await stamp(2 * IDLE_LIMIT_MS)}` },
    });
    const res = await proxy(req);
    expect(res.status).toBe(307);
    expect(new URL(res.headers.get("location")!).searchParams.get("reason")).toBe("idle");
  });

  it("signs out a stamp that was edited to look recent", async () => {
    const old = await stamp(IDLE_LIMIT_MS + MIN);
    const forged = `${Date.now()}.${old.split(".")[1]}`;
    const res = await proxy(request("/admin", { [IDLE_COOKIE]: forged }));
    expect(res.status).toBe(307);
    expect(signOut).toHaveBeenCalled();
  });

  it("starts the clock for an admin with no stamp yet, without signing them out", async () => {
    const res = await proxy(request("/admin"));
    expect(res.status).toBe(200);
    expect(setCookie(res, IDLE_COOKIE)).toMatch(/HttpOnly/i);
    expect(setCookie(res, IDLE_COOKIE)).toMatch(/Path=\/admin/);
    expect(signOut).not.toHaveBeenCalled();
  });

  it("renews the stamp when the admin is active again, and not on every request", async () => {
    const renewed = await proxy(request("/admin", { [IDLE_COOKIE]: await stamp(10 * MIN) }));
    expect(setCookie(renewed, IDLE_COOKIE)).toBeDefined();
    const untouched = await proxy(request("/admin", { [IDLE_COOKIE]: await stamp(10 * 1000) }));
    expect(setCookie(untouched, IDLE_COOKIE)).toBeUndefined();
  });

  it("leaves the shop, the login page and signed-out visitors alone", async () => {
    const old = await stamp(5 * IDLE_LIMIT_MS);
    expect((await proxy(request("/account", { [IDLE_COOKIE]: old }))).status).toBe(200);
    expect((await proxy(request("/admin/login", { [IDLE_COOKIE]: old }))).status).toBe(200);
    expect(signOut).not.toHaveBeenCalled();

    signedIn = false;
    const res = await proxy(request("/admin/orders"));
    expect(new URL(res.headers.get("location")!).searchParams.get("reason")).toBeNull();
  });

  it("still refuses a customer account before looking at the clock", async () => {
    role = "customer";
    const res = await proxy(request("/admin", { [IDLE_COOKIE]: await stamp(5 * IDLE_LIMIT_MS) }));
    expect(res.status).toBe(403);
    expect(signOut).not.toHaveBeenCalled();
  });
});
