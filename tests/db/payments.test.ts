import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { as, createDb, type Db } from "./harness";

let db: Db;
const ids: Record<string, string> = {};
let zoneId: string;
let seq = 0;

type Confirm = { out_result: string; out_order_id: string | null; out_order_number: string | null; out_stock_changed: boolean };

/** An unpaid order for the given lines, with one pending payment for its total. */
async function orderWithPayment(lines: { slug: string; quantity: number }[]) {
  const res = await as(db, "service", () =>
    db.query<{ out_id: string; out_total_minor: number }>(
      `select * from public.create_order($1::jsonb, $2, 'Ada Obi', '+2348012345678', null, '12 Marina Road', null, $3)`,
      [JSON.stringify(lines.map((l) => ({ product_id: ids[l.slug], quantity: l.quantity }))), zoneId, "c".repeat(64)],
    ),
  );
  const { out_id: orderId, out_total_minor: total } = res.rows[0];
  const reference = await addPayment(orderId, total);
  return { orderId, total, reference };
}

async function addPayment(orderId: string, amount: number, currency = "NGN") {
  const reference = `KW-TEST-${++seq}`;
  await db.query(`insert into public.payments (order_id, reference, amount_minor, currency) values ($1, $2, $3, $4)`, [
    orderId,
    reference,
    amount,
    currency,
  ]);
  return reference;
}

async function confirm(reference: string, amount: number, currency = "NGN") {
  const r = await as(db, "service", () =>
    db.query<Confirm>(`select * from public.confirm_payment($1, $2, $3, 'tx-1', 'Successful', '{"ok":true}'::jsonb)`, [
      reference,
      amount,
      currency,
    ]),
  );
  return r.rows[0];
}

const stock = async (slug: string) =>
  (await db.query<{ stock_quantity: number }>(`select stock_quantity from public.products where id = $1`, [ids[slug]])).rows[0].stock_quantity;
const order = async (id: string) =>
  (await db.query<{ status: string; payment_status: string; needs_attention: boolean; paid_at: string | null; admin_note: string | null }>(
    `select status, payment_status, needs_attention, paid_at, admin_note from public.orders where id = $1`,
    [id],
  )).rows[0];
const paymentsRows = async (orderId: string) =>
  (await db.query<{ status: string }>(`select status from public.payments where order_id = $1`, [orderId])).rows;
const movements = async (orderId: string) =>
  (await db.query<{ product_id: string; delta: number; reason: string }>(`select product_id, delta, reason from public.stock_movements where order_id = $1`, [orderId])).rows;

beforeAll(async () => {
  db = await createDb({ seed: true });
  const products = await db.query<{ id: string; slug: string }>(`select id, slug from public.products`);
  for (const p of products.rows) ids[p.slug] = p.id;
  zoneId = (await db.query<{ id: string }>(`select id from public.delivery_zones limit 1`)).rows[0].id;
});

afterAll(async () => {
  await db.close();
});

