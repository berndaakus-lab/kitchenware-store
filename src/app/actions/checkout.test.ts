import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
import { createDb, createUser, type Db } from "../../../tests/db/harness";

vi.mock("server-only", () => ({}));
vi.mock("next/navigation", () => ({
  redirect: (url: string) => {
    throw new Error(`REDIRECT ${url}`);
  },
}));
vi.mock("@/lib/env", () => ({ hasPublicSupabaseEnv: () => true }));
vi.mock("@/lib/rate-limit", () => ({ allow: async () => true }));

let signedInAs: string | null = null;
vi.mock("@/lib/account/auth", () => ({ getUserId: async () => signedInAs }));

let db: Db;
let failWith: { message: string; details?: string; hint?: string } | null = null;

// The action's service-role client, backed by the real create_order function in an in-process database.
vi.mock("@/lib/supabase/admin", () => ({
  createAdminClient: () => ({
    rpc: async (name: string, a: Record<string, unknown>) => {
      if (failWith) return { data: null, error: failWith };
      try {
        const res = await db.query(
          `select * from public.${name}($1::jsonb, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11)`,
          [JSON.stringify(a.p_items), a.p_zone_id, a.p_customer_name, a.p_customer_phone, a.p_customer_email, a.p_address, a.p_instructions, a.p_access_token_hash, a.p_currency, a.p_user_id, a.p_notify],
        );
        return { data: res.rows, error: null };
      } catch (e) {
        const err = e as Error & { detail?: string; hint?: string };
        return { data: null, error: { message: err.message, details: err.detail, hint: err.hint } };
      }
    },
  }),
}));

import { idleOrderState } from "@/lib/checkout/state";
import { placeOrder } from "./checkout";

let panId: string;
let zoneId: string;

function form(over: Record<string, string> = {}) {
  const f = new FormData();
  const base: Record<string, string> = {
    items: JSON.stringify([{ id: panId, quantity: 2 }]),
    zoneId,
    name: "Ada Obi",
    phone: "024 123 4567",
    email: "ada@example.com",
    address: "12 Marina Road",
    instructions: "",
    ...over,
  };
  for (const [k, v] of Object.entries(base)) f.set(k, v);
  return f;
}

async function submit(f: FormData) {
  try {
    return { state: await placeOrder(idleOrderState, f), redirect: null as string | null };
  } catch (e) {
    const m = /^REDIRECT (.*)$/.exec((e as Error).message);
    if (!m) throw e;
    return { state: null, redirect: m[1] };
  }
}

beforeAll(async () => {
  db = await createDb({ seed: true });
  panId = (await db.query<{ id: string }>(`select id from public.products where slug = 'sample-frying-pan-28'`)).rows[0].id;
  // The seed charges no delivery; this suite checks the fee mechanism, so give the zone a fee.
  await db.query(`update public.delivery_zones set fee_minor = 1500, free_over_minor = 50000 where name = 'Local delivery'`);
  zoneId = (await db.query<{ id: string }>(`select id from public.delivery_zones where name = 'Local delivery'`)).rows[0].id;
});
beforeEach(() => {
  failWith = null;
  signedInAs = null;
});
afterAll(async () => {
  await db.close();
});

