import { beforeEach, describe, expect, it, vi } from "vitest";

vi.mock("server-only", () => ({}));
vi.mock("next/navigation", () => ({
  redirect: (url: string) => {
    throw new Error(`REDIRECT ${url}`);
  },
}));
vi.mock("next/cache", () => ({ revalidatePath: vi.fn() }));
vi.mock("@/lib/env", () => ({ hasPublicSupabaseEnv: () => true }));
const allow = vi.hoisted(() => vi.fn<(name: string, subject?: string) => Promise<boolean>>(async () => true));
vi.mock("@/lib/rate-limit", () => ({ allow, visitor: async () => "203.0.113.7" }));

type Customer = { id: string; email: string | null; name: string | null } | null;
let customer: Customer = null;
vi.mock("@/lib/account/auth", () => ({ getUserId: async () => customer?.id ?? null, getCustomer: async () => customer }));

let profile: { phone?: string | null; role?: string } | null = null;
const update = vi.fn();
const eqUpdate = vi.fn();
const auth = { signInWithPassword: vi.fn(), signOut: vi.fn() };
vi.mock("@/lib/supabase/server", () => ({
  createClient: async () => ({
    auth,
    from: () => ({
      select: () => ({ eq: () => ({ maybeSingle: async () => ({ data: profile }) }) }),
      update: (v: unknown) => {
        update(v);
        return { eq: eqUpdate };
      },
    }),
  }),
}));
const deleteUser = vi.fn();
vi.mock("@/lib/supabase/admin", () => ({ createAdminClient: () => ({ auth: { admin: { deleteUser } } }) }));

import { idleAccountState } from "@/lib/account/state";
import { deleteAccount, loadCheckoutPrefill, updateProfile } from "./account";

const form = (values: Record<string, string>) => {
  const f = new FormData();
  for (const [k, v] of Object.entries(values)) f.set(k, v);
  return f;
};
const ama = { id: "u1", email: "ama@example.com", name: "Ama Mensah" };

beforeEach(() => {
  customer = null;
  profile = null;
  allow.mockReset().mockResolvedValue(true);
  update.mockReset();
  eqUpdate.mockReset().mockResolvedValue({ error: null });
  deleteUser.mockReset().mockResolvedValue({ error: null });
  auth.signInWithPassword.mockReset().mockResolvedValue({ error: null });
  auth.signOut.mockReset().mockResolvedValue({ error: null });
  vi.spyOn(console, "error").mockImplementation(() => {});
});

describe("checkout prefill", () => {
  it("gives nothing to a guest", async () => {
    expect(await loadCheckoutPrefill()).toBeNull();
  });

  it("gives a signed-in customer their saved name, phone and email", async () => {
    customer = ama;
    profile = { phone: "+233241234567" };
    expect(await loadCheckoutPrefill()).toEqual({ name: "Ama Mensah", phone: "+233241234567", email: "ama@example.com" });
  });

  it("leaves a missing phone empty", async () => {
    customer = { ...ama, name: null };
    expect(await loadCheckoutPrefill()).toEqual({ name: "", phone: "", email: "ama@example.com" });
  });
});

describe("editing details", () => {
  it("saves the name and a phone number in international format", async () => {
    customer = ama;
    const state = await updateProfile(idleAccountState, form({ name: "  Ama  K. Mensah ", phone: "024 123 4567" }));
    expect(state.status).toBe("success");
    expect(update).toHaveBeenCalledWith({ full_name: "Ama  K. Mensah", phone: "+233241234567" });
    expect(eqUpdate).toHaveBeenCalledWith("id", "u1");
  });

  it("allows removing the phone number", async () => {
    customer = ama;
    await updateProfile(idleAccountState, form({ name: "Ama", phone: "" }));
    expect(update).toHaveBeenCalledWith({ full_name: "Ama", phone: null });
  });

  it("rejects a bad name or phone and keeps what was typed", async () => {
    customer = ama;
    const state = await updateProfile(idleAccountState, form({ name: "", phone: "abc" }));
    expect(state.status).toBe("error");
    expect(state.errors?.name).toBeTruthy();
    const bad = await updateProfile(idleAccountState, form({ name: "Ama", phone: "abc" }));
    expect(bad.errors?.phone).toBeTruthy();
    expect(bad.values).toEqual({ name: "Ama", phone: "abc" });
    expect(update).not.toHaveBeenCalled();
  });

  it("needs a signed-in customer", async () => {
    const state = await updateProfile(idleAccountState, form({ name: "Ama", phone: "" }));
    expect(state.status).toBe("error");
    expect(update).not.toHaveBeenCalled();
  });
});

describe("deleting an account", () => {
  it("needs the right password", async () => {
    customer = ama;
    auth.signInWithPassword.mockResolvedValue({ error: { code: "invalid_credentials", message: "no" } });
    const state = await deleteAccount(idleAccountState, form({ password: "wrong" }));
    expect(state.errors?.password).toBeTruthy();
    expect(deleteUser).not.toHaveBeenCalled();
  });

  it("deletes the user, signs out and says so on the sign-in page", async () => {
    customer = ama;
    await expect(deleteAccount(idleAccountState, form({ password: "right" }))).rejects.toThrow("REDIRECT /login?deleted=1");
    expect(auth.signInWithPassword).toHaveBeenCalledWith({ email: "ama@example.com", password: "right" });
    expect(deleteUser).toHaveBeenCalledWith("u1");
    expect(auth.signOut).toHaveBeenCalled();
  });

  it("never deletes an owner account", async () => {
    customer = ama;
    profile = { role: "admin" };
    const state = await deleteAccount(idleAccountState, form({ password: "right" }));
    expect(state.status).toBe("error");
    expect(deleteUser).not.toHaveBeenCalled();
  });

  it("stops guessing passwords through it", async () => {
    customer = ama;
    allow.mockResolvedValue(false);
    const state = await deleteAccount(idleAccountState, form({ password: "guess" }));
    expect(state.message).toContain("Too many attempts");
    expect(auth.signInWithPassword).not.toHaveBeenCalled();
    expect(deleteUser).not.toHaveBeenCalled();
  });

  it("does not sign out when the delete fails", async () => {
    customer = ama;
    deleteUser.mockResolvedValue({ error: { message: "boom" } });
    const state = await deleteAccount(idleAccountState, form({ password: "right" }));
    expect(state.status).toBe("error");
    expect(auth.signOut).not.toHaveBeenCalled();
  });
});