describe("confirm_payment", () => {
  it("marks the order paid, takes stock and records the movement", async () => {
    const before = await stock("sample-frying-pan-28");
    const { orderId, total, reference } = await orderWithPayment([{ slug: "sample-frying-pan-28", quantity: 2 }]);

    const r = await confirm(reference, total);
    expect(r.out_result).toBe("confirmed");
    expect(r.out_stock_changed).toBe(true);

    expect(await order(orderId)).toMatchObject({ status: "paid", payment_status: "paid", needs_attention: false });
    expect((await order(orderId)).paid_at).not.toBeNull();
    expect(await stock("sample-frying-pan-28")).toBe(before - 2);
    expect(await movements(orderId)).toEqual([{ product_id: ids["sample-frying-pan-28"], delta: -2, reason: "sale" }]);

    const pay = (await db.query<{ status: string; provider_transaction_id: string; paid_at: string | null }>(
      `select status, provider_transaction_id, paid_at from public.payments where reference = $1`,
      [reference],
    )).rows[0];
    expect(pay.status).toBe("success");
    expect(pay.provider_transaction_id).toBe("tx-1");
    expect(pay.paid_at).not.toBeNull();
  });

  it("a replay changes nothing", async () => {
    const { orderId, total, reference } = await orderWithPayment([{ slug: "sample-frying-pan-28", quantity: 1 }]);
    await confirm(reference, total);
    const stockAfterFirst = await stock("sample-frying-pan-28");

    const again = await confirm(reference, total);
    expect(again.out_result).toBe("already_confirmed");
    expect(again.out_stock_changed).toBe(false);
    expect(await stock("sample-frying-pan-28")).toBe(stockAfterFirst);
    expect(await movements(orderId)).toHaveLength(1);
    expect((await order(orderId)).needs_attention).toBe(false);
  });

  it("flags a mismatched amount and does not mark the order paid", async () => {
    const before = await stock("sample-utensil-set");
    const { orderId, total, reference } = await orderWithPayment([{ slug: "sample-utensil-set", quantity: 1 }]);

    const r = await confirm(reference, total - 100);
    expect(r.out_result).toBe("amount_mismatch");
    expect(await order(orderId)).toMatchObject({ status: "pending_payment", payment_status: "unpaid", needs_attention: true });
    expect((await order(orderId)).admin_note).toContain(reference);
    expect(await stock("sample-utensil-set")).toBe(before);
    expect(await movements(orderId)).toHaveLength(0);
  });

  it("flags a mismatched currency", async () => {
    const { orderId, total, reference } = await orderWithPayment([{ slug: "sample-utensil-set", quantity: 1 }]);
    const r = await confirm(reference, total, "USD");
    expect(r.out_result).toBe("amount_mismatch");
    expect((await order(orderId)).payment_status).toBe("unpaid");
  });

  it("paying twice never double-processes: the second payment is recorded and flagged", async () => {
    const before = await stock("sample-frying-pan-28");
    const { orderId, total, reference } = await orderWithPayment([{ slug: "sample-frying-pan-28", quantity: 1 }]);
    const second = await addPayment(orderId, total);

    expect((await confirm(reference, total)).out_result).toBe("confirmed");
    const r = await confirm(second, total);
    expect(r.out_result).toBe("duplicate_payment");
    expect(r.out_stock_changed).toBe(false);

    expect(await stock("sample-frying-pan-28")).toBe(before - 1);
    expect(await movements(orderId)).toHaveLength(1);
    expect(await order(orderId)).toMatchObject({ status: "paid", needs_attention: true });
    expect((await order(orderId)).admin_note).toContain("Paid twice");
    const status = (await db.query<{ status: string }>(`select status from public.payments where reference = $1`, [second])).rows[0].status;
    expect(status).toBe("success");
  });

  it("flags a payment that arrives for a cancelled order", async () => {
    const before = await stock("sample-utensil-set");
    const { orderId, total, reference } = await orderWithPayment([{ slug: "sample-utensil-set", quantity: 1 }]);
    await db.query(`update public.orders set status = 'cancelled' where id = $1`, [orderId]);

    const r = await confirm(reference, total);
    expect(r.out_result).toBe("order_not_payable");
    expect(await order(orderId)).toMatchObject({ status: "cancelled", payment_status: "unpaid", needs_attention: true });
    expect(await stock("sample-utensil-set")).toBe(before);
  });

  it("takes what stock is left and flags the order when stock ran out before payment", async () => {
    const { orderId, total, reference } = await orderWithPayment([{ slug: "sample-frying-pan-28", quantity: 3 }]);
    // Someone else's order took the stock in the meantime.
    await db.query(`update public.products set stock_quantity = 1 where id = $1`, [ids["sample-frying-pan-28"]]);

    const r = await confirm(reference, total);
    expect(r.out_result).toBe("confirmed");
    expect(await stock("sample-frying-pan-28")).toBe(0);
    expect(await order(orderId)).toMatchObject({ status: "paid", payment_status: "paid", needs_attention: true });
    expect((await order(orderId)).admin_note).toContain("Short on stock");
    expect(await movements(orderId)).toEqual([{ product_id: ids["sample-frying-pan-28"], delta: -1, reason: "sale" }]);
    await db.query(`update public.products set stock_quantity = 50 where id = $1`, [ids["sample-frying-pan-28"]]);
  });

  it("does not touch stock for products that do not track inventory", async () => {
    await db.query(`update public.products set track_inventory = false, stock_quantity = 5 where id = $1`, [ids["sample-utensil-set"]]);
    const { orderId, total, reference } = await orderWithPayment([{ slug: "sample-utensil-set", quantity: 2 }]);
    expect((await confirm(reference, total)).out_result).toBe("confirmed");
    expect(await stock("sample-utensil-set")).toBe(5);
    expect(await movements(orderId)).toHaveLength(0);
    await db.query(`update public.products set track_inventory = true where id = $1`, [ids["sample-utensil-set"]]);
  });

  it("reports an unknown reference without changing anything", async () => {
    const r = await confirm("KW-NOPE", 100);
    expect(r.out_result).toBe("unknown_reference");
    expect(r.out_order_id).toBeNull();
  });

  it("is not callable by the public or by signed-in users", async () => {
    for (const who of ["anon", { userId: "00000000-0000-0000-0000-000000000001" }] as const) {
      await expect(
        as(db, who, () => db.query(`select * from public.confirm_payment('x', 1, 'NGN', null, null, null)`)),
      ).rejects.toThrow(/permission denied/i);
    }
  });
});

