import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vitest";
import { as, createDb, createOrder, type Db } from "./harness";

let db: Db;

const hit = async (key: string, limit = 3, window = 600) =>
  (await as(db, "service", () => db.query<{ ok: boolean }>(`select public.hit_rate_limit($1, $2, $3) as ok`, [key, limit, window])))
    .rows[0].ok;
const expire = async () =>
  (await as(db, "service", () => db.query<{ n: number }>(`select public.expire_unpaid_orders() as n`))).rows[0].n;
const statusOf = async (id: string) =>
  (await db.query<{ status: string }>(`select status from public.orders where id = $1`, [id])).rows[0].status;
const age = (id: string, days: number) =>
  db.query(`update public.orders set created_at = now() - make_interval(days => $2) where id = $1`, [id, days]);

beforeAll(async () => {
  db = await createDb();
});
beforeEach(async () => {
  await db.query(`delete from public.payments`);
  await db.query(`delete from public.orders`);
  await db.query(`delete from public.rate_limits`);
});
afterAll(async () => {
  await db.close();
});

describe("rate limit", () => {
  it("allows up to the limit, then refuses, counting each key separately", async () => {
    expect([await hit("a"), await hit("a"), await hit("a"), await hit("a")]).toEqual([true, true, true, false]);
    expect(await hit("b")).toBe(true);
  });

  it("starts again in the next window", async () => {
    for (let i = 0; i < 4; i++) await hit("a");
    await db.query(`update public.rate_limits set window_start = window_start - interval '1 hour'`);
    expect(await hit("a")).toBe(true);
  });
});

describe("abandoned orders", () => {
  it("cancels old unpaid orders and records why", async () => {
    const old = await createOrder(db);
    const fresh = await createOrder(db);
    await age(old, 4);

    expect(await expire()).toBe(1);
    expect(await statusOf(old)).toBe("cancelled");
    expect(await statusOf(fresh)).toBe("pending_payment");
    const event = await db.query<{ note: string }>(
      `select note from public.order_events where order_id = $1 and to_status = 'cancelled'`,
      [old],
    );
    expect(event.rows[0].note).toBe("Cancelled automatically: not paid");
  });

  it("leaves paid, flagged and recently attempted orders alone", async () => {
    const paid = await createOrder(db);
    await db.query(`update public.orders set status = 'paid', payment_status = 'paid' where id = $1`, [paid]);
    const flagged = await createOrder(db);
    await db.query(`update public.orders set needs_attention = true where id = $1`, [flagged]);
    const trying = await createOrder(db);
    await db.query(`insert into public.payments (order_id, reference, amount_minor, currency) values ($1, 'r', 100, 'GHS')`, [trying]);
    for (const id of [paid, flagged, trying]) await age(id, 10);

    expect(await expire()).toBe(0);
    expect(await statusOf(paid)).toBe("paid");
    expect(await statusOf(flagged)).toBe("pending_payment");
    expect(await statusOf(trying)).toBe("pending_payment");
  });

  it("is only for the server", async () => {
    for (const call of ["expire_unpaid_orders()", "hit_rate_limit('x', 1, 60)"]) {
      await expect(as(db, "anon", () => db.query(`select public.${call}`))).rejects.toThrow(/permission denied/);
    }
  });
});
