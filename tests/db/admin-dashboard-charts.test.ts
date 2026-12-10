import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { as, createDb, createUser, makeAdmin, type Db } from "./harness";

let db: Db;
let admin: string;
let customer: string;
let panId: string;
let zoneId: string;
let seq = 0;

const PAN = 24_500; // the seed's frying pan

async function order(opts: { quantity?: number; name?: string } = {}) {
  const r = await db.query<{ out_id: string; out_total_minor: number }>(
    `select * from public.create_order($1::jsonb, $2, $3, '+233241234567', null, '1 Road', null, $4, 'GHS')`,
    [JSON.stringify([{ product_id: panId, quantity: opts.quantity ?? 1 }]), zoneId, opts.name ?? "Ada Obi", "e".repeat(64)],
  );
  return { id: r.rows[0].out_id, total: r.rows[0].out_total_minor };
}

/** Paid the real way, so events and stock movements are written. `paidAt` moves the payment time. */
async function paidOrder(opts: { quantity?: number; paidAt?: string; name?: string } = {}) {
  const o = await order(opts);
  const ref = `CH-${++seq}`;
  await db.query(`insert into public.payments (order_id, reference, amount_minor, currency) values ($1, $2, $3, 'GHS')`, [o.id, ref, o.total]);
  await db.query(`select * from public.confirm_payment($1, $2, 'GHS', null, 'ok', null)`, [ref, o.total]);
  if (opts.paidAt) await db.query(`update public.orders set paid_at = ${opts.paidAt} where id = $1`, [o.id]);
  return o;
}

const asAdmin = <T extends Record<string, unknown>>(sql: string, params: unknown[] = []) =>
  as(db, { userId: admin }, () => db.query<T>(sql, params)).then((r) => r.rows);

beforeAll(async () => {
  db = await createDb({ seed: true });
  admin = await createUser(db, "owner@example.com");
  await makeAdmin(db, admin);
  customer = await createUser(db, "shopper@example.com");
  panId = (await db.query<{ id: string }>(`select id from public.products where slug = 'sample-frying-pan-28'`)).rows[0].id;
  zoneId = (await db.query<{ id: string }>(`select id from public.delivery_zones limit 1`)).rows[0].id;
  await db.query(`update public.products set stock_quantity = 1000 where id = $1`, [panId]);
  await db.query(`delete from public.payments`);
  await db.query(`delete from public.stock_movements`);
  await db.query(`delete from public.orders`);
});
afterAll(async () => {
  await db.close();
});

describe("who can read the chart figures", () => {
  const calls = [
    `select * from public.admin_sales_daily(7)`,
    `select * from public.admin_sales_change()`,
    `select * from public.admin_best_sellers(30, 5)`,
    `select * from public.admin_recent_activity(8)`,
    `select * from public.admin_recent_stock_changes(10)`,
  ];

  it("gives visitors a permission error and customers no rows", async () => {
    await paidOrder();
    for (const sql of calls) {
      await expect(as(db, "anon", () => db.query(sql))).rejects.toThrow(/permission denied/i);
      const rows = await as(db, { userId: customer }, () => db.query(sql));
      expect(rows.rows).toHaveLength(0);
    }
  });
});

describe("admin_sales_daily", () => {
  it("returns one row per day, oldest first, with empty days at zero", async () => {
    const rows = await asAdmin<{ day: string; paid_orders: number; sales_minor: number }>(`select day::text as day, paid_orders, sales_minor from public.admin_sales_daily(7)`);
    expect(rows).toHaveLength(7);
    const days = rows.map((r) => r.day);
    expect([...days].sort()).toEqual(days);
    // Only today has the one paid order from the test above.
    expect(rows.slice(0, 6).every((r) => r.paid_orders === 0 && r.sales_minor === 0)).toBe(true);
    expect(rows[6]).toMatchObject({ paid_orders: 1, sales_minor: PAN });
  });

  it("leaves out unpaid, cancelled and refunded orders and puts old payments on their own day", async () => {
    await order(); // unpaid
    const refunded = await paidOrder();
    await db.query(`update public.orders set status = 'refunded' where id = $1`, [refunded.id]);
    await paidOrder({ paidAt: `now() - interval '3 days'`, quantity: 2 });
    const rows = await asAdmin<{ paid_orders: number; sales_minor: number }>(`select * from public.admin_sales_daily(7)`);
    const total = rows.reduce((sum, r) => sum + Number(r.sales_minor), 0);
    expect(total).toBe(PAN + 2 * PAN);
    expect(rows[3]).toMatchObject({ paid_orders: 1, sales_minor: 2 * PAN });
  });

  it("agrees with the dashboard's 7 and 30 day totals", async () => {
    const dash = (await asAdmin<{ sales_7d_minor: number; sales_30d_minor: number }>(`select * from public.admin_dashboard()`))[0];
    const sum = async (n: number) =>
      (await asAdmin<{ sales_minor: number }>(`select * from public.admin_sales_daily($1)`, [n])).reduce((s, r) => s + Number(r.sales_minor), 0);
    expect(await sum(7)).toBe(Number(dash.sales_7d_minor));
    expect(await sum(30)).toBe(Number(dash.sales_30d_minor));
  });

  it("clamps the number of days", async () => {
    expect(await asAdmin(`select * from public.admin_sales_daily(0)`)).toHaveLength(1);
    expect(await asAdmin(`select * from public.admin_sales_daily(5000)`)).toHaveLength(90);
    expect(await asAdmin(`select * from public.admin_sales_daily(null)`)).toHaveLength(30);
  });

  it("counts a payment made just after Ghana midnight on the new day", async () => {
    // Ghana is UTC+0 all year, so Ghana midnight is UTC midnight.
    const today = (await db.query<{ d: string }>(`select (now() at time zone 'Africa/Accra')::date::text as d`)).rows[0].d;
    const yesterdayLate = await paidOrder({ paidAt: `((date '${today}' - 1) + time '23:59') at time zone 'Africa/Accra'` });
    const rows = await asAdmin<{ day: string; paid_orders: number }>(`select * from public.admin_sales_daily(2)`);
    expect(rows).toHaveLength(2);
    expect(rows[0].paid_orders).toBeGreaterThanOrEqual(1); // yesterday
    await db.query(`update public.orders set status = 'cancelled' where id = $1`, [yesterdayLate.id]);
  });
});