describe("begin_payment", () => {
  const begin = (number: string, hash = "c".repeat(64), ref = `KW-BEGIN-${++seq}`) =>
    as(db, "service", () => db.query(`select * from public.begin_payment($1, $2, $3)`, [number, hash, ref]));
  const numberOf = async (orderId: string) =>
    (await db.query<{ order_number: string }>(`select order_number from public.orders where id = $1`, [orderId])).rows[0].order_number;
  const failure = async (p: Promise<unknown>) => {
    try {
      await p;
    } catch (e) {
      const err = e as Error & { detail?: string; hint?: string };
      return { message: err.message, detail: err.detail, hint: err.hint };
    }
    throw new Error("expected begin_payment to fail");
  };

  it("opens a payment for the order's total", async () => {
    const { orderId, total } = await orderWithPayment([{ slug: "sample-utensil-set", quantity: 1 }]);
    const r = await begin(await numberOf(orderId));
    expect(r.rows[0]).toMatchObject({ out_order_id: orderId, out_amount_minor: total, out_currency: "NGN" });
  });

  it("refuses to take payment for stock that sold out after the order was placed, and writes nothing", async () => {
    const { orderId } = await orderWithPayment([{ slug: "sample-frying-pan-28", quantity: 3 }]);
    const number = await numberOf(orderId);
    const paymentsBefore = (await paymentsRows(orderId)).length;
    await db.query(`update public.products set stock_quantity = 2 where id = $1`, [ids["sample-frying-pan-28"]]);

    const f = await failure(begin(number));
    expect(f.message).toBe("INSUFFICIENT_STOCK");
    expect(f.hint).toBe("2");
    expect(f.detail).toMatch(/pan/i);
    expect((await paymentsRows(orderId)).length).toBe(paymentsBefore);
    // The earlier attempt is left as it was.
    expect((await paymentsRows(orderId)).every((p) => p.status === "pending")).toBe(true);
    await db.query(`update public.products set stock_quantity = 50 where id = $1`, [ids["sample-frying-pan-28"]]);
  });

  it("refuses when a product is no longer available", async () => {
    const { orderId } = await orderWithPayment([{ slug: "sample-utensil-set", quantity: 1 }]);
    await db.query(`update public.products set is_available = false where id = $1`, [ids["sample-utensil-set"]]);
    expect((await failure(begin(await numberOf(orderId)))).message).toBe("ITEM_UNAVAILABLE");
    await db.query(`update public.products set is_available = true where id = $1`, [ids["sample-utensil-set"]]);
  });

  it("ignores stock for products that don't track inventory", async () => {
    await db.query(`update public.products set track_inventory = false, stock_quantity = 0 where id = $1`, [ids["sample-utensil-set"]]);
    const { orderId } = await orderWithPayment([{ slug: "sample-utensil-set", quantity: 2 }]);
    await expect(begin(await numberOf(orderId))).resolves.toBeDefined();
    await db.query(`update public.products set track_inventory = true, stock_quantity = 50 where id = $1`, [ids["sample-utensil-set"]]);
  });

  it("raises NOT_PAYABLE for a paid order and ORDER_NOT_FOUND for a wrong token", async () => {
    const { orderId, total, reference } = await orderWithPayment([{ slug: "sample-utensil-set", quantity: 1 }]);
    const number = await numberOf(orderId);
    expect((await failure(begin(number, "d".repeat(64)))).message).toBe("ORDER_NOT_FOUND");
    await confirm(reference, total);
    expect((await failure(begin(number))).message).toBe("NOT_PAYABLE");
  });
});

describe("fail_payment", () => {
  it("records a failed attempt and leaves the order payable", async () => {
    const { orderId, reference } = await orderWithPayment([{ slug: "sample-utensil-set", quantity: 1 }]);
    const done = await as(db, "service", () =>
      db.query<{ fail_payment: boolean }>(`select public.fail_payment($1, 'failed', 'Declined', '{}'::jsonb)`, [reference]),
    );
    expect(done.rows[0].fail_payment).toBe(true);
    expect(await order(orderId)).toMatchObject({ status: "pending_payment", payment_status: "unpaid", needs_attention: false });
  });

  it("never downgrades a payment that already succeeded", async () => {
    const { total, reference } = await orderWithPayment([{ slug: "sample-utensil-set", quantity: 1 }]);
    await confirm(reference, total);
    const done = await as(db, "service", () =>
      db.query<{ fail_payment: boolean }>(`select public.fail_payment($1, 'abandoned', 'late', '{}'::jsonb)`, [reference]),
    );
    expect(done.rows[0].fail_payment).toBe(false);
    const status = (await db.query<{ status: string }>(`select status from public.payments where reference = $1`, [reference])).rows[0].status;
    expect(status).toBe("success");
  });

  it("only accepts failed or abandoned", async () => {
    await expect(
      as(db, "service", () => db.query(`select public.fail_payment('x', 'success', null, null)`)),
    ).rejects.toThrow(/only records failed or abandoned/);
  });
});
