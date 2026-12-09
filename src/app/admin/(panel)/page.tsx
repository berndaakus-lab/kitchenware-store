import Link from "next/link";
import {
  Card,
  Chip,
  PaceBars,
  PipelineTile,
  StatCard,
  StockHealth,
} from "@/components/admin/dashboard-parts";
import { PageHeader, buttonClass } from "@/components/ui";
import { ActivityFeed, BestSellers, ChangeChip, SalesTrend, parseRange } from "@/components/admin/chart-parts";
import { getBestSellers, getRecentActivity, getSalesChange, getSalesDaily } from "@/lib/admin/dashboard-charts";
import { dailyPace, percentChange } from "@/lib/admin/dashboard-figures";
import { formatDateTime, statusTone } from "@/lib/admin/format";
import { LOW_STOCK_THRESHOLD } from "@/lib/admin/types";
import { formatMoney } from "@/lib/money";
import { ORDER_STATUS_LABEL, type OrderStatus } from "@/lib/orders/status";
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

type RecentOrder = {
  id: string;
  order_number: string;
  customer_name: string;
  delivery_zone_name: string;
  total_minor: number;
  status: OrderStatus;
  needs_attention: boolean;
  created_at: string;
};

type LowStockRow = { id: string; name: string; sku: string | null; stock_quantity: number };