describe("placeOrder", () => {
  it("creates the order, stores only a hash of the access token and redirects to the private link", async () => {
    const { redirect } = await submit(form());
    const m = /^\/orders\/(KW-\d{6})\?t=([\w-]{43})&placed=1$/.exec(redirect ?? "");
    expect(m, redirect ?? "no redirect").not.toBeNull();
    const [, number, token] = m!;

    const order = (await db.query<{ access_token_hash: string; customer_phone: string; total_minor: number; status: string }>(
      `select access_token_hash, customer_phone, total_minor, status from public.orders where order_number = $1`,
      [number],
    )).rows[0];
    expect(order.access_token_hash).toHaveLength(64);
    expect(order.access_token_hash).not.toContain(token);
    expect(order.customer_phone).toBe("+233241234567");
    expect(order.status).toBe("pending_payment");
    expect(order.total_minor).toBe(2 * 24_500 + 1_500); // 490.00 is just under the 500.00 free-delivery threshold
  });

  it("links the order to the signed-in customer, ignoring any id sent in the form", async () => {
    const ownerOf = async (redirect: string | null) =>
      (await db.query<{ user_id: string | null }>(
        `select user_id from public.orders where order_number = $1`,
        [/KW-\d{6}/.exec(redirect ?? "")![0]],
      )).rows[0].user_id;
    const member = await createUser(db, "member@example.com");

    expect(await ownerOf((await submit(form({ user_id: member, p_user_id: member }))).redirect)).toBeNull();
    signedInAs = member;
    expect(await ownerOf((await submit(form())).redirect)).toBe(member);
  });

  it("records whether the customer asked for order messages", async () => {
    const choiceOf = async (redirect: string | null) =>
      (await db.query<{ notify: boolean }>(`select notify from public.orders where order_number = $1`, [
        /KW-\d{6}/.exec(redirect ?? "")![0],
      ])).rows[0].notify;
    expect(await choiceOf((await submit(form({ notify: "on" }))).redirect)).toBe(true);
    expect(await choiceOf((await submit(form())).redirect)).toBe(false);
  });

  it("returns field errors without touching the database", async () => {
    const before = Number((await db.query<{ n: string }>(`select count(*) as n from public.orders`)).rows[0].n);
    const { state } = await submit(form({ name: "", phone: "nope" }));
    expect(state?.status).toBe("error");
    expect(Object.keys(state?.errors ?? {}).sort()).toEqual(["name", "phone"]);
    expect(state?.values?.address).toBe("12 Marina Road");
    expect(Number((await db.query<{ n: string }>(`select count(*) as n from public.orders`)).rows[0].n)).toBe(before);
  });

  it("ignores a price smuggled into the cart payload", async () => {
    const items = JSON.stringify([{ id: panId, quantity: 1, price: 1, priceMinor: 1, unit_price_minor: 1 }]);
    const { redirect } = await submit(form({ items }));
    const number = /\/orders\/(KW-\d{6})/.exec(redirect ?? "")![1];
    const row = (await db.query<{ unit_price_minor: number }>(
      `select oi.unit_price_minor from public.order_items oi join public.orders o on o.id = oi.order_id where o.order_number = $1`,
      [number],
    )).rows[0];
    expect(row.unit_price_minor).toBe(24_500);
  });

  it("refuses quantities above stock and tells the customer which item", async () => {
    const { state, redirect } = await submit(form({ items: JSON.stringify([{ id: panId, quantity: 99 }]) }));
    expect(redirect).toBeNull();
    expect(state?.message).toMatch(/enough of one item/);
    expect(state?.issues).toEqual([{ productId: panId, kind: "stock", available: 24 }]);
  });

  it("refuses unknown products and a bad delivery zone", async () => {
    const unknown = await submit(form({ items: JSON.stringify([{ id: "33333333-3333-3333-3333-333333333333", quantity: 1 }]) }));
    expect(unknown.state?.issues?.[0].kind).toBe("unavailable");
    const zone = await submit(form({ zoneId: "44444444-4444-4444-4444-444444444444" }));
    expect(zone.state?.message).toMatch(/delivery option/);
  });

  it("shows a calm message for unexpected failures and never leaks the cause", async () => {
    failWith = { message: "connection reset by peer at 10.0.0.5" };
    const { state } = await submit(form());
    expect(state?.message).toMatch(/Nothing has been charged/);
    expect(state?.message).not.toMatch(/10\.0\.0\.5/);
  });

  it("silently refuses submissions that fill the honeypot field", async () => {
    const before = Number((await db.query<{ n: string }>(`select count(*) as n from public.orders`)).rows[0].n);
    const { state, redirect } = await submit(form({ website: "http://spam.example" }));
    expect(redirect).toBeNull();
    expect(state?.status).toBe("error");
    expect(Number((await db.query<{ n: string }>(`select count(*) as n from public.orders`)).rows[0].n)).toBe(before);
  });
});
