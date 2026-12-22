import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { nextStatuses } from "../../src/lib/admin/orders";
import type { OrderStatus } from "../../src/lib/orders/status";
import { as, createDb, createUser, makeAdmin, type Db } from "./harness";

let db: Db;
let admin: string;
let customer: string;
let panId: string;
let zoneId: string;
let seq = 0;

const STATUSES: OrderStatus[] = ["pending_payment", "paid", "processing", "dispatched", "delivered", "cancelled", "refunded"];

async function order(opts: { quantity?: number; phone?: string; name?: string; email?: string | null } = {}) {
  const r = await db.query<{ out_id: string; out_total_minor: number }>(
    `select * from public.create_order($1::jsonb, $2, $3, $4, $5, '1 Road', null, $6, 'GHS')`,
    [
      JSON.stringify([{ product_id: panId, quantity: opts.quantity ?? 1 }]),
      zoneId,
      opts.name ?? "Ada Obi",
      opts.phone ?? "+233241234567",
      opts.email ?? null,
      "e".repeat(64),
    ],
  );
  return { id: r.rows[0].out_id, total: r.rows[0].out_total_minor };
}

/** Paid the real way, so stock is taken and movements are written. */
async function paidOrder(opts: Parameters<typeof order>[0] = {}) {
  const o = await order(opts);
  const ref = `ADM-${++seq}`;
  await db.query(`insert into public.payments (order_id, reference, amount_minor, currency) values ($1, $2, $3, 'GHS')`, [o.id, ref, o.total]);
  await db.query(`select * from public.confirm_payment($1, $2, 'GHS', null, 'ok', null)`, [ref, o.total]);
  return o;
}

const setStatus = (
  id: string,
  to: OrderStatus,
  opts: { note?: string | null; details?: string | null; restock?: boolean; who?: string } = {},
) =>
  as(db, { userId: opts.who ?? admin }, () =>
    db.query<{ admin_set_order_status: boolean }>(`select public.admin_set_order_status($1, $2, $3, $4, $5)`, [
      id,
      to,
      opts.note === undefined ? "reason" : opts.note,
      opts.details ?? null,
      opts.restock ?? false,
    ]),
  );

const row = async (id: string) =>
  (await db.query<{ status: string; payment_status: string; needs_attention: boolean; dispatch_details: string | null; admin_note: string | null; dispatched_at: string | null }>(
    `select * from public.orders where id = $1`,
    [id],
  )).rows[0];
const events = async (id: string) =>
  (await db.query<{ from_status: string | null; to_status: string; actor_id: string | null; note: string | null }>(
    `select from_status, to_status, actor_id, note from public.order_events where order_id = $1 order by created_at`,
    [id],
  )).rows;
const stock = async () =>
  (await db.query<{ stock_quantity: number }>(`select stock_quantity from public.products where id = $1`, [panId])).rows[0].stock_quantity;

beforeAll(async () => {
  db = await createDb({ seed: true });
  admin = await createUser(db, "owner@example.com");
  await makeAdmin(db, admin);
  customer = await createUser(db, "shopper@example.com");
  panId = (await db.query<{ id: string }>(`select id from public.products where slug = 'sample-frying-pan-28'`)).rows[0].id;
  zoneId = (await db.query<{ id: string }>(`select id from public.delivery_zones limit 1`)).rows[0].id;
  await db.query(`update public.products set stock_quantity = 1000 where id = $1`, [panId]);
});
afterAll(async () => {
  await db.close();
});

