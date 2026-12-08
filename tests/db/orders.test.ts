import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { as, createDb, createUser, type Db } from "./harness";

let db: Db;
const ids: Record<string, string> = {};
const zones: Record<string, string> = {};
const HASH = "b".repeat(64);

type Result = { out_id: string; out_order_number: string; out_subtotal_minor: number; out_delivery_fee_minor: number; out_total_minor: number };

async function place(
  items: unknown,
  opts: { zone?: string; name?: string; address?: string; instructions?: string | null; hash?: string; who?: "service" | "anon" } = {},
) {
  const res = await as(db, opts.who ?? "service", () =>
    db.query<Result>(`select * from public.create_order($1::jsonb, $2, $3, $4, $5, $6, $7, $8)`, [
      JSON.stringify(items),
      opts.zone ?? zones["Local delivery"],
      opts.name ?? "Ada Obi",
      "+2348012345678",
      "ada@example.com",
      opts.address ?? "12 Marina Road",
      opts.instructions ?? null,
      opts.hash ?? HASH,
    ]),
  );
  return res.rows[0];
}

const line = (slug: string, quantity: unknown) => ({ product_id: ids[slug], quantity });
const orderCount = async () => Number((await db.query<{ n: string }>(`select count(*) as n from public.orders`)).rows[0].n);

/** The message of the raised error, plus its detail and hint. */
async function failure(promise: Promise<unknown>) {
  try {
    await promise;
  } catch (e) {
    const err = e as Error & { detail?: string; hint?: string };
    return { message: err.message, detail: err.detail, hint: err.hint };
  }
  throw new Error("expected create_order to fail");
}

beforeAll(async () => {
  db = await createDb({ seed: true });
  const products = await db.query<{ id: string; slug: string }>(`select id, slug from public.products`);
  for (const p of products.rows) ids[p.slug] = p.id;
  const z = await db.query<{ id: string; name: string }>(`select id, name from public.delivery_zones`);
  for (const r of z.rows) zones[r.name] = r.id;
  // The seed charges no delivery. These tests are about the fee mechanism, so give two zones fees,
  // the way a store that charged for delivery would.
  await db.query(`update public.delivery_zones set fee_minor = 1500, free_over_minor = 50000 where name = 'Local delivery'`);
  await db.query(`update public.delivery_zones set fee_minor = 3500, free_over_minor = null where name = 'Nearby towns'`);
  await db.query(`insert into public.products (slug, name, price_minor, status) values ('hidden-draft', 'Draft', 100, 'draft')`);
  ids["hidden-draft"] = (await db.query<{ id: string }>(`select id from public.products where slug = 'hidden-draft'`)).rows[0].id;
});

afterAll(async () => {
  await db.close();
});

describe("create_order pricing", () => {
  it("prices from the catalogue and snapshots names and prices", async () => {
    const r = await place([line("sample-frying-pan-28", 2), line("sample-utensil-set", 1)]);
    // 2 x 24,500 + 12,500 = 61,500 > free-delivery threshold of 50,000
    expect(r.out_subtotal_minor).toBe(2 * 24_500 + 12_500);
    expect(r.out_delivery_fee_minor).toBe(0);
    expect(r.out_total_minor).toBe(r.out_subtotal_minor);
    expect(r.out_order_number).toMatch(/^KW-\d{6}$/);

    const order = (await db.query<Record<string, unknown>>(`select * from public.orders where id = $1`, [r.out_id])).rows[0];
    expect(order).toMatchObject({
      status: "pending_payment",
      payment_status: "unpaid",
      customer_name: "Ada Obi",
      delivery_zone_name: "Local delivery",
      access_token_hash: HASH,
      currency: "NGN",
    });

    const items = (await db.query<{ product_name: string; unit_price_minor: number; quantity: number; line_total_minor: number }>(
      `select product_name, unit_price_minor, quantity, line_total_minor from public.order_items where order_id = $1 order by product_name`,
      [r.out_id],
    )).rows;
    expect(items).toEqual([
      { product_name: "Frying pan, 28 cm", unit_price_minor: 24_500, quantity: 2, line_total_minor: 49_000 },
      { product_name: "Utensil set of 5", unit_price_minor: 12_500, quantity: 1, line_total_minor: 12_500 },
    ]);
  });

  it("ignores any price a caller sends along with an item", async () => {
    const r = await place([{ ...line("sample-utensil-set", 1), price_minor: 1, unit_price_minor: 1, price: 1 }]);
    expect(r.out_subtotal_minor).toBe(12_500);
  });

  it("merges duplicate lines for the same product", async () => {
    const r = await place([line("sample-utensil-set", 1), line("sample-utensil-set", 2)]);
    expect(r.out_subtotal_minor).toBe(3 * 12_500);
    const n = await db.query<{ n: string }>(`select count(*) as n from public.order_items where order_id = $1`, [r.out_id]);
    expect(Number(n.rows[0].n)).toBe(1);
  });

  it("does not take stock until payment (Phase 5)", async () => {
    const before = (await db.query<{ stock_quantity: number }>(`select stock_quantity from public.products where slug = 'sample-glass-jars-4'`)).rows[0];
    await place([line("sample-glass-jars-4", 3)]);
    const after = (await db.query<{ stock_quantity: number }>(`select stock_quantity from public.products where slug = 'sample-glass-jars-4'`)).rows[0];
    expect(after.stock_quantity).toBe(before.stock_quantity);
  });
});

