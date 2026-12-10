import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { as, createDb, type Db } from "./harness";

let db: Db;
const zones: Record<string, string> = {};
let productId = "";
const HASH = "c".repeat(64);

type Placed = { out_id: string; out_total_minor: number; out_delivery_fee_minor: number };

async function place(zone: string, delivery: unknown, address = "12 Ring Road, Osu") {
  const res = await as(db, "service", () =>
    db.query<Placed>(`select * from public.create_order($1::jsonb, $2, $3, $4, $5, $6, $7, $8, 'GHS', null, true, $9::jsonb)`, [
      JSON.stringify([{ product_id: productId, quantity: 1 }]),
      zones[zone],
      "Ama Mensah",
      "+233241234567",
      null,
      address,
      null,
      HASH,
      JSON.stringify(delivery),
    ]),
  );
  return res.rows[0];
}

async function failure(promise: Promise<unknown>) {
  try {
    await promise;
  } catch (e) {
    return (e as Error).message;
  }
  throw new Error("expected create_order to fail");
}

const order = async (id: string) =>
  (
    await db.query<Record<string, unknown>>(
      `select delivery_kind, delivery_town, delivery_station, delivery_digital_address, delivery_lat, delivery_lng,
              recipient_name, recipient_phone, alt_phone, delivery_window, delivery_address, total_minor
         from public.orders where id = $1`,
      [id],
    )
  ).rows[0];

beforeAll(async () => {
  db = await createDb({ seed: true });
  productId = (await db.query<{ id: string }>(`select id from public.products where status = 'active' limit 1`)).rows[0].id;
  await db.query(`insert into public.delivery_zones (name, fee_minor, kind, position) values ('By bus to your town', 2000, 'station', 4)`);
  for (const r of (await db.query<{ id: string; name: string }>(`select id, name from public.delivery_zones`)).rows) zones[r.name] = r.id;
});

afterAll(async () => {
  await db.close();
});

describe("delivery options", () => {
  it("existing options are sent by rider unless the shop says otherwise", async () => {
    const kinds = await db.query<{ name: string; kind: string }>(`select name, kind from public.delivery_zones order by position`);
    expect(kinds.rows.map((r) => r.kind)).toEqual(["rider", "rider", "pickup", "station"]);
  });
});

describe("create_order with delivery details", () => {
  it("keeps a rider order's digital address, map pin, receiver, second phone and best time", async () => {
    const placed = await place("Local delivery", {
      kind: "rider",
      digital_address: "GA-123-4567",
      lat: 5.556,
      lng: -0.1969,
      recipient_name: "Kofi Mensah",
      recipient_phone: "+233201112222",
      alt_phone: "+233551234567",
      window: "evening",
    });
    expect(await order(placed.out_id)).toMatchObject({
      delivery_kind: "rider",
      delivery_digital_address: "GA-123-4567",
      delivery_lat: 5.556,
      delivery_lng: -0.1969,
      recipient_name: "Kofi Mensah",
      recipient_phone: "+233201112222",
      alt_phone: "+233551234567",
      delivery_window: "evening",
      delivery_town: null,
      delivery_station: null,
    });
  });

  it("works exactly as before when no delivery details are sent", async () => {
    const res = await as(db, "service", () =>
      db.query<Placed>(`select * from public.create_order($1::jsonb, $2, 'Ama', '+233241234567', null, '1 Road', null, $3)`, [
        JSON.stringify([{ product_id: productId, quantity: 1 }]),
        zones["Local delivery"],
        HASH,
      ]),
    );
    expect(await order(res.rows[0].out_id)).toMatchObject({ delivery_kind: "rider", delivery_digital_address: null, recipient_name: null });
  });

  it("needs a town and station for a station order, and keeps only those", async () => {
    expect(await failure(place("By bus to your town", { kind: "station", town: "Kumasi" }))).toBe("BAD_DELIVERY");
    const placed = await place(
      "By bus to your town",
      { kind: "station", town: " Kumasi ", station: "Kejetia, VIP", digital_address: "GA-123-4567", window: "morning" },
      "Kejetia, VIP, Kumasi",
    );
    expect(await order(placed.out_id)).toMatchObject({
      delivery_kind: "station",
      delivery_town: "Kumasi",
      delivery_station: "Kejetia, VIP",
      delivery_digital_address: null,
      delivery_window: null,
    });
    // The fee is the option's fee, as before.
    expect(placed.out_delivery_fee_minor).toBe(2000);
  });

  it("keeps no address details for a pick-up", async () => {
    const placed = await place("Store pickup", { kind: "pickup", town: "Kumasi", station: "VIP", lat: 1, lng: 1 }, "Pick up at the shop");
    expect(await order(placed.out_id)).toMatchObject({ delivery_kind: "pickup", delivery_town: null, delivery_station: null, delivery_lat: null });
  });

  it("refuses the order when the shop changed how an option is sent since the customer looked", async () => {
    expect(await failure(place("Local delivery", { kind: "pickup" }))).toBe("DELIVERY_CHANGED");
  });

  it("the table refuses badly formed details", async () => {
    await expect(place("Local delivery", { kind: "rider", digital_address: "somewhere" })).rejects.toThrow();
    await expect(place("Local delivery", { kind: "rider", alt_phone: "0241234567" })).rejects.toThrow();
    await expect(place("Local delivery", { kind: "rider", window: "midnight" })).rejects.toThrow();
  });
});

describe("messages and tracking", () => {
  it("claim_notifications hands out how and where the order goes", async () => {
    const placed = await place("By bus to your town", { kind: "station", town: "Tamale", station: "STC" }, "STC, Tamale");
    await db.query(`update public.notifications set status = 'pending', last_error = null, scheduled_at = now() - interval '1 minute' where order_id = $1`, [placed.out_id]);
    const rows = await as(db, "service", () =>
      db.query<{ out_order_number: string; out_delivery_kind: string; out_delivery_town: string; out_delivery_station: string }>(
        `select * from public.claim_notifications(50)`,
      ),
    );
    const mine = rows.rows.find((r) => r.out_delivery_town === "Tamale");
    expect(mine).toMatchObject({ out_delivery_kind: "station", out_delivery_station: "STC" });
  });

  it("track_order returns the delivery type and town, never the station or address", async () => {
    const placed = await place("By bus to your town", { kind: "station", town: "Ho", station: "VIP" }, "VIP, Ho");
    const number = (await db.query<{ order_number: string }>(`select order_number from public.orders where id = $1`, [placed.out_id])).rows[0].order_number;
    const res = await as(db, "service", () => db.query<Record<string, unknown>>(`select * from public.track_order($1, '+233241234567')`, [number]));
    expect(res.rows[0]).toMatchObject({ delivery_kind: "station", delivery_town: "Ho" });
    expect(Object.keys(res.rows[0])).not.toContain("delivery_station");
    expect(Object.keys(res.rows[0])).not.toContain("delivery_address");
  });

  it("browsers still can't place orders, claim messages or track", async () => {
    for (const sql of [
      `select public.create_order('[]'::jsonb, null, 'a', '+233241234567', null, 'a', null, '${HASH}', 'GHS', null, true, '{}'::jsonb)`,
      `select public.claim_notifications(1)`,
      `select public.track_order('KW-000001', '+233241234567')`,
    ]) {
      await expect(as(db, "anon", () => db.query(sql))).rejects.toThrow(/permission denied/);
    }
  });
});
