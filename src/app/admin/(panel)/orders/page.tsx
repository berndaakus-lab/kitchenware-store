import Link from "next/link";
import { Chip, EmptyState, FilterPills, cardClass } from "@/components/admin/admin-ui";
import { PageHeader, buttonClass, inputClass } from "@/components/ui";
import { formatDateTime, statusTone } from "@/lib/admin/format";
import { ORDER_VIEWS, orderSearchFilter, parseOrderView, type OrderView } from "@/lib/admin/orders";
import { formatMoney } from "@/lib/money";
import { ORDER_STATUS_LABEL, type OrderStatus } from "@/lib/orders/status";
import { createClient } from "@/lib/supabase/server";

// Signed-in, per-request page: it may wait for its data (loading.tsx covers the wait).
export const instant = false;

export const metadata = { title: "Orders" };

const PAGE_SIZE = 25;

type Row = {
  id: string;
  order_number: string;
  customer_name: string;
  customer_phone: string;
  delivery_zone_name: string;
  total_minor: number;
  status: OrderStatus;
  needs_attention: boolean;
  created_at: string;
};

const first = (v: string | string[] | undefined) => (Array.isArray(v) ? v[0] : v) ?? "";

export default async function OrdersPage({ searchParams }: PageProps<"/admin/orders">) {
  const sp = await searchParams;
  const q = first(sp.q).slice(0, 60);
  const search = orderSearchFilter(q);
  // A search looks through every order, whichever tab was open.
  const view: OrderView = search ? "all" : parseOrderView(first(sp.view));
  const page = Math.max(1, Number.parseInt(first(sp.page), 10) || 1);

  const supabase = await createClient();
  let query = supabase
    .from("orders")
    .select("id, order_number, customer_name, customer_phone, delivery_zone_name, total_minor, status, needs_attention, created_at", {
      count: "exact",
    })
    // Orders waiting to be prepared are worked oldest first; everything else reads newest first.
    .order("created_at", { ascending: view === "fulfil" })
    .range((page - 1) * PAGE_SIZE, page * PAGE_SIZE - 1);

  const statuses = ORDER_VIEWS[view].statuses;
  if (statuses) query = query.in("status", [...statuses]);
  if (view === "attention") query = query.eq("needs_attention", true);
  if (search) query = query.or(search);

  const { data, count, error } = await query;
  if (error) console.error("Order list failed", error);
  const rows = (data ?? []) as Row[];
  const total = count ?? 0;
  const pages = Math.max(1, Math.ceil(total / PAGE_SIZE));

  const href = (v: OrderView, p = 1) => {
    const params = new URLSearchParams();
    if (search) params.set("q", q);
    else if (v !== "fulfil") params.set("view", v);
    if (p > 1) params.set("page", String(p));
    const s = params.toString();
    return s ? `/admin/orders?${s}` : "/admin/orders";
  };

  return (
    <>
      <PageHeader title="Orders" description="Everything customers have ordered, newest first." />

      <div className="mb-4 grid gap-3">
        <form role="search" className="flex max-w-xl gap-2">
          <label htmlFor="q" className="sr-only">
            Search by order number, name or phone
          </label>
          <input id="q" name="q" type="search" defaultValue={q} placeholder="Number, name or phone" className={`${inputClass} flex-1`} />
          <button type="submit" className={buttonClass("secondary")}>
            Search
          </button>
        </form>
        {search ? (
          <p className="text-sm text-ink-muted">
            {total} {total === 1 ? "order matches" : "orders match"}.{" "}
            <Link href="/admin/orders" className="font-medium text-enamel underline underline-offset-4">
              Clear search
            </Link>
          </p>
        ) : (
          <FilterPills
            label="Order filter"
            items={(Object.keys(ORDER_VIEWS) as OrderView[]).map((v) => ({
              href: href(v),
              label: ORDER_VIEWS[v].label,
              current: view === v,
            }))}
          />
        )}
      </div>

      <section aria-label="Orders" className={cardClass}>
        {error ? (
          <p role="alert" className="p-5 text-pepper">Couldn’t load orders. Reload the page to try again.</p>
        ) : rows.length === 0 ? (
          <EmptyState title={search ? "No orders matched" : "No orders here"}>
            {search
              ? "Try part of a name, the order number or the last digits of a phone number."
              : "Orders will appear here as customers place them."}
          </EmptyState>
        ) : (
          <>
            <div
              aria-hidden="true"
              className="hidden grid-cols-[minmax(0,2fr)_minmax(0,1.2fr)_minmax(0,1.2fr)_7rem_minmax(0,1.4fr)] gap-4 border-b border-line px-5 py-3 text-xs font-semibold uppercase tracking-wider text-ink-muted min-[900px]:grid"
            >
              <span>Customer</span>
              <span>Delivery</span>
              <span>Placed</span>
              <span className="text-right">Total</span>
              <span>Status</span>
            </div>
            <ul className="divide-y divide-line">
              {rows.map((o) => (
                <li key={o.id}>
                  <Link
                    href={`/admin/orders/${o.id}`}
                    className="grid grid-cols-[1fr_auto] gap-x-4 gap-y-1 px-5 py-4 transition-colors hover:bg-surface min-[900px]:grid-cols-[minmax(0,2fr)_minmax(0,1.2fr)_minmax(0,1.2fr)_7rem_minmax(0,1.4fr)] min-[900px]:items-center"
                  >
                    <span className="min-w-0">
                      <span className="block truncate font-medium">{o.customer_name}</span>
                      <span className="block text-sm tabular-nums text-ink-muted">{o.order_number}</span>
                    </span>
                    <span className="text-right font-semibold tabular-nums min-[900px]:order-4">{formatMoney(o.total_minor)}</span>
                    <span className="text-sm text-ink-muted min-[900px]:order-2">
                      {o.delivery_zone_name}
                      <span className="min-[900px]:hidden"> · {formatDateTime(o.created_at)}</span>
                    </span>
                    <span className="flex flex-wrap items-start justify-end gap-1.5 min-[900px]:order-5 min-[900px]:justify-start">
                      {o.needs_attention ? <Chip tone="warn">Check</Chip> : null}
                      <Chip tone={statusTone(o.status)}>{ORDER_STATUS_LABEL[o.status]}</Chip>
                    </span>
                    <span className="hidden text-sm text-ink-muted min-[900px]:order-3 min-[900px]:block">{formatDateTime(o.created_at)}</span>
                  </Link>
                </li>
              ))}
            </ul>
          </>
        )}
      </section>

      {pages > 1 ? (
        <nav aria-label="Pages" className="mt-6 flex items-center gap-3 text-sm">
          {page > 1 ? <Link href={href(view, page - 1)} className={buttonClass("secondary")}>Previous</Link> : null}
          <span className="text-ink-muted">Page {page} of {pages}</span>
          {page < pages ? <Link href={href(view, page + 1)} className={buttonClass("secondary")}>Next</Link> : null}
        </nav>
      ) : null}
    </>
  );
}
