import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { as, createDb, createOrder, createUser, makeAdmin, type Db } from "./harness";

let db: Db;
let admin: string;

type Row = { slug: string; total_count: string | number; cover_path: string | null; category_slug: string | null };

async function list(args: Record<string, unknown> = {}, who: "anon" | { userId: string } = "anon") {
  const p = {
    query: null, category: null, inStock: false, featured: false, min: null, max: null,
    sort: "featured", exclude: null, limit: 24, offset: 0, ...args,
  };
  const res = await as(db, who, () =>
    db.query<Row>(`select * from public.catalogue_list($1, $2, $3, $4, $5, $6, $7, $8, $9, $10)`, [
      p.query, p.category, p.inStock, p.featured, p.min, p.max, p.sort, p.exclude, p.limit, p.offset,
    ]),
  );
  return res.rows;
}
const slugs = (rows: Row[]) => rows.map((r) => r.slug);

beforeAll(async () => {
  db = await createDb({ seed: true });
  admin = await createUser(db, "owner@example.com");
  await makeAdmin(db, admin);
  // One draft product and one image on the frying pan.
  await db.query(`insert into public.products (slug, name, price_minor, status) values ('secret-draft', 'Secret draft pan', 100, 'draft')`);
  await db.query(
    `insert into public.product_images (product_id, storage_path, position)
     select id, 'second.webp', 1 from public.products where slug = 'sample-frying-pan-28'
     union all
     select id, 'first.webp', 0 from public.products where slug = 'sample-frying-pan-28'`,
  );
});

afterAll(async () => {
  await db.close();
});

describe("catalogue_list visibility", () => {
  it("never returns drafts to the public, and returns them to nobody through this function for anon", async () => {
    const rows = await list({ limit: 100 });
    expect(slugs(rows)).not.toContain("secret-draft");
    expect(rows).toHaveLength(8);
  });

  it("uses the first image by position as the cover", async () => {
    const rows = await list({ query: "frying" });
    expect(rows[0].cover_path).toBe("first.webp");
  });
});

describe("search", () => {
  it("matches whole words and word prefixes", async () => {
    expect(slugs(await list({ query: "frying" }))).toContain("sample-frying-pan-28");
    expect(slugs(await list({ query: "fry pa" }))).toContain("sample-frying-pan-28");
  });

  it("tolerates typos", async () => {
    expect(slugs(await list({ query: "fryng pan" }))).toContain("sample-frying-pan-28");
    expect(slugs(await list({ query: "chef knfe" }))).toContain("sample-chef-knife-20");
  });

  it("searches descriptions too", async () => {
    expect(slugs(await list({ query: "silicone" }))).toContain("sample-utensil-set");
  });

  it("returns nothing for gibberish and copes with punctuation and SQL-looking input", async () => {
    expect(await list({ query: "zzzzqqqq" })).toHaveLength(0);
    expect(await list({ query: "!!!" })).toHaveLength(0);
    await expect(list({ query: "'; drop table products; --" })).resolves.toBeDefined();
    const still = await db.query(`select count(*)::int as n from public.products`);
    expect((still.rows[0] as { n: number }).n).toBeGreaterThan(0);
  });

  it("puts the closest match first when sorting by relevance", async () => {
    const rows = await list({ query: "knife", sort: "relevance" });
    expect(rows[0].slug).toBe("sample-chef-knife-20");
  });
});

