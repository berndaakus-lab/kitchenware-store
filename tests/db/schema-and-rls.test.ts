import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { as, createDb, createOrder, createUser, makeAdmin, type Db } from "./harness";

let db: Db;
let alice: string;
let bob: string;
let admin: string;
let aliceOrder: string;
let bobOrder: string;
let activeProduct: string;
let draftProduct: string;

beforeAll(async () => {
  db = await createDb({ seed: true });
  alice = await createUser(db, "alice@example.com", { full_name: "Alice" });
  bob = await createUser(db, "bob@example.com");
  admin = await createUser(db, "owner@example.com");
  await makeAdmin(db, admin);
  aliceOrder = await createOrder(db, { userId: alice });
  bobOrder = await createOrder(db, { userId: bob });

  const active = await db.query<{ id: string }>(
    `select id from public.products where slug = 'sample-frying-pan-28'`,
  );
  activeProduct = active.rows[0].id;
  const draft = await db.query<{ id: string }>(
    `insert into public.products (slug, name, price_minor, status)
     values ('hidden-draft', 'Hidden draft', 1000, 'draft') returning id`,
  );
  draftProduct = draft.rows[0].id;
  await db.query(
    `insert into public.product_images (product_id, storage_path) values ($1, 'a.webp'), ($2, 'b.webp')`,
    [activeProduct, draftProduct],
  );
  await db.query(
    `insert into public.order_items (order_id, product_id, product_name, unit_price_minor, quantity)
     values ($1, $2, 'Frying pan, 28 cm', 2450000, 1)`,
    [aliceOrder, activeProduct],
  );
});

afterAll(async () => {
  await db.close();
});

describe("migrations and seed", () => {
  it("applies cleanly and loads sample data", async () => {
    const counts = await db.query<{ c: number; z: number; p: number }>(
      `select (select count(*) from public.categories)::int as c,
              (select count(*) from public.delivery_zones)::int as z,
              (select count(*) from public.products where slug like 'sample-%')::int as p`,
    );
    expect(counts.rows[0]).toEqual({ c: 6, z: 3, p: 8 });
  });

  it("creates the public product-images bucket with a size and type limit", async () => {
    const res = await db.query<{ public: boolean; file_size_limit: string; allowed_mime_types: string[] }>(
      `select public, file_size_limit, allowed_mime_types from storage.buckets where id = 'product-images'`,
    );
    expect(res.rows[0].public).toBe(true);
    expect(Number(res.rows[0].file_size_limit)).toBe(5_242_880);
    expect(res.rows[0].allowed_mime_types).toContain("image/webp");
  });
});

describe("profiles", () => {
  it("creates a customer profile on signup", async () => {
    const res = await db.query<{ role: string; full_name: string }>(
      `select role, full_name from public.profiles where id = $1`,
      [alice],
    );
    expect(res.rows[0]).toEqual({ role: "customer", full_name: "Alice" });
  });

  it("ignores a role or invalid phone sent in signup metadata", async () => {
    const id = await createUser(db, "mallory@example.com", { role: "admin", phone: "not-a-phone" });
    const res = await db.query<{ role: string; phone: string | null }>(
      `select role, phone from public.profiles where id = $1`,
      [id],
    );
    expect(res.rows[0]).toEqual({ role: "customer", phone: null });
  });

  it("stops users promoting themselves to admin", async () => {
    await expect(
      as(db, { userId: alice }, () =>
        db.query(`update public.profiles set role = 'admin' where id = $1`, [alice]),
      ),
    ).rejects.toThrow(/permission denied/);
  });

  it("lets users edit their own name and phone", async () => {
    const res = await as(db, { userId: alice }, () =>
      db.query(`update public.profiles set full_name = 'Alice B', phone = '+2348011112222' where id = $1`, [alice]),
    );
    expect(res.affectedRows).toBe(1);
  });

  it("hides other customers' profiles", async () => {
    const res = await as(db, { userId: alice }, () =>
      db.query(`select id from public.profiles where id = $1`, [bob]),
    );
    expect(res.rows).toHaveLength(0);
  });
});

