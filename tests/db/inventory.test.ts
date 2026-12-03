import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { as, createDb, createUser, makeAdmin, type Db } from "./harness";

let db: Db;
let admin: string;
let customer: string;
let productId: string;

const adjust = (delta: number, reason = "restock", note: string | null = null, id = productId) =>
  db.query<{ adjust_stock: number }>(`select public.adjust_stock($1, $2, $3, $4)`, [id, delta, reason, note]);

const stock = async () =>
  (await db.query<{ stock_quantity: number }>(`select stock_quantity from public.products where id = $1`, [productId]))
    .rows[0].stock_quantity;

beforeAll(async () => {
  db = await createDb({ seed: true });
  admin = await createUser(db, "owner@example.com");
  await makeAdmin(db, admin);
  customer = await createUser(db, "customer@example.com");
  const p = await db.query<{ id: string }>(
    `insert into public.products (slug, name, price_minor, stock_quantity) values ('stock-test', 'Stock test', 1000, 10) returning id`,
  );
  productId = p.rows[0].id;
});

afterAll(async () => {
  await db.close();
});

describe("adjust_stock", () => {
  it("adds and removes stock, returns the new quantity and logs each movement", async () => {
    const up = await as(db, { userId: admin }, () => adjust(5, "restock", "Delivery from supplier"));
    expect(up.rows[0].adjust_stock).toBe(15);
    const down = await as(db, { userId: admin }, () => adjust(-3, "adjustment", "Damaged in storage"));
    expect(down.rows[0].adjust_stock).toBe(12);
    expect(await stock()).toBe(12);

    const log = await db.query<{ delta: number; reason: string; note: string | null; actor_id: string }>(
      `select delta, reason, note, actor_id from public.stock_movements where product_id = $1 order by created_at, delta desc`,
      [productId],
    );
    expect(log.rows.map((r) => r.delta)).toEqual([5, -3]);
    expect(log.rows[0]).toMatchObject({ reason: "restock", note: "Delivery from supplier", actor_id: admin });
  });

  it("refuses to take stock below zero and leaves everything unchanged", async () => {
    const before = await stock();
    await expect(as(db, { userId: admin }, () => adjust(-(before + 1), "adjustment"))).rejects.toThrow();
    expect(await stock()).toBe(before);
    const movements = await db.query(`select 1 from public.stock_movements where product_id = $1`, [productId]);
    expect(movements.rows).toHaveLength(2);
  });

  it("rejects a zero adjustment and an unknown product", async () => {
    await expect(as(db, { userId: admin }, () => adjust(0))).rejects.toThrow(/zero/);
    await expect(
      as(db, { userId: admin }, () => adjust(1, "restock", null, "00000000-0000-0000-0000-000000000000")),
    ).rejects.toThrow(/not found/i);
  });

  it("is not available to customers or anonymous visitors", async () => {
    await expect(as(db, { userId: customer }, () => adjust(100))).rejects.toThrow(/not authorised/i);
    await expect(as(db, "anon", () => adjust(100))).rejects.toThrow(/permission denied/);
    expect(await stock()).toBe(12);
  });
});
