import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vitest";
import { as, createDb, createUser, makeAdmin, type Db } from "./harness";

let db: Db;
let ama: string;
let kofi: string;
let admin: string;

type Row = { order_number: string; status: string; total_minor: number; first_item: string | null; line_count: number };

async function guestOrder(email: string | null, opts: { phone?: string; userId?: string; item?: string } = {}) {
  const res = await db.query<{ id: string; order_number: string }>(
    `insert into public.orders
       (user_id, access_token_hash, customer_name, customer_phone, customer_email, delivery_zone_name,
        delivery_address, subtotal_minor, delivery_fee_minor, total_minor, admin_note)
     values ($1, $2, 'Customer', $3, $4, 'Local delivery', '1 Test Street', 5000, 0, 5000, 'private note')
     returning id, order_number`,
    [opts.userId ?? null, "a".repeat(64), opts.phone ?? "+233241234567", email],
  );
  await db.query(
    `insert into public.order_items (order_id, product_name, unit_price_minor, quantity) values ($1, $2, 5000, 1)`,
    [res.rows[0].id, opts.item ?? "Frying pan"],
  );
  return res.rows[0];
}

const claim = (userId: string) =>
  as(db, { userId }, () => db.query<{ n: number }>(`select public.claim_my_orders() as n`)).then((r) => r.rows[0].n);
const mine = (userId: string) =>
  as(db, { userId }, () => db.query<Row>(`select * from public.my_orders()`)).then((r) => r.rows);
const owner = async (id: string) =>
  (await db.query<{ user_id: string | null }>(`select user_id from public.orders where id = $1`, [id])).rows[0].user_id;

beforeAll(async () => {
  db = await createDb();
  ama = await createUser(db, "ama@example.com", { phone: "+233241234567" });
  kofi = await createUser(db, "kofi@example.com");
  admin = await createUser(db, "owner@example.com");
  await makeAdmin(db, admin);
});
beforeEach(async () => {
  await db.query(`delete from public.orders`);
  await db.query(`update auth.users set email_confirmed_at = now()`);
});
afterAll(async () => {
  await db.close();
});

describe("claiming guest orders", () => {
  it("attaches orders with the same email, ignoring letter case", async () => {
    const a = await guestOrder("Ama@Example.com");
    expect(await claim(ama)).toBe(1);
    expect(await owner(a.id)).toBe(ama);
    expect(await claim(ama)).toBe(0);
  });

  it("never matches on phone number", async () => {
    // Ama's account carries this phone number, but the number was never verified.
    const other = await guestOrder("someone@else.com", { phone: "+233241234567" });
    const noEmail = await guestOrder(null, { phone: "+233241234567" });
    expect(await claim(ama)).toBe(0);
    expect(await owner(other.id)).toBeNull();
    expect(await owner(noEmail.id)).toBeNull();
  });

  it("claims nothing until the email address is confirmed", async () => {
    const a = await guestOrder("ama@example.com");
    await db.query(`update auth.users set email_confirmed_at = null where id = $1`, [ama]);
    expect(await claim(ama)).toBe(0);
    expect(await owner(a.id)).toBeNull();
  });

  it("never takes an order that already belongs to another account", async () => {
    const theirs = await guestOrder("ama@example.com", { userId: kofi });
    expect(await claim(ama)).toBe(0);
    expect(await owner(theirs.id)).toBe(kofi);
  });
});

describe("my_orders", () => {
  it("lists only the caller's orders, newest first, without the owner's private fields", async () => {
    const first = await guestOrder("ama@example.com", { userId: ama, item: "Saucepan" });
    await db.query(`update public.orders set created_at = now() - interval '1 day' where id = $1`, [first.id]);
    const second = await guestOrder("ama@example.com", { userId: ama, item: "Chef knife" });
    await guestOrder("kofi@example.com", { userId: kofi });

    const rows = await mine(ama);
    expect(rows.map((r) => r.order_number)).toEqual([second.order_number, first.order_number]);
    expect(rows[0]).toMatchObject({ first_item: "Chef knife", line_count: 1, total_minor: 5000, status: "pending_payment" });
    expect(Object.keys(rows[0]).sort()).toEqual(["created_at", "first_item", "line_count", "order_number", "status", "total_minor"]);
  });

  it("is closed to visitors who are not signed in", async () => {
    for (const fn of ["my_orders", "claim_my_orders"]) {
      await expect(as(db, "anon", () => db.query(`select public.${fn}()`))).rejects.toThrow(/permission denied/);
    }
  });
});

describe("a new sign-up gets no admin powers", () => {
  it("cannot use the admin functions or write to the shop", async () => {
    const o = await guestOrder("ama@example.com", { userId: ama });
    const attempt = (sql: string, args: unknown[] = []) => as(db, { userId: ama }, () => db.query(sql, args));

    await expect(attempt(`select public.admin_set_order_status($1, 'cancelled')`, [o.id])).rejects.toThrow(/Not authorised/);
    await expect(attempt(`select public.admin_update_order($1, 'x', null, false)`, [o.id])).rejects.toThrow(/Not authorised/);
    await expect(
      attempt(`select public.adjust_stock('00000000-0000-0000-0000-000000000000', 5, 'restock')`),
    ).rejects.toThrow(/Not authorised/);
    expect((await attempt(`select * from public.admin_customers()`)).rows).toHaveLength(0);
    expect((await attempt(`select * from public.admin_dashboard()`)).rows).toHaveLength(0);
    await expect(attempt(`insert into public.delivery_zones (name, fee_minor) values ('Free', 0)`)).rejects.toThrow(
      /row-level security/,
    );
  });
});