describe("order status changes", () => {
  it("walks an order from paid to delivered, writing a history row each time", async () => {
    const o = await paidOrder();
    await setStatus(o.id, "processing", { note: null });
    await setStatus(o.id, "dispatched", { note: "Left the shop", details: "Rider Kofi, 024 000 0000" });
    await setStatus(o.id, "delivered", { note: null });

    const r = await row(o.id);
    expect(r.status).toBe("delivered");
    expect(r.dispatch_details).toBe("Rider Kofi, 024 000 0000");
    expect(r.dispatched_at).not.toBeNull();

    const trail = await events(o.id);
    expect(trail.map((e) => `${e.from_status ?? "none"}>${e.to_status}`)).toEqual([
      "none>pending_payment",
      "pending_payment>paid",
      "paid>processing",
      "processing>dispatched",
      "dispatched>delivered",
    ]);
    expect(trail.slice(2).every((e) => e.actor_id === admin)).toBe(true);
    expect(trail[3].note).toBe("Left the shop");
    expect(trail[4].note).toBeNull(); // one change's note never leaks into the next
  });

  it("allows exactly the moves the screen offers, from every status", async () => {
    for (const paymentStatus of ["unpaid", "paid"]) {
      for (const from of STATUSES) {
        for (const to of STATUSES) {
          const o = await order();
          await db.query(`update public.orders set status = $2, payment_status = $3 where id = $1`, [o.id, from, paymentStatus]);
          const accepted = await setStatus(o.id, to).then(
            () => true,
            () => false,
          );
          expect({ from, to, paymentStatus, accepted }).toEqual({
            from,
            to,
            paymentStatus,
            accepted: nextStatuses(from, paymentStatus).includes(to),
          });
        }
      }
    }
  });

  it("can never mark an order paid by hand", async () => {
    const o = await order();
    await expect(setStatus(o.id, "paid")).rejects.toThrow("BAD_TRANSITION");
    expect((await row(o.id)).payment_status).toBe("unpaid");
  });

  it("needs a reason to cancel or refund a paid order", async () => {
    const o = await paidOrder();
    await expect(setStatus(o.id, "cancelled", { note: "  " })).rejects.toThrow("NOTE_REQUIRED");
    await expect(setStatus(o.id, "refunded", { note: null })).rejects.toThrow("NOTE_REQUIRED");
    expect((await row(o.id)).status).toBe("paid");
  });

  it("puts stock back once when asked, and never twice", async () => {
    const before = await stock();
    const o = await paidOrder({ quantity: 3 });
    expect(await stock()).toBe(before - 3);

    const first = await setStatus(o.id, "cancelled", { restock: true });
    expect(first.rows[0].admin_set_order_status).toBe(true);
    expect(await stock()).toBe(before);

    const second = await setStatus(o.id, "refunded", { restock: true });
    expect(second.rows[0].admin_set_order_status).toBe(false);
    expect(await stock()).toBe(before);
    expect(await row(o.id)).toMatchObject({ status: "refunded", payment_status: "refunded" });
  });

  it("leaves stock alone unless asked, and has nothing to return for an unpaid order", async () => {
    const before = await stock();
    const paid = await paidOrder({ quantity: 2 });
    await setStatus(paid.id, "refunded", { restock: false });
    expect(await stock()).toBe(before - 2);

    const unpaid = await order({ quantity: 2 });
    const r = await setStatus(unpaid.id, "cancelled", { restock: true, note: null });
    expect(r.rows[0].admin_set_order_status).toBe(false);
    expect(await stock()).toBe(before - 2);
  });

  it("saves notes and clears the attention flag only when asked", async () => {
    const o = await paidOrder();
    await db.query(`update public.orders set needs_attention = true where id = $1`, [o.id]);
    const save = (note: string, resolve: boolean) =>
      as(db, { userId: admin }, () => db.query(`select public.admin_update_order($1, $2, '', $3)`, [o.id, note, resolve]));

    await save("Called the customer", false);
    expect(await row(o.id)).toMatchObject({ admin_note: "Called the customer", needs_attention: true, dispatch_details: null });
    await save("Sorted", true);
    expect(await row(o.id)).toMatchObject({ admin_note: "Sorted", needs_attention: false });
  });
});

describe("who can do what", () => {
  it("blocks customers and anonymous visitors from the admin functions", async () => {
    const o = await paidOrder();
    await expect(setStatus(o.id, "processing", { who: customer })).rejects.toThrow("Not authorised");
    await expect(
      as(db, { userId: customer }, () => db.query(`select public.admin_update_order($1, 'x', 'y', true)`, [o.id])),
    ).rejects.toThrow("Not authorised");
    await expect(as(db, "anon", () => db.query(`select * from public.admin_dashboard()`))).rejects.toThrow(/permission denied/i);

    const dash = await as(db, { userId: customer }, () => db.query(`select * from public.admin_dashboard()`));
    expect(dash.rows).toHaveLength(0);
    const list = await as(db, { userId: customer }, () => db.query(`select * from public.admin_customers()`));
    expect(list.rows).toHaveLength(0);
  });

  it("no longer lets even an admin edit an order's money directly", async () => {
    const o = await order();
    await expect(
      as(db, { userId: admin }, () => db.query(`update public.orders set payment_status = 'paid' where id = $1`, [o.id])),
    ).rejects.toThrow(/permission denied/i);
  });
});