export default async function AdminOverviewPage({ searchParams }: PageProps<"/admin">) {
  const sp = await searchParams;
  const range = parseRange(Array.isArray(sp.range) ? sp.range[0] : sp.range);
  const supabase = await createClient();
  const count = (q: PromiseLike<{ count: number | null }>) => q.then((r) => r.count ?? 0);

  // Same reads as before, plus the five newest orders and the products running lowest. All read-only, all under
  // the signed-in admin's session. The chart figures come from read-only database functions; if one is missing
  // or fails, its card is simply left out.
  const [figures, live, drafts, outOfStock, lowStock, recent, lowest, daily, change, sellers, activity] = await Promise.all([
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
    supabase
      .from("orders")
      .select("id, order_number, customer_name, delivery_zone_name, total_minor, status, needs_attention, created_at")
      .order("created_at", { ascending: false })
      .limit(5),
    supabase
      .from("products")
      .select("id, name, sku, stock_quantity")
      .eq("status", "active")
      .eq("track_inventory", true)
      .lte("stock_quantity", LOW_STOCK_THRESHOLD)
      .order("stock_quantity")
      .order("name")
      .limit(5),
    getSalesDaily(supabase, range),
    getSalesChange(supabase),
    getBestSellers(supabase, range),
    getRecentActivity(supabase),
  ]);
  if (figures.error) console.error("Dashboard figures failed", figures.error);
  if (recent.error) console.error("Recent orders failed", recent.error);
  if (lowest.error) console.error("Low stock list failed", lowest.error);
  const d = (figures.data as Dashboard[] | null)?.[0];
  const recentOrders = (recent.data ?? []) as RecentOrder[];
  const lowRows = (lowest.data ?? []) as LowStockRow[];

  const today = new Intl.DateTimeFormat("en-GH", {
    weekday: "long",
    day: "numeric",
    month: "long",
    timeZone: "Africa/Accra",
  }).format(new Date());

  const paid = d ? Number(d.paid_orders_30d) : 0;

  return (
    <>
      <PageHeader title="Overview" description={`${today}. Here is how the shop is doing.`}>
        <Link href="/admin/products/new" className={buttonClass("secondary")}>
          Add product
        </Link>
        <Link href="/admin/orders" className={buttonClass("primary")}>
          Orders to prepare
        </Link>
      </PageHeader>

      {d ? (
        <div className="grid gap-4 sm:gap-5">
          <section aria-labelledby="sales-heading" className="grid grid-cols-1 gap-4 min-[640px]:grid-cols-2 min-[640px]:gap-5 min-[1100px]:grid-cols-4">
            <h2 id="sales-heading" className="sr-only">Sales</h2>
            <StatCard
              index={0}
              icon="trend"
              label="Sales today"
              value={formatMoney(Number(d.sales_today_minor))}
              note="Money received today"
              change={change ? <ChangeChip change={percentChange(Number(d.sales_today_minor), change.prev_today_minor)} against="this time last week" /> : null}
            />
            <StatCard
              index={1}
              icon="card"
              label="Last 7 days"
              value={formatMoney(Number(d.sales_7d_minor))}
              note="Money received this week"
              change={change ? <ChangeChip change={percentChange(Number(d.sales_7d_minor), change.prev_7d_minor)} against="the 7 days before" /> : null}
            />
            <StatCard
              index={2}
              icon="stock"
              label="Last 30 days"
              value={formatMoney(Number(d.sales_30d_minor))}
              note={`${paid} paid ${paid === 1 ? "order" : "orders"}`}
              change={change ? <ChangeChip change={percentChange(Number(d.sales_30d_minor), change.prev_30d_minor)} against="the 30 days before" /> : null}
            />
            <StatCard index={3} icon="users" label="Customers" value={String(Number(d.customers))} note="Phone numbers that have ordered" />
          </section>

          <section aria-labelledby="pipeline-heading">
            <h2 id="pipeline-heading" className="sr-only">Orders that need you</h2>
            <div className="grid grid-cols-2 gap-3 sm:gap-4 min-[1100px]:grid-cols-4">
              <PipelineTile index={0} tone="blue" icon="bag" label="Paid, waiting to be prepared" value={Number(d.to_fulfil)} href="/admin/orders" />
              <PipelineTile
                index={1}
                tone={Number(d.needs_attention) > 0 ? "red" : "blue"}
                icon="alert"
                label="Need your attention"
                value={Number(d.needs_attention)}
                href="/admin/orders?view=attention"
              />
              <PipelineTile index={2} tone="blue" icon="truck" label="Sent out, not yet delivered" value={Number(d.on_the_way)} href="/admin/orders?view=sent" />
              <PipelineTile index={3} tone="brass" icon="card" label="Placed but not paid" value={Number(d.awaiting_payment)} href="/admin/orders?view=unpaid" />
            </div>
          </section>
        </div>
      ) : (
        <p role="alert" className="rounded-xl border border-pepper bg-pepper-tint px-4 py-3 text-pepper">
          Couldn’t load order figures. Check that the latest database migration has been applied.
        </p>
      )}

      <div className="mt-4 grid gap-4 sm:mt-5 sm:gap-5 min-[1100px]:grid-cols-[minmax(0,1.55fr)_minmax(0,1fr)]">
        <div className="grid content-start gap-4 sm:gap-5">
          {daily ? <SalesTrend rows={daily} range={range} /> : null}
          {d ? (
            <Card
              index={2}
              title="Sales pace"
              sub="Is today ahead of or behind a usual day? Averages are total sales divided by days."
            >
              <PaceBars
                rows={dailyPace({
                  today: Number(d.sales_today_minor),
                  last7: Number(d.sales_7d_minor),
                  last30: Number(d.sales_30d_minor),
                })}
              />
            </Card>
          ) : null}

          <Card index={3} title="Recent orders" sub="The latest five, newest first" href="/admin/orders" hrefLabel="All orders">
            {recentOrders.length === 0 ? (
              <p className="text-sm text-ink-muted">{recent.error ? "Couldn’t load orders. Reload the page to try again." : "No orders yet."}</p>
            ) : (
              <ul className="-mx-2 divide-y divide-line">
                {recentOrders.map((o) => (
                  <li key={o.id}>
                    <Link
                      href={`/admin/orders/${o.id}`}
                      className="grid grid-cols-[1fr_auto] gap-x-4 gap-y-1 rounded-xl px-2 py-3 transition-colors hover:bg-surface"
                    >
                      <span className="min-w-0 truncate font-medium">{o.customer_name}</span>
                      <span className="text-right font-semibold tabular-nums">{formatMoney(o.total_minor)}</span>
                      <span className="text-sm text-ink-muted">
                        <span className="block tabular-nums">{o.order_number} · {o.delivery_zone_name}</span>
                        {formatDateTime(o.created_at)}
                      </span>
                      <span className="flex flex-wrap items-start justify-end gap-1.5">
                        {o.needs_attention ? <Chip tone="warn">Check</Chip> : null}
                        <Chip tone={statusTone(o.status)}>{ORDER_STATUS_LABEL[o.status]}</Chip>
                      </span>
                    </Link>
                  </li>
                ))}
              </ul>
            )}
          </Card>
        </div>

        <div className="grid content-start gap-4 sm:gap-5">
          <Card index={2} title="Shop and stock" sub={`${live} live ${live === 1 ? "product" : "products"}, ${drafts} ${drafts === 1 ? "draft" : "drafts"}`} href="/admin/inventory" hrefLabel="Inventory">
            <StockHealth counts={{ live, low: lowStock, out: outOfStock }} />
          </Card>

          {sellers ? <BestSellers rows={sellers} range={range} /> : null}

          <Card
            index={3}
            title="Needs restocking"
            sub={`Out of stock or ${LOW_STOCK_THRESHOLD} or fewer left`}
            href="/admin/inventory?filter=low"
            hrefLabel="See all"
          >
            {lowRows.length === 0 ? (
              <p className="text-sm text-ink-muted">Nothing is running low. Every tracked product is in good supply.</p>
            ) : (
              <ul className="-mx-2 divide-y divide-line">
                {lowRows.map((p) => (
                  <li key={p.id}>
                    <Link
                      href={`/admin/products/${p.id}`}
                      className="flex items-center justify-between gap-3 rounded-xl px-2 py-3 transition-colors hover:bg-surface"
                    >
                      <span className="min-w-0">
                        <span className="block truncate font-medium">{p.name}</span>
                        {p.sku ? <span className="block text-sm text-ink-muted">{p.sku}</span> : null}
                      </span>
                      <Chip tone="warn">{p.stock_quantity === 0 ? "Out of stock" : `${p.stock_quantity} left`}</Chip>
                    </Link>
                  </li>
                ))}
              </ul>
            )}
          </Card>

          {activity ? <ActivityFeed rows={activity} /> : null}
        </div>
      </div>
    </>
  );
}
