import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { as, createDb, createUser, makeAdmin, type Db } from "./harness";

let db: Db;
let admin: string;
let panId: string;
let zoneId: string;
let seq = 0;
const PHONE = "+233241234567";

async function order() {
  const r = await db.query<{ out_id: string; out_order_number: string; out_total_minor: number }>(
    `select * from public.create_order($1::jsonb, $2, 'Ama Mensah', $3, 'ama@example.com', '12 Ring Road', null, $4, 'GHS')`,
    [JSON.stringify([{ product_id: panId, quantity: 1 }]), zoneId, PHONE, "e".repeat(64)],
  );
  return { id: r.rows[0].out_id, number: r.rows[0].out_order_number, total: r.rows[0].out_total_minor };
}

async function pay(o: { id: string; total: number }) {
  const ref = `TR-${++seq}`;
  await db.query(`insert into public.payments (order_id, reference, amount_minor, currency) values ($1, $2, $3, 'GHS')`, [o.id, ref, o.total]);
  await db.query(`select * from public.confirm_payment($1, $2, 'GHS', null, 'ok', null)`, [ref, o.total]);
}

const move = (id: string, to: string, details: string | null = null) =>
  as(db, { userId: admin }, () => db.query(`select public.admin_set_order_status($1, $2, 'reason', $3, false)`, [id, to, details]));

const track = async (number: string, phone: string) =>
  (await as(db, "service", () => db.query<Record<string, unknown>>(`select * from public.track_order($1, $2)`, [number, phone]))).rows;

beforeAll(async () => {
  db = await createDb({ seed: true });
  admin = await createUser(db, "owner@example.com");
  await makeAdmin(db, admin);
  panId = (await db.query<{ id: string }>(`select id from public.products where slug = 'sample-frying-pan-28'`)).rows[0].id;
  zoneId = (await db.query<{ id: string }>(`select id from public.delivery_zones limit 1`)).rows[0].id;
  await db.query(`update public.products set stock_quantity = 100 where id = $1`, [panId]);
});
afterAll(async () => {
  await db.close();
});

describe("track_order", () => {
  it("needs both the order number and the phone number to match", async () => {
    const o = await order();
    expect(await track(o.number, PHONE)).toHaveLength(1);
    expect(await track(o.number.toLowerCase() + " ", PHONE)).toHaveLength(1);
    expect(await track(o.number, "+233200000000")).toHaveLength(0);
    expect(await track("KW-999999", PHONE)).toHaveLength(0);
    expect(await track(o.number, "")).toHaveLength(0);
  });

  it("returns only the tracking fields, never the address, items, money, name or email", async () => {
    const o = await order();
    const [row] = await track(o.number, PHONE);
    expect(Object.keys(row).sort()).toEqual(
      ["closed_at", "delivered_at", "delivery_kind", "delivery_town", "delivery_zone_name", "dispatch_details", "dispatched_at", "order_number", "paid_at", "placed_at", "prepared_at", "status"].sort(),
    );
    expect(row).toMatchObject({ status: "pending_payment", paid_at: null, dispatch_details: null });
  });

  it("follows the order from payment to delivery, showing delivery details only once it is sent out", async () => {
    const o = await order();
    await pay(o);
    await move(o.id, "processing");
    await db.query(`update public.orders set dispatch_details = 'not yet' where id = $1`, [o.id]);
    let [row] = await track(o.number, PHONE);
    expect(row.status).toBe("processing");
    expect(row.paid_at).not.toBeNull();
    expect(row.prepared_at).not.toBeNull();
    expect(row.dispatch_details).toBeNull();

    await move(o.id, "dispatched", "Kwesi, 024 555 0101");
    [row] = await track(o.number, PHONE);
    expect(row).toMatchObject({ status: "dispatched", dispatch_details: "Kwesi, 024 555 0101" });
    expect(row.dispatched_at).not.toBeNull();

    await move(o.id, "delivered");
    [row] = await track(o.number, PHONE);
    expect(row.status).toBe("delivered");
    expect(row.delivered_at).not.toBeNull();
  });

  it("gives a time for a cancelled order", async () => {
    const o = await order();
    await move(o.id, "cancelled");
    const [row] = await track(o.number, PHONE);
    expect(row.status).toBe("cancelled");
    expect(row.closed_at).not.toBeNull();
  });

  it("can't be called from a browser", async () => {
    const o = await order();
    await expect(as(db, "anon", () => db.query(`select * from public.track_order($1, $2)`, [o.number, PHONE]))).rejects.toThrow(/permission denied/i);
    await expect(
      as(db, { userId: admin }, () => db.query(`select * from public.track_order($1, $2)`, [o.number, PHONE])),
    ).rejects.toThrow(/permission denied/i);
  });
});
