import { beforeEach, describe, expect, it, vi } from "vitest";
import type { Customer } from "@/lib/account/auth";

vi.mock("server-only", () => ({}));
vi.mock("next/navigation", () => ({
  redirect: (url: string) => {
    throw new Error(`REDIRECT ${url}`);
  },
}));

let customer: Customer | null = null;
vi.mock("@/lib/account/auth", () => ({ getCustomer: async () => customer }));

const eq = vi.fn();
const update = vi.fn(() => ({ eq }));
const signOut = vi.fn(async () => ({ error: null }));
vi.mock("@/lib/supabase/server", () => ({
  createClient: async () => ({ from: () => ({ update }), auth: { signOut } }),
}));

const deleteUser = vi.fn();
let lastOrder: Record<string, unknown> | null = null;
const ordersFor = vi.fn();
const chain = {
  select: () => chain,
  eq: (_col: string, id: string) => (ordersFor(id), chain),
  order: () => chain,
  limit: () => chain,
  maybeSingle: async () => ({ data: lastOrder, error: null }),
};
vi.mock("@/lib/supabase/admin", () => ({ createAdminClient: () => ({ auth: { admin: { deleteUser } }, from: () => chain }) }));

import { idleAccountState } from "@/lib/account/state";
import { deleteAccount, getCheckoutDetails, updateProfile } from "./profile";

const form = (values: Record<string, string>) => {
  const f = new FormData();
  for (const [k, v] of Object.entries(values)) f.set(k, v);
  return f;
};
const ama: Customer = { id: "user-1", email: "ama@example.com", name: "Ama Mensah", phone: "+233241234567", isAdmin: false };

beforeEach(() => {
  customer = null;
  eq.mockReset().mockResolvedValue({ error: null });
  update.mockClear();
  signOut.mockClear();
  deleteUser.mockReset().mockResolvedValue({ data: {}, error: null });
  vi.spyOn(console, "error").mockImplementation(() => {});
});

describe("getCheckoutDetails", () => {
  it("gives guests nothing", async () => {
    expect(await getCheckoutDetails()).toBeNull();
  });

  it("gives a signed-in customer their own saved details, with blanks for anything missing", async () => {
    customer = ama;
    lastOrder = null;
    expect(await getCheckoutDetails()).toEqual({ name: "Ama Mensah", phone: "+233241234567", email: "ama@example.com", last: null });
    customer = { ...ama, name: null, phone: null };
    expect(await getCheckoutDetails()).toEqual({ name: "", phone: "", email: "ama@example.com", last: null });
  });

  it("adds where their own last order went, looked up by the signed-in id", async () => {
    customer = ama;
    lastOrder = {
      delivery_zone_id: "zone-1", delivery_kind: "station", delivery_address: "VIP, Kumasi", delivery_town: "Kumasi",
      delivery_station: "VIP", delivery_digital_address: null, alt_phone: "+233551234567",
    };
    expect((await getCheckoutDetails())?.last).toEqual({
      zoneId: "zone-1", address: "", digitalAddress: "", town: "Kumasi", station: "VIP", altPhone: "+233551234567",
    });
    expect(ordersFor).toHaveBeenLastCalledWith("user-1");
  });
});

describe("updateProfile", () => {
  it("needs someone signed in", async () => {
    const r = await updateProfile(idleAccountState, form({ name: "Ama" }));
    expect(r.status).toBe("error");
    expect(update).not.toHaveBeenCalled();
  });

  it("checks the fields before saving", async () => {
    customer = ama;
    const r = await updateProfile(idleAccountState, form({ name: "", phone: "abc" }));
    expect(r.errors).toMatchObject({ name: expect.any(String), phone: expect.any(String) });
    expect(update).not.toHaveBeenCalled();
  });

  it("saves only name and phone, for the signed-in customer's own profile", async () => {
    customer = ama;
    const r = await updateProfile(idleAccountState, form({ name: " Ama  Owusu ", phone: "020 000 0001", role: "admin", id: "someone-else" }));
    expect(r.status).toBe("success");
    expect(update).toHaveBeenCalledWith({ full_name: "Ama Owusu", phone: "+233200000001" });
    expect(eq).toHaveBeenCalledWith("id", "user-1");
  });

  it("says so when the save fails", async () => {
    customer = ama;
    eq.mockResolvedValue({ error: { code: "x", message: "boom" } });
    expect((await updateProfile(idleAccountState, form({ name: "Ama" }))).status).toBe("error");
  });
});

describe("deleteAccount", () => {
  it("does nothing without the confirmation word", async () => {
    customer = ama;
    const r = await deleteAccount(idleAccountState, form({ confirm: "yes" }));
    expect(r.errors?.confirm).toBeTruthy();
    expect(deleteUser).not.toHaveBeenCalled();
  });

  it("needs someone signed in", async () => {
    const r = await deleteAccount(idleAccountState, form({ confirm: "DELETE" }));
    expect(r.status).toBe("error");
    expect(deleteUser).not.toHaveBeenCalled();
  });

  it("refuses owner and staff accounts", async () => {
    customer = { ...ama, isAdmin: true };
    const r = await deleteAccount(idleAccountState, form({ confirm: "DELETE" }));
    expect(r.message).toMatch(/can't be deleted/);
    expect(deleteUser).not.toHaveBeenCalled();
  });

  it("deletes the signed-in customer's own account, whatever id the form sends, then signs out", async () => {
    customer = ama;
    await expect(deleteAccount(idleAccountState, form({ confirm: "delete", id: "someone-else" }))).rejects.toThrow(
      "REDIRECT /account/deleted",
    );
    expect(deleteUser).toHaveBeenCalledWith("user-1");
    expect(signOut).toHaveBeenCalled();
  });

  it("keeps the customer signed in and says so if deleting fails", async () => {
    customer = ama;
    deleteUser.mockResolvedValue({ data: null, error: { code: "x", message: "boom" } });
    const r = await deleteAccount(idleAccountState, form({ confirm: "DELETE" }));
    expect(r.status).toBe("error");
    expect(signOut).not.toHaveBeenCalled();
  });
});