describe("customers and dashboard", () => {
  type Customer = { latest_order_id: string; name: string; phone: string; email: string | null; order_count: number; spent_minor: number; total_count: number };
  const customers = async (q: string | null = null) =>
    (await as(db, { userId: admin }, () => db.query<Customer>(`select * from public.admin_customers($1, 100, 0)`, [q]))).rows;

  beforeAll(async () => {
    await db.query(`delete from public.payments`);
    await db.query(`delete from public.stock_movements`);
    await db.query(`delete from public.orders`);
  });

  it("groups orders by phone number with the latest details and money actually received", async () => {
    await paidOrder({ phone: "+233200000001", name: "Kwame", email: "kwame@example.com" });
    await paidOrder({ phone: "+233200000001", name: "Kwame Mensah", quantity: 2 });
    await order({ phone: "+233200000001", name: "Kwame Mensah" }); // unpaid: counted as an order, not as money
    const refunded = await paidOrder({ phone: "+233200000002", name: "Efua" });
    await setStatus(refunded.id, "refunded");

    const all = await customers();
    expect(all).toHaveLength(2);
    const kwame = all.find((c) => c.phone === "+233200000001")!;
    expect(kwame).toMatchObject({ name: "Kwame Mensah", email: "kwame@example.com", order_count: 3, spent_minor: 3 * 24_500 });
    expect(all.find((c) => c.name === "Efua")!.spent_minor).toBe(0);

    expect((await customers("mensah")).map((c) => c.name)).toEqual(["Kwame Mensah"]);
    expect((await customers("020 000 0002")).map((c) => c.name)).toEqual(["Efua"]);
    expect((await customers("kwame@")).length).toBe(1);
    expect((await customers("nobody")).length).toBe(0);
  });

  it("matches the orders table", async () => {
    const old = await paidOrder({ phone: "+233200000003" });
    await db.query(`update public.orders set paid_at = now() - interval '10 days' where id = $1`, [old.id]);
    const ancient = await paidOrder({ phone: "+233200000003" });
    await db.query(`update public.orders set paid_at = now() - interval '45 days' where id = $1`, [ancient.id]);
    await db.query(`update public.orders set needs_attention = true where id = $1`, [old.id]);

    const d = (await as(db, { userId: admin }, () => db.query<Record<string, number>>(`select * from public.admin_dashboard()`))).rows[0];
    // Paid and not refunded: Kwame's two (1 + 2 pans), the 10-day-old one and the 45-day-old one.
    expect(d).toMatchObject({
      to_fulfil: 4,
      awaiting_payment: 1,
      needs_attention: 1,
      on_the_way: 0,
      sales_today_minor: 3 * 24_500,
      sales_7d_minor: 3 * 24_500,
      sales_30d_minor: 4 * 24_500,
      paid_orders_30d: 3,
      customers: 3,
    });
  });
});

describe('marking a mismatched payment as paid', () => {
  const markPaid = (id: string, note: string | null, who = admin) =>
    as(db, { userId: who }, () => db.query(`select public.admin_mark_paid($1, $2)`, [id, note]));

  /** A payment Paystack reported with the wrong amount: confirm_payment refuses it and flags the order. */
  async function mismatched() {
    const o = await order();
    const ref = `MIS-${++seq}`;
    await db.query(`insert into public.payments (order_id, reference, amount_minor, currency) values ($1, $2, $3, 'GHS')`, [o.id, ref, o.total]);
    await db.query(`select * from public.confirm_payment($1, $2, 'GHS', null, 'ok', null)`, [ref, o.total - 100]);
    return o;
  }

  it('accepts the payment, takes stock once and records who and why', async () => {
    const o = await mismatched();
    expect((await row(o.id)).status).toBe('pending_payment');
    const before = await stock();
    await markPaid(o.id, 'Checked in Paystack: customer paid in full');
    const r = await row(o.id);
    expect(r.status).toBe('paid');
    expect(r.payment_status).toBe('paid');
    expect(r.needs_attention).toBe(false);
    expect(await stock()).toBe(before - 1);
    const last = (await events(o.id)).at(-1)!;
    expect(last.to_status).toBe('paid');
    expect(last.actor_id).toBe(admin);
    expect(last.note).toContain('Checked in Paystack');
    const pay = await db.query<{ status: string; paid_at: string | null }>(`select status, paid_at from public.payments where order_id = $1`, [o.id]);
    expect(pay.rows[0].status).toBe('success');
    expect(pay.rows[0].paid_at).not.toBeNull();
    await expect(markPaid(o.id, 'again')).rejects.toThrow('NOT_PAYABLE');
    expect(await stock()).toBe(before - 1);
  });

  it('needs a reason', async () => {
    const o = await mismatched();
    await expect(markPaid(o.id, '  ')).rejects.toThrow('NOTE_REQUIRED');
    expect((await row(o.id)).status).toBe('pending_payment');
  });

  it('refuses an order with no mismatched payment', async () => {
    const o = await order();
    await expect(markPaid(o.id, 'because')).rejects.toThrow('NO_MISMATCH');
    const p = await paidOrder();
    await expect(markPaid(p.id, 'because')).rejects.toThrow('NOT_PAYABLE');
  });

  it('refuses a cancelled order', async () => {
    const o = await mismatched();
    await setStatus(o.id, 'cancelled', { note: null });
    await expect(markPaid(o.id, 'because')).rejects.toThrow('NOT_PAYABLE');
  });

  it('is for admins only', async () => {
    const o = await mismatched();
    await expect(markPaid(o.id, 'because', customer)).rejects.toThrow();
    expect((await row(o.id)).status).toBe('pending_payment');
  });
});