describe("catalogue visibility", () => {
  it("shows anonymous visitors only active products and their images", async () => {
    const products = await as(db, "anon", () => db.query(`select slug from public.products`));
    const slugs = products.rows.map((r) => (r as { slug: string }).slug);
    expect(slugs).not.toContain("hidden-draft");
    expect(slugs).toContain("sample-frying-pan-28");

    const images = await as(db, "anon", () => db.query(`select product_id from public.product_images`));
    expect(images.rows.map((r) => (r as { product_id: string }).product_id)).toEqual([activeProduct]);
  });

  it("hides archived products and their images from the public but not from admins", async () => {
    await db.query(`update public.products set status = 'archived' where id = $1`, [activeProduct]);
    const anon = await as(db, "anon", () => db.query(`select slug from public.products where id = $1`, [activeProduct]));
    expect(anon.rows).toHaveLength(0);
    const anonImages = await as(db, "anon", () =>
      db.query(`select id from public.product_images where product_id = $1`, [activeProduct]),
    );
    expect(anonImages.rows).toHaveLength(0);
    const asAdmin = await as(db, { userId: admin }, () =>
      db.query(`select slug from public.products where id = $1`, [activeProduct]),
    );
    expect(asAdmin.rows).toHaveLength(1);
    await db.query(`update public.products set status = 'active' where id = $1`, [activeProduct]);
  });

  it("hides inactive categories and delivery zones from the public", async () => {
    await db.query(`update public.categories set is_active = false where slug = 'storage'`);
    await db.query(`update public.delivery_zones set is_active = false where name = 'Nearby towns'`);
    const cats = await as(db, "anon", () => db.query(`select slug from public.categories`));
    expect(cats.rows.map((r) => (r as { slug: string }).slug)).not.toContain("storage");
    const zones = await as(db, "anon", () => db.query(`select name from public.delivery_zones`));
    expect(zones.rows.map((r) => (r as { name: string }).name)).not.toContain("Nearby towns");
    await db.query(`update public.categories set is_active = true where slug = 'storage'`);
    await db.query(`update public.delivery_zones set is_active = true where name = 'Nearby towns'`);
  });

  it("lets admins see drafts", async () => {
    const res = await as(db, { userId: admin }, () =>
      db.query(`select slug from public.products where slug = 'hidden-draft'`),
    );
    expect(res.rows).toHaveLength(1);
  });
});

describe("writes are admin only", () => {
  const insertProduct = `insert into public.products (slug, name, price_minor) values ('new-thing', 'New thing', 5000)`;

  it("blocks anonymous inserts", async () => {
    await expect(as(db, "anon", () => db.query(insertProduct))).rejects.toThrow(/permission denied/);
  });

  it("blocks customer inserts", async () => {
    await expect(as(db, { userId: alice }, () => db.query(insertProduct))).rejects.toThrow(/row-level security/);
  });

  it("allows admin inserts and edits", async () => {
    const ins = await as(db, { userId: admin }, () => db.query(insertProduct));
    expect(ins.affectedRows).toBe(1);
    const upd = await as(db, { userId: admin }, () =>
      db.query(`update public.products set price_minor = 6000 where slug = 'new-thing'`),
    );
    expect(upd.affectedRows).toBe(1);
  });

  it("blocks customer edits to existing products", async () => {
    const res = await as(db, { userId: alice }, () =>
      db.query(`update public.products set price_minor = 1 where slug = 'sample-frying-pan-28'`),
    );
    expect(res.affectedRows).toBe(0);
  });

  it("blocks customers uploading to the product-images bucket, allows admins", async () => {
    const insertObject = `insert into storage.objects (bucket_id, name) values ('product-images', 'x.webp')`;
    await expect(as(db, { userId: alice }, () => db.query(insertObject))).rejects.toThrow(/row-level security/);
    const ok = await as(db, { userId: admin }, () => db.query(insertObject));
    expect(ok.affectedRows).toBe(1);
  });
});