describe("delivery fee follows the zone", () => {
  const small = () => [line("sample-utensil-set", 1)]; // 12,500

  it("charges each zone's own fee below the free threshold", async () => {
    expect((await place(small(), { zone: zones["Local delivery"] })).out_delivery_fee_minor).toBe(1_500);
    expect((await place(small(), { zone: zones["Nearby towns"] })).out_delivery_fee_minor).toBe(3_500);
    expect((await place(small(), { zone: zones["Store pickup"] })).out_delivery_fee_minor).toBe(0);
  });

  it("makes delivery free at or above the zone threshold, not just above it", async () => {
    // 5,000,000 minor = 50,000.00 exactly: two pans (2 x 24,500) + 1,000 is below; build an exact one.
    await db.query(`insert into public.products (slug, name, price_minor, status, stock_quantity) values ('exact-50k', 'Exact', 50000, 'active', 5)`);
    ids["exact-50k"] = (await db.query<{ id: string }>(`select id from public.products where slug = 'exact-50k'`)).rows[0].id;
    expect((await place([line("exact-50k", 1)])).out_delivery_fee_minor).toBe(0);
    await db.query(`update public.products set price_minor = 49999 where slug = 'exact-50k'`);
    expect((await place([line("exact-50k", 1)])).out_delivery_fee_minor).toBe(1_500);
  });

  it("applies no free threshold to a zone that has none", async () => {
    const r = await place([line("sample-stock-pot-6l", 2)], { zone: zones["Nearby towns"] }); // 770.00 > 500.00
    expect(r.out_delivery_fee_minor).toBe(3_500);
    expect(r.out_total_minor).toBe(r.out_subtotal_minor + 3_500);
  });

  it("rejects an unknown or switched-off zone", async () => {
    expect((await failure(place([line("sample-utensil-set", 1)], { zone: "11111111-1111-1111-1111-111111111111" }))).message).toBe("BAD_ZONE");
    await db.query(`update public.delivery_zones set is_active = false where name = 'Nearby towns'`);
    expect((await failure(place([line("sample-utensil-set", 1)], { zone: zones["Nearby towns"] }))).message).toBe("BAD_ZONE");
    await db.query(`update public.delivery_zones set is_active = true where name = 'Nearby towns'`);
  });
});

