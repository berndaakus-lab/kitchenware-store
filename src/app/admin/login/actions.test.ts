import { beforeEach, describe, expect, it, vi } from "vitest";

vi.mock("server-only", () => ({}));
vi.mock("next/navigation", () => ({
  redirect: (url: string) => {
    throw new Error(`REDIRECT ${url}`);
  },
}));
const jar = vi.hoisted(() => ({ set: vi.fn() }));
vi.mock("next/headers", () => ({ cookies: async () => jar }));
const allow = vi.hoisted(() => vi.fn<(name: string, subject?: string) => Promise<boolean>>(async () => true));
vi.mock("@/lib/rate-limit", () => ({ allow, visitor: async () => "203.0.113.7" }));

const signInWithPassword = vi.fn();
const signOut = vi.fn();
let role: string | null = "admin";
vi.mock("@/lib/supabase/server", () => ({
  createClient: async () => ({
    auth: { signInWithPassword, signOut },
    from: () => ({ select: () => ({ eq: () => ({ maybeSingle: async () => ({ data: role ? { role } : null }) }) }) }),
  }),
}));

import { idleState } from "@/lib/admin/form-state";
import { ADMIN_CLOCK_COOKIE } from "@/lib/admin/session-clock";
import { signIn } from "./actions";

const form = (values: Record<string, string>) => {
  const f = new FormData();
  for (const [k, v] of Object.entries(values)) f.set(k, v);
  return f;
};
const login = { email: "Owner@Example.com", password: "correct horse", next: "/admin/orders" };

beforeEach(() => {
  role = "admin";
  allow.mockReset().mockResolvedValue(true);
  jar.set.mockReset();
  signInWithPassword.mockReset().mockResolvedValue({ data: { user: { id: "u-1" } }, error: null });
  signOut.mockReset().mockResolvedValue({});
});

describe("admin sign in", () => {
  it("starts the session clock for an admin", async () => {
    await expect(signIn(idleState, form(login))).rejects.toThrow("REDIRECT /admin/orders");
    const [name, value, options] = jar.set.mock.calls[0];
    expect(name).toBe(ADMIN_CLOCK_COOKIE);
    expect(value).toMatch(/^u-1:\d+:\d+$/);
    expect(options).toMatchObject({ httpOnly: true, sameSite: "lax", path: "/admin" });
  });

  it("starts no clock for a customer, and signs them out of this session only", async () => {
    role = "customer";
    const state = await signIn(idleState, form(login));
    expect(state.message).toContain("doesn't have admin access");
    expect(jar.set).not.toHaveBeenCalled();
    expect(signOut).toHaveBeenCalledWith({ scope: "local" });
  });

  it("locks the account after too many tries from anywhere, before Supabase is asked", async () => {
    allow.mockImplementation(async (name) => name !== "adminSignInAccount");
    const state = await signIn(idleState, form(login));
    expect(state.message).toContain("Too many attempts");
    expect(allow).toHaveBeenCalledWith("adminSignInAccount", "Owner@Example.com");
    expect(signInWithPassword).not.toHaveBeenCalled();
    expect(jar.set).not.toHaveBeenCalled();
  });
});