describe("orders, payments and private tables", () => {
  it("gives customers no direct read of the order tables, which hold the owner's private notes", async () => {
    for (const table of ["orders", "order_items", "order_events"]) {
      const asCustomer = await as(db, { userId: alice }, () => db.query(`select * from public.${table}`));
      expect(asCustomer.rows, table).toHaveLength(0);
      const asAdmin = await as(db, { userId: admin }, () => db.query(`select * from public.${table}`));
      expect(asAdmin.rows.length, table).toBeGreaterThan(0);
    }
  });

  it("gives anonymous visitors no access to orders or private tables", async () => {
    for (const table of ["orders", "payments", "notifications", "webhook_events", "newsletter_subscribers", "profiles"]) {
      await expect(as(db, "anon", () => db.query(`select * from public.${table}`))).rejects.toThrow(/permission denied/);
    }
  });

  it("gives signed-in customers no access to webhook events or the newsletter list", async () => {
    for (const table of ["webhook_events", "newsletter_subscribers"]) {
      await expect(as(db, { userId: alice }, () => db.query(`select * from public.${table}`))).rejects.toThrow(
        /permission denied/,
      );
    }
  });

  it("hides payments and notifications from customers, shows them to admins", async () => {
    await db.query(
      `insert into public.payments (order_id, reference, amount_minor, currency) values ($1, 'ref-1', 2150000, 'NGN')`,
      [aliceOrder],
    );
    await db.query(
      `insert into public.notifications (order_id, channel, template, recipient, idempotency_key)
       values ($1, 'whatsapp', 'order_received', '+2348012345678', 'k-1')`,
      [aliceOrder],
    );
    for (const table of ["payments", "notifications"]) {
      const asCustomer = await as(db, { userId: alice }, () => db.query(`select id from public.${table}`));
      expect(asCustomer.rows).toHaveLength(0);
      const asAdmin = await as(db, { userId: admin }, () => db.query(`select id from public.${table}`));
      // Placing an order queues messages of its own, so there may be several notifications.
      expect(asAdmin.rows.length).toBeGreaterThan(0);
    }
  });

  it("stops customers changing an order's status", async () => {
    await expect(
      as(db, { userId: alice }, () => db.query(`update public.orders set status = 'delivered' where id = $1`, [aliceOrder])),
    ).rejects.toThrow(/permission denied/i);
    const row = await db.query<{ status: string }>(`select status from public.orders where id = $1`, [aliceOrder]);
    expect(row.rows[0].status).toBe("pending_payment");
  });

  it("records order history automatically, including who made the change", async () => {
    // Payment is set by the server (see payments tests); the owner moves it on from there.
    await db.query(`update public.orders set status = 'paid', payment_status = 'paid' where id = $1`, [bobOrder]);
    await as(db, { userId: admin }, () =>
      db.query(`select public.admin_set_order_status($1, 'dispatched')`, [bobOrder]),
    );
    const events = await db.query<{ from_status: string | null; to_status: string; actor_id: string | null }>(
      `select from_status, to_status, actor_id from public.order_events where order_id = $1 order by created_at, to_status`,
      [bobOrder],
    );
    const trail = events.rows.map((e) => `${e.from_status ?? "none"}>${e.to_status}`);
    expect(trail).toContain("none>pending_payment");
    expect(trail).toContain("pending_payment>paid");
    expect(trail).toContain("paid>dispatched");
    expect(events.rows.find((e) => e.to_status === "dispatched")?.actor_id).toBe(admin);

    const stamped = await db.query<{ paid_at: string | null; dispatched_at: string | null }>(
      `select paid_at, dispatched_at from public.orders where id = $1`,
      [bobOrder],
    );
    expect(stamped.rows[0].paid_at).not.toBeNull();
    expect(stamped.rows[0].dispatched_at).not.toBeNull();
  });
});

