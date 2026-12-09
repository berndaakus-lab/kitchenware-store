import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { createDb, type Db } from "./harness";

// The whole surface a browser can reach with the public key. Adding to it should be a decision:
// if a new migration widens it, update these lists on purpose.
const ANON_FUNCTIONS = ["best_sellers", "catalogue_list", "is_admin"];
// Every admin_* function and adjust_stock check is_admin() themselves.
const CUSTOMER_FUNCTIONS = [
  ...ANON_FUNCTIONS,
  "adjust_stock",
  "admin_best_sellers",
  "admin_customers",
  "admin_dashboard",
  "admin_recent_activity",
  "admin_recent_stock_changes",
  "admin_sales_change",
  "admin_sales_daily",
  "admin_set_opt_out",
  "admin_set_order_status",
  "admin_update_order",
  "claim_my_orders",
  "my_orders",
].sort();
const ANON_READABLE = ["categories", "delivery_zones", "homepage_collections", "homepage_content", "product_images", "products"];

let db: Db;

beforeAll(async () => {
  db = await createDb();
});
afterAll(async () => {
  await db.close();
});

const callable = async (role: string) =>
  (
    await db.query<{ proname: string }>(
      `select p.proname from pg_proc p
        where p.pronamespace = 'public'::regnamespace
          and p.prorettype <> 'trigger'::regtype
          and has_function_privilege($1, p.oid, 'execute')
        order by p.proname`,
      [role],
    )
  ).rows.map((r) => r.proname);

const tables = async (role: string, privilege: string) =>
  (
    await db.query<{ relname: string }>(
      `select c.relname from pg_class c
        where c.relnamespace = 'public'::regnamespace and c.relkind = 'r'
          and has_any_column_privilege($1, c.oid, $2)
        order by c.relname`,
      [role, privilege],
    )
  ).rows.map((r) => r.relname);

describe("what the browser roles can reach", () => {
  it("limits which functions visitors and customers can call", async () => {
    expect(await callable("anon")).toEqual(ANON_FUNCTIONS);
    expect(await callable("authenticated")).toEqual(CUSTOMER_FUNCTIONS);
  });

  it("lets visitors read the catalogue and write nothing", async () => {
    expect(await tables("anon", "select")).toEqual(ANON_READABLE);
    expect(await tables("anon", "insert")).toEqual([]);
    expect(await tables("anon", "update")).toEqual([]);
  });

  it("never lets a signed-in user write orders, payments or messages directly", async () => {
    const writable = [...(await tables("authenticated", "insert")), ...(await tables("authenticated", "update"))];
    for (const table of ["orders", "order_items", "payments", "notifications", "notification_opt_outs", "webhook_events"]) {
      expect(writable).not.toContain(table);
    }
  });

  it("has row level security on every table", async () => {
    const open = await db.query(
      `select relname from pg_class where relnamespace = 'public'::regnamespace and relkind = 'r' and not relrowsecurity`,
    );
    expect(open.rows).toEqual([]);
  });
});