describe("filters and sorting", () => {
  it("filters by category slug", async () => {
    expect(slugs(await list({ category: "knives" })).sort()).toEqual(["sample-chef-knife-20", "sample-chopping-board"]);
  });

  it("includes child categories when filtering by a parent", async () => {
    await db.query(
      `update public.categories set parent_id = (select id from public.categories where slug = 'cookware') where slug = 'bakeware'`,
    );
    const rows = slugs(await list({ category: "cookware" }));
    expect(rows).toContain("sample-baking-tray-set");
    expect(rows).toContain("sample-frying-pan-28");
    await db.query(`update public.categories set parent_id = null where slug = 'bakeware'`);
  });

  it("filters to products that can be bought now", async () => {
    const all = slugs(await list({ limit: 100 }));
    const inStock = slugs(await list({ inStock: true, limit: 100 }));
    expect(all).toContain("sample-chopping-board"); // stock 0 in the seed
    expect(inStock).not.toContain("sample-chopping-board");
    await db.query(`update public.products set is_available = false where slug = 'sample-utensil-set'`);
    expect(slugs(await list({ inStock: true, limit: 100 }))).not.toContain("sample-utensil-set");
    await db.query(`update public.products set is_available = true where slug = 'sample-utensil-set'`);
  });

  it("filters by price range in minor units", async () => {
    const rows = slugs(await list({ min: 2_000_000, max: 3_000_000, limit: 100 }));
    expect(rows.sort()).toEqual(["sample-chef-knife-20", "sample-frying-pan-28"]);
  });

  it("filters featured products and can exclude one (for related products)", async () => {
    const featured = slugs(await list({ featured: true }));
    expect(featured.sort()).toEqual(["sample-chef-knife-20", "sample-frying-pan-28", "sample-stock-pot-6l"]);
    const pan = (await db.query<{ id: string }>(`select id from public.products where slug = 'sample-frying-pan-28'`)).rows[0].id;
    expect(slugs(await list({ featured: true, exclude: pan }))).not.toContain("sample-frying-pan-28");
  });

  it("sorts by price both ways and by name", async () => {
    const asc = (await list({ sort: "price_asc", limit: 100 })).map((r) => r.slug);
    const desc = (await list({ sort: "price_desc", limit: 100 })).map((r) => r.slug);
    expect(asc[0]).toBe("sample-utensil-set"); // 12,500
    expect(desc[0]).toBe("sample-stock-pot-6l"); // 38,500
    expect(asc).toEqual([...desc].reverse());
    const byName = (await list({ sort: "name", limit: 100 })).map((r) => r.slug);
    expect(byName[0]).toBe("sample-baking-tray-set");
  });

  it("lists things you can buy before sold-out items in the default view", async () => {
    const rows = await list({ limit: 100 });
    expect(rows[rows.length - 1].slug).toBe("sample-chopping-board");
  });
});

describe("pagination", () => {
  it("returns the total with every row so pages can be counted", async () => {
    const page1 = await list({ limit: 3, offset: 0 });
    const page2 = await list({ limit: 3, offset: 3 });
    expect(page1).toHaveLength(3);
    expect(Number(page1[0].total_count)).toBe(8);
    expect(slugs(page1).some((s) => slugs(page2).includes(s))).toBe(false);
  });

  it("clamps absurd limits and negative offsets", async () => {
    expect((await list({ limit: 100000 })).length).toBeLessThanOrEqual(100);
    expect(await list({ limit: 2, offset: -50 })).toHaveLength(2);
  });
});

describe("best_sellers", () => {
  const ranked = () =>
    as(db, "anon", () => db.query<{ best_sellers: string }>(`select * from public.best_sellers(5)`)).then((r) =>
      r.rows.map((x) => x.best_sellers),
    );

  it("is empty until something has sold", async () => {
    expect(await ranked()).toEqual([]);
  });

  it("ranks by units in paid orders and ignores unpaid ones", async () => {
    const [pan, knife, pot] = await Promise.all(
      ["sample-frying-pan-28", "sample-chef-knife-20", "sample-stock-pot-6l"].map(
        async (s) => (await db.query<{ id: string }>(`select id from public.products where slug = $1`, [s])).rows[0].id,
      ),
    );
    const paidOrder = await createOrder(db);
    await db.query(`update public.orders set status = 'paid', payment_status = 'paid' where id = $1`, [paidOrder]);
    const unpaidOrder = await createOrder(db);

    const add = (order: string, product: string, qty: number) =>
      db.query(
        `insert into public.order_items (order_id, product_id, product_name, unit_price_minor, quantity) values ($1, $2, 'x', 1000, $3)`,
        [order, product, qty],
      );
    await add(paidOrder, knife, 5);
    await add(paidOrder, pan, 2);
    await add(unpaidOrder, pot, 50); // must not count

    expect(await ranked()).toEqual([knife, pan]);
  });

  it("exposes only product ids, never order data", async () => {
    await expect(as(db, "anon", () => db.query(`select * from public.order_items`))).rejects.toThrow(/permission denied/);
  });
});
