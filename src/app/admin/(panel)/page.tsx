import Link from "next/link";
import { PageHeader, buttonClass } from "@/components/ui";
import { LOW_STOCK_THRESHOLD } from "@/lib/admin/types";
import { formatMoney } from "@/lib/money";
import { createClient } from "@/lib/supabase/server";

export const metadata = { title: "Overview" };

type Dashboard = {
  to_fulfil: number;
  awaiting_payment: number;
  needs_attention: number;
  on_the_way: number;
  sales_today_minor: number;
  sales_7d_minor: number;
  sales_30d_minor: number;
  paid_orders_30d: number;
  customers: number;
};

export default async function AdminOverviewPage() {
  const supabase = await createClient();
  const count = (q: PromiseLike<{ count: number | null }>) => q.then((r) => r.count ?? 0);

  const [figures, live, drafts, outOfStock, lowStock] = await Promise.all([
    supabase.rpc("admin_dashboard"),
    count(supabase.from("products").select("id", { count: "exact", head: true }).eq("status", "active")),
    count(supabase.from("products").select("id", { count: "exact", head: true }).eq("status", "draft")),
    count(
      supabase.from("products").select("id", { count: "exact", head: true })
        .eq("status", "active").eq("track_inventory", true).eq("stock_quantity", 0),
    ),
    count(
      supabase.from("products").select("id", { count: "exact", head: true })
        .eq("status", "active").eq("track_inventory", true)
        .gt("stock_quantity", 0).lte("stock_quantity", LOW_STOCK_THRESHOLD),
    ),
  ]);
  if (figures.error) console.error("Dashboard figures failed", figures.error);
  const d = (figures.data as Dashboard[] | null)?.[0];

  const orderRows = d
    ? [
        { label: "Paid, waiting to be prepared", value: d.to_fulfil, href: "/admin/orders" },
        { label: "Need your attention", value: d.needs_attention, href: "/admin/orders?view=attention", warn: Number(d.needs_attention) > 0 },
        { label: "Sent out, not yet delivered", value: d.on_the_way, href: "/admin/orders?view=sent" },
        { label: "Placed but not paid", value: d.awaiting_payment, href: "/admin/orders?view=unpaid" },
        { label: "Customers", value: d.customers, href: "/admin/customers" },
      ]
    : [];
  const shopRows = [
    { label: "Products live in the shop", value: live, href: "/admin/products?status=active" },
    { label: "Drafts not yet published", value: drafts, href: "/admin/products?status=draft" },
    { label: "Out of stock", value: outOfStock, href: "/admin/inventory?filter=out" },
    { label: `Running low (${LOW_STOCK_THRESHOLD} or fewer)`, value: lowStock, href: "/admin/inventory?filter=low" },
  ];

  const list = (rows: { label: string; value: number; href: string; warn?: boolean }[]) => (
    <dl className="divide-y divide-line border-y border-line">
      {rows.map((row) => (
        <div key={row.label} className="flex items-baseline justify-between gap-4 py-4">
          <dt>
            <Link href={row.href} className="underline decoration-line-strong underline-offset-4 hover:decoration-enamel">
              {row.label}
            </Link>
          </dt>
          <dd className={`font-display text-title tabular-nums ${row.warn ? "text-pepper" : ""}`}>{Number(row.value)}</dd>
        </div>
      ))}
    </dl>
  );

  return (
    <>
      <PageHeader title="Overview">
        <Link href="/admin/products/new" className={buttonClass("secondary")}>
          Add product
        </Link>
      </PageHeader>

      <div className="max-w-2xl">
        {d ? (
          <>
            <section aria-labelledby="sales-heading">
              <h2 id="sales-heading" className="text-heading">Sales</h2>
              <dl className="mt-3 flex flex-wrap gap-x-10 gap-y-4 border-y border-line py-4">
                {[
                  { label: "Today", value: d.sales_today_minor },
                  { label: "Last 7 days", value: d.sales_7d_minor },
                  { label: "Last 30 days", value: d.sales_30d_minor },
                ].map((s) => (
                  <div key={s.label}>
                    <dt className="text-sm text-ink-muted">{s.label}</dt>
                    <dd className="font-display text-title tabular-nums">{formatMoney(Number(s.value))}</dd>
                  </div>
                ))}
              </dl>
              <p className="mt-2 text-sm text-ink-muted">
                Money received for orders that weren’t cancelled or refunded. {Number(d.paid_orders_30d)} paid{" "}
                {Number(d.paid_orders_30d) === 1 ? "order" : "orders"} in the last 30 days.
              </p>
            </section>
            <section aria-labelledby="orders-heading" className="mt-8">
              <h2 id="orders-heading" className="mb-3 text-heading">Orders</h2>
              {list(orderRows)}
            </section>
          </>
        ) : (
          <p role="alert" className="text-pepper">
            Couldn’t load order figures. Check that the latest database migration has been applied.
          </p>
        )}

        <section aria-labelledby="shop-heading" className="mt-8">
          <h2 id="shop-heading" className="mb-3 text-heading">Shop</h2>
          {list(shopRows)}
        </section>
      </div>
    </>
  );
}