describe("tampered or invalid requests are rejected", () => {
  it("rejects empty and malformed carts", async () => {
    expect((await failure(place([]))).message).toBe("EMPTY_CART");
    expect((await failure(place({ not: "an array" }))).message).toBe("EMPTY_CART");
    expect((await failure(place(Array.from({ length: 51 }, () => line("sample-utensil-set", 1))))).message).toBe("TOO_MANY_LINES");
    expect((await failure(place([{ product_id: "not-a-uuid", quantity: 1 }]))).message).toBe("BAD_ITEM");
    expect((await failure(place(["text"]))).message).toBe("BAD_ITEM");
  });

  it.each([0, -1, 100, 1000, 1.5, "1.5", "abc", null, "1e2"])("rejects quantity %j", async (q) => {
    expect((await failure(place([line("sample-utensil-set", q)]))).message).toBe("BAD_QUANTITY");
  });

  it("rejects when merged duplicates pass the per-product limit", async () => {
    const f = await failure(place([line("sample-utensil-set", 60), line("sample-utensil-set", 60)]));
    expect(f.message).toBe("BAD_QUANTITY");
  });

  it("rejects unknown, draft, archived and switched-off products", async () => {
    const unknown = { product_id: "22222222-2222-2222-2222-222222222222", quantity: 1 };
    expect((await failure(place([unknown]))).message).toBe("ITEM_UNAVAILABLE");
    const draft = await failure(place([line("hidden-draft", 1)]));
    expect(draft).toMatchObject({ message: "ITEM_UNAVAILABLE", detail: ids["hidden-draft"] });

    await db.query(`update public.products set status = 'archived' where slug = 'sample-utensil-set'`);
    expect((await failure(place([line("sample-utensil-set", 1)]))).message).toBe("ITEM_UNAVAILABLE");
    await db.query(`update public.products set status = 'active', is_available = false where slug = 'sample-utensil-set'`);
    expect((await failure(place([line("sample-utensil-set", 1)]))).message).toBe("ITEM_UNAVAILABLE");
    await db.query(`update public.products set is_available = true where slug = 'sample-utensil-set'`);
  });

  it("rejects more than is in stock and reports how many are left", async () => {
    const f = await failure(place([line("sample-chef-knife-20", 9)])); // seed stock is 8
    expect(f).toMatchObject({ message: "INSUFFICIENT_STOCK", detail: ids["sample-chef-knife-20"], hint: "8" });
    const out = await failure(place([line("sample-chopping-board", 1)])); // seed stock is 0
    expect(out).toMatchObject({ message: "INSUFFICIENT_STOCK", hint: "0" });
    const merged = await failure(place([line("sample-chef-knife-20", 5), line("sample-chef-knife-20", 5)]));
    expect(merged.message).toBe("INSUFFICIENT_STOCK");
  });

  it("allows any quantity for products that do not track stock", async () => {
    await db.query(`update public.products set track_inventory = false where slug = 'sample-chopping-board'`);
    expect((await place([line("sample-chopping-board", 3)])).out_subtotal_minor).toBe(3 * 14_500);
    await db.query(`update public.products set track_inventory = true where slug = 'sample-chopping-board'`);
  });

  it("rejects bad customer input", async () => {
    expect((await failure(place([line("sample-utensil-set", 1)], { name: "   " }))).message).toBe("BAD_INPUT");
    expect((await failure(place([line("sample-utensil-set", 1)], { name: "x".repeat(121) }))).message).toBe("BAD_INPUT");
    expect((await failure(place([line("sample-utensil-set", 1)], { address: "" }))).message).toBe("BAD_INPUT");
    expect((await failure(place([line("sample-utensil-set", 1)], { instructions: "x".repeat(501) }))).message).toBe("BAD_INPUT");
    expect((await failure(place([line("sample-utensil-set", 1)], { hash: "short" }))).message).toBe("BAD_INPUT");
  });

  it("leaves nothing behind when a later line fails", async () => {
    const orders = await orderCount();
    const items = Number((await db.query<{ n: string }>(`select count(*) as n from public.order_items`)).rows[0].n);
    await failure(place([line("sample-utensil-set", 1), line("sample-chopping-board", 1)]));
    expect(await orderCount()).toBe(orders);
    expect(Number((await db.query<{ n: string }>(`select count(*) as n from public.order_items`)).rows[0].n)).toBe(items);
  });
});

describe("who may create orders", () => {
  it("is limited to the server (service role)", async () => {
    await expect(place([line("sample-utensil-set", 1)], { who: "anon" })).rejects.toThrow(/permission denied/);
    const user = await createUser(db, "shopper@example.com");
    await expect(
      as(db, { userId: user }, () =>
        db.query(`select * from public.create_order($1::jsonb, $2, 'A', '+2348012345678', null, 'x', null, $3)`, [
          JSON.stringify([line("sample-utensil-set", 1)]), zones["Local delivery"], HASH,
        ]),
      ),
    ).rejects.toThrow(/permission denied/);
  });

  it("links the order to a signed-in customer when the server passes one", async () => {
    const user = await createUser(db, "member@example.com");
    const res = await as(db, "service", () =>
      db.query<Result>(
        `select * from public.create_order($1::jsonb, $2, 'Ada', '+2348012345678', null, '1 Road', null, $3, 'NGN', $4)`,
        [JSON.stringify([line("sample-utensil-set", 1)]), zones["Local delivery"], HASH, user],
      ),
    );
    const own = await as(db, { userId: user }, () =>
      db.query<{ order_number: string }>(`select order_number from public.my_orders()`),
    );
    expect(own.rows.map((r) => r.order_number)).toEqual([res.rows[0].out_order_number]);
  });
});
