import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { as, createDb, createUser, makeAdmin, type Db } from "./harness";

let db: Db;
let admin: string;
let customer: string;

beforeAll(async () => {
  db = await createDb();
  admin = await createUser(db, "owner@example.com");
  await makeAdmin(db, admin);
  customer = await createUser(db, "ama@example.com");
});
afterAll(async () => {
  await db.close();
});

const photo = "site/22222222-2222-4222-8222-222222222222.webp";

describe("homepage content", () => {
  it("lets the admin save the homepage, and visitors read it", async () => {
    await as(db, { userId: admin }, () =>
      db.query(
        `insert into public.homepage_content (id, headline, hero_image_path, hero_image_alt, primary_label, primary_href)
         values (true, 'Cook well', $1, 'Steel pots', 'Shop', '/shop')
         on conflict (id) do update set headline = excluded.headline`,
        [photo],
      ),
    );
    const rows = await as(db, "anon", () => db.query<{ headline: string }>(`select headline from public.homepage_content`));
    expect(rows.rows).toEqual([{ headline: "Cook well" }]);
  });

  it("keeps it to a single row", async () => {
    await expect(
      as(db, { userId: admin }, () => db.query(`insert into public.homepage_content (id, headline) values (false, 'x')`)),
    ).rejects.toThrow(/check/);
  });

  it("refuses links outside the shop, photos without a description and buttons without a destination", async () => {
    const attempt = (sql: string) => as(db, { userId: admin }, () => db.query(sql));
    await expect(attempt(`update public.homepage_content set primary_href = 'https://evil.example'`)).rejects.toThrow(/check/);
    await expect(attempt(`update public.homepage_content set hero_image_alt = null`)).rejects.toThrow(/homepage_hero_alt/);
    await expect(attempt(`update public.homepage_content set primary_href = null`)).rejects.toThrow(/homepage_primary_pair/);
    await expect(attempt(`update public.homepage_content set hero_image_path = 'products/a/b.webp'`)).rejects.toThrow(/check/);
  });

  it("is not writable by customers or visitors", async () => {
    await expect(
      as(db, { userId: customer }, () => db.query(`update public.homepage_content set headline = 'Hacked'`)),
    ).resolves.toMatchObject({ affectedRows: 0 });
    await expect(as(db, "anon", () => db.query(`update public.homepage_content set headline = 'Hacked'`))).rejects.toThrow(/permission denied/);
    const row = await db.query<{ headline: string }>(`select headline from public.homepage_content`);
    expect(row.rows[0].headline).toBe("Cook well");
  });
});

describe("homepage collections", () => {
  it("shows visitors only the collections marked as shown, but the admin sees all", async () => {
    await as(db, { userId: admin }, () =>
      db.query(
        `insert into public.homepage_collections (title, href, position, is_active)
         values ('Cookware', '/categories/cookware', 1, true), ('Draft', '/shop', 2, false)`,
      ),
    );
    const visitor = await as(db, "anon", () => db.query<{ title: string }>(`select title from public.homepage_collections order by position`));
    expect(visitor.rows.map((r) => r.title)).toEqual(["Cookware"]);
    const owner = await as(db, { userId: admin }, () => db.query(`select 1 from public.homepage_collections`));
    expect(owner.rows).toHaveLength(2);
  });

  it("cannot be created or removed by a customer", async () => {
    await expect(
      as(db, { userId: customer }, () => db.query(`insert into public.homepage_collections (title, href) values ('Spam', '/shop')`)),
    ).rejects.toThrow(/row-level security/);
    const del = await as(db, { userId: customer }, () => db.query(`delete from public.homepage_collections`));
    expect(del.affectedRows).toBe(0);
  });

  it("refuses an outside link or a photo with no description", async () => {
    const attempt = (sql: string) => as(db, { userId: admin }, () => db.query(sql));
    await expect(attempt(`insert into public.homepage_collections (title, href) values ('X', 'https://evil.example')`)).rejects.toThrow(/check/);
    await expect(
      attempt(`insert into public.homepage_collections (title, href, image_path) values ('X', '/shop', '${photo}')`),
    ).rejects.toThrow(/collections_image_alt/);
  });
});

describe("delivery options", () => {
  it("lets the admin add, change and remove an option; customers cannot", async () => {
    const added = await as(db, { userId: admin }, () =>
      db.query<{ id: string }>(`insert into public.delivery_zones (name, fee_minor, position) values ('Pick up at the shop', 0, 3) returning id`),
    );
    const id = added.rows[0].id;
    await as(db, { userId: admin }, () => db.query(`update public.delivery_zones set fee_minor = 2000 where id = $1`, [id]));
    const own = await as(db, { userId: customer }, () => db.query(`update public.delivery_zones set fee_minor = 0 where id = $1`, [id]));
    expect(own.affectedRows).toBe(0);
    await as(db, { userId: admin }, () => db.query(`delete from public.delivery_zones where id = $1`, [id]));
    expect((await db.query(`select 1 from public.delivery_zones where id = $1`, [id])).rows).toHaveLength(0);
  });

  it("keeps the name and fee on past orders when an option is deleted", async () => {
    const zone = await db.query<{ id: string }>(`insert into public.delivery_zones (name, fee_minor) values ('Temporary', 1500) returning id`);
    const order = await db.query<{ id: string }>(
      `insert into public.orders (access_token_hash, customer_name, customer_phone, delivery_zone_id, delivery_zone_name, delivery_address, subtotal_minor, delivery_fee_minor, total_minor)
       values ($1, 'C', '+233241234567', $2, 'Temporary', '1 Street', 5000, 1500, 6500) returning id`,
      ["a".repeat(64), zone.rows[0].id],
    );
    await as(db, { userId: admin }, () => db.query(`delete from public.delivery_zones where id = $1`, [zone.rows[0].id]));
    const row = await db.query(`select delivery_zone_id, delivery_zone_name, delivery_fee_minor from public.orders where id = $1`, [order.rows[0].id]);
    expect(row.rows[0]).toEqual({ delivery_zone_id: null, delivery_zone_name: "Temporary", delivery_fee_minor: 1500 });
  });
});