describe("admin_sales_change", () => {
  it("totals the matching earlier periods", async () => {
    await db.query(`delete from public.payments`);
    await db.query(`delete from public.orders`);
    await paidOrder({ paidAt: `now() - interval '7 days' - interval '1 minute'` }); // same weekday last week, an earlier time of day
    await paidOrder({ paidAt: `now() - interval '10 days'`, quantity: 2 }); // in the previous 7 days
    await paidOrder({ paidAt: `now() - interval '40 days'` }); // in the previous 30 days only
    await paidOrder({ paidAt: `now() - interval '90 days'` }); // too old for any comparison
    const [c] = await asAdmin<{ prev_today_minor: number; prev_7d_minor: number; prev_30d_minor: number }>(`select * from public.admin_sales_change()`);
    expect(Number(c.prev_7d_minor)).toBe(3 * PAN); // the same-weekday order also falls in the previous 7 days
    expect(Number(c.prev_30d_minor)).toBe(PAN);
    expect(Number(c.prev_today_minor)).toBe(PAN);
  });
});

describe("admin_best_sellers", () => {
  it("ranks by units, ignores cancelled orders and old orders, and respects the limit", async () => {
    await db.query(`delete from public.payments`);
    await db.query(`delete from public.orders`);
    await paidOrder({ quantity: 3 });
    await paidOrder({ quantity: 2 });
    const cancelled = await paidOrder({ quantity: 50 });
    await db.query(`update public.orders set status = 'cancelled' where id = $1`, [cancelled.id]);
    await paidOrder({ quantity: 40, paidAt: `now() - interval '60 days'` });

    const rows = await asAdmin<{ product_name: string; units: number; revenue_minor: number }>(`select * from public.admin_best_sellers(30, 5)`);
    expect(rows).toHaveLength(1);
    expect(rows[0]).toMatchObject({ units: 5, revenue_minor: 5 * PAN });
    expect(await asAdmin(`select * from public.admin_best_sellers(30, 0)`)).toHaveLength(1); // limit is clamped up to 1
  });

  it("keeps counting a product after it has been removed from the shop", async () => {
    const name = (await asAdmin<{ product_name: string }>(`select * from public.admin_best_sellers(30, 5)`))[0].product_name;
    await db.query(`update public.order_items set product_id = null`);
    const rows = await asAdmin<{ product_name: string }>(`select * from public.admin_best_sellers(30, 5)`);
    expect(rows[0].product_name).toBe(name);
  });
});

describe("admin_recent_activity", () => {
  it("lists the newest events first with the order and who made the change", async () => {
    await db.query(`delete from public.payments`);
    await db.query(`delete from public.orders`);
    const o = await paidOrder({ name: "Akosua Mensah" });
    await as(db, { userId: admin }, () =>
      db.query(`select public.admin_set_order_status($1, 'processing', 'packing', null, false)`, [o.id]),
    );
    const rows = await asAdmin<{ order_number: string; customer_name: string; to_status: string; by_staff: boolean }>(
      `select * from public.admin_recent_activity(8)`,
    );
    expect(rows.length).toBeGreaterThanOrEqual(3);
    expect(rows[0]).toMatchObject({ customer_name: "Akosua Mensah", to_status: "processing", by_staff: true });
    expect(rows.some((r) => r.to_status === "pending_payment" && r.by_staff === false)).toBe(true);
    expect(await asAdmin(`select * from public.admin_recent_activity(1)`)).toHaveLength(1);
  });
});

describe("admin_recent_stock_changes", () => {
  it("lists changes across products, newest first, with the product name", async () => {
    await as(db, { userId: admin }, () => db.query(`select public.adjust_stock($1, 12, 'restock', 'new delivery')`, [panId]));
    const rows = await asAdmin<{ product_name: string; delta: number; reason: string }>(`select * from public.admin_recent_stock_changes(5)`);
    expect(rows[0]).toMatchObject({ delta: 12, reason: "restock" });
    expect(rows[0].product_name).toMatch(/frying pan/i);
    expect(rows.length).toBeLessThanOrEqual(5);
  });
});