describe("constraints", () => {
  it("rejects negative prices and negative stock", async () => {
    await expect(
      db.query(`insert into public.products (slug, name, price_minor) values ('neg', 'Neg', -1)`),
    ).rejects.toThrow();
    await expect(
      db.query(`insert into public.products (slug, name, price_minor, stock_quantity) values ('neg2', 'Neg2', 1, -1)`),
    ).rejects.toThrow();
  });

  it("rejects a compare-at price that is not higher than the price", async () => {
    await expect(
      db.query(
        `insert into public.products (slug, name, price_minor, compare_at_price_minor) values ('cmp', 'Cmp', 100, 100)`,
      ),
    ).rejects.toThrow();
  });

  it("rejects an order whose total does not match subtotal plus delivery", async () => {
    await expect(
      db.query(
        `insert into public.orders (access_token_hash, customer_name, customer_phone, delivery_zone_name,
           delivery_address, subtotal_minor, delivery_fee_minor, total_minor)
         values ($1, 'X', '+2348012345678', 'Z', 'A', 1000, 100, 999)`,
        ["b".repeat(64)],
      ),
    ).rejects.toThrow(/orders_total_matches/);
  });

  it("rejects phone numbers that are not E.164", async () => {
    await expect(
      db.query(
        `insert into public.orders (access_token_hash, customer_name, customer_phone, delivery_zone_name,
           delivery_address, subtotal_minor, total_minor)
         values ($1, 'X', '0801 234 5678', 'Z', 'A', 1000, 1000)`,
        ["c".repeat(64)],
      ),
    ).rejects.toThrow();
  });

  it("prevents duplicate payment references, notification keys and webhook events", async () => {
    await expect(
      db.query(
        `insert into public.payments (order_id, reference, amount_minor, currency) values ($1, 'ref-1', 100, 'NGN')`,
        [aliceOrder],
      ),
    ).rejects.toThrow(/unique|duplicate/i);
    await expect(
      db.query(
        `insert into public.notifications (order_id, channel, template, recipient, idempotency_key)
         values ($1, 'sms', 'order_received', '+2348012345678', 'k-1')`,
        [aliceOrder],
      ),
    ).rejects.toThrow(/unique|duplicate/i);

    await db.query(
      `insert into public.webhook_events (provider, event_key, event_type, payload)
       values ('paystack', 'charge.success:123', 'charge.success', '{}')`,
    );
    await expect(
      db.query(
        `insert into public.webhook_events (provider, event_key, event_type, payload)
         values ('paystack', 'charge.success:123', 'charge.success', '{}')`,
      ),
    ).rejects.toThrow(/unique|duplicate/i);
  });

  it("treats newsletter emails as case-insensitively unique", async () => {
    await db.query(`insert into public.newsletter_subscribers (email) values ('Fan@Example.com')`);
    await expect(
      db.query(`insert into public.newsletter_subscribers (email) values ('fan@example.com')`),
    ).rejects.toThrow(/unique|duplicate/i);
  });
});

describe("order history stays accurate", () => {
  it("keeps the product name and price on an order after the product is deleted", async () => {
    const p = await db.query<{ id: string }>(
      `insert into public.products (slug, name, price_minor) values ('to-delete', 'Short-lived pan', 777) returning id`,
    );
    const orderId = await createOrder(db, { userId: null });
    await db.query(
      `insert into public.order_items (order_id, product_id, product_name, unit_price_minor, quantity)
       values ($1, $2, 'Short-lived pan', 777, 3)`,
      [orderId, p.rows[0].id],
    );
    await db.query(`delete from public.products where id = $1`, [p.rows[0].id]);
    const item = await db.query<{ product_id: string | null; product_name: string; line_total_minor: number }>(
      `select product_id, product_name, line_total_minor from public.order_items where order_id = $1`,
      [orderId],
    );
    expect(item.rows[0]).toEqual({ product_id: null, product_name: "Short-lived pan", line_total_minor: 2331 });
  });
});

describe("search", () => {
  it("finds products by word and tolerates a typo", async () => {
    const exact = await db.query<{ slug: string }>(
      `select slug from public.products where search @@ plainto_tsquery('simple', 'frying')`,
    );
    expect(exact.rows.map((r) => r.slug)).toContain("sample-frying-pan-28");

    const typo = await db.query<{ slug: string }>(
      `select slug from public.products where extensions.similarity(name, 'fryng pan') > 0.2`,
    );
    expect(typo.rows.map((r) => r.slug)).toContain("sample-frying-pan-28");
  });
});
