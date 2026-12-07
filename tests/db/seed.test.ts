import { readFileSync } from "node:fs";
import { join } from "node:path";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { createDb, type Db } from "./harness";

const seed = readFileSync(join(__dirname, "..", "..", "supabase", "seed.sql"), "utf8");
let db: Db;

const counts = async () =>
  (await db.query<{ c: string; z: string; p: string }>(
    `select (select count(*) from public.categories) as c, (select count(*) from public.delivery_zones) as z, (select count(*) from public.products) as p`,
  )).rows[0];

beforeAll(async () => {
  db = await createDb({ seed: true });
});
afterAll(async () => {
  await db.close();
});

describe("seed.sql", () => {
  it("can be run again and again without errors or duplicates", async () => {
    const first = await counts();
    await db.exec(seed);
    await db.exec(seed);
    expect(await counts()).toEqual(first);
    expect(first).toEqual({ c: 6, z: 3, p: 8 });
  });

  it("puts the sample rows back to their sample values, and leaves other rows alone", async () => {
    await db.query(`update public.products set price_minor = 1, stock_quantity = 999, is_available = false where slug = 'sample-frying-pan-28'`);
    await db.query(`update public.delivery_zones set fee_minor = 5000, free_over_minor = 100, is_active = false where name = 'Local delivery'`);
    await db.query(`insert into public.products (slug, name, price_minor, status) values ('my-own-product', 'Mine', 777, 'active')`);

    await db.exec(seed);

    const pan = (await db.query<{ price_minor: number; stock_quantity: number; is_available: boolean }>(
      `select price_minor, stock_quantity, is_available from public.products where slug = 'sample-frying-pan-28'`,
    )).rows[0];
    expect(pan).toEqual({ price_minor: 24_500, stock_quantity: 24, is_available: true });
    const zone = (await db.query<{ fee_minor: number; free_over_minor: number | null; is_active: boolean }>(
      `select fee_minor, free_over_minor, is_active from public.delivery_zones where name = 'Local delivery'`,
    )).rows[0];
    expect(zone).toEqual({ fee_minor: 0, free_over_minor: null, is_active: true });
    const mine = (await db.query<{ price_minor: number }>(`select price_minor from public.products where slug = 'my-own-product'`)).rows;
    expect(mine).toEqual([{ price_minor: 777 }]);
  });

  it("charges no delivery fee in any zone, and prices are in pesewas", async () => {
    const zones = (await db.query<{ fee_minor: number }>(`select fee_minor from public.delivery_zones`)).rows;
    expect(zones.every((z) => z.fee_minor === 0)).toBe(true);
    const max = Number((await db.query<{ m: number }>(`select max(price_minor) as m from public.products where slug like 'sample-%'`)).rows[0].m);
    expect(max).toBeLessThan(100_000); // under GH₵1,000 for every sample product
  });
});
