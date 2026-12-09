import Link from "next/link";
import { Badge, PageHeader, buttonClass, inputClass } from "@/components/ui";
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

      <form role="search" className="mb-4 flex gap-2">
        <label htmlFor="q" className="sr-only">
          Search by order number, name or phone
        </label>
        <input id="q" name="q" type="search" defaultValue={q} placeholder="Number, name or phone" className={`${inputClass} max-w-xs`} />
        <button type="submit" className={buttonClass("secondary")}>
          Search
        </button>
      </form>

      {search ? (
        <p className="mb-4 text-sm text-ink-muted">
          {total} {total === 1 ? "order matches" : "orders match"}.{" "}
          <Link href="/admin/orders" className="underline underline-offset-4">
            Clear search
          </Link>
        </p>
      ) : (
        <nav aria-label="Order filter" className="-mx-1 mb-6 flex gap-2 overflow-x-auto px-1 pb-1">
          {(Object.keys(ORDER_VIEWS) as OrderView[]).map((v) => (
            <Link
              key={v}
              href={href(v)}
              aria-current={view === v ? "page" : undefined}
              className={buttonClass(view === v ? "primary" : "secondary", "shrink-0 whitespace-nowrap")}
            >
              {ORDER_VIEWS[v].label}
            </Link>
          ))}
        </nav>
      )}

      {error ? (
        <p className="text-pepper">Couldn’t load orders. Reload the page to try again.</p>
      ) : rows.length === 0 ? (
        <p className="max-w-prose text-ink-muted">
          {search ? "Nothing matched. Try part of a name, the order number or the last digits of a phone number." : "No orders here."}
        </p>
      ) : (
        <ul className="divide-y divide-line border-y border-line">
          {rows.map((o) => (
            <li key={o.id}>
              <Link href={`/admin/orders/${o.id}`} className="grid grid-cols-[1fr_auto] gap-x-4 gap-y-1 py-4 hover:bg-surface sm:px-2">
                <span className="min-w-0 truncate font-medium">{o.customer_name}</span>
                <span className="text-right font-medium tabular-nums">{formatMoney(o.total_minor)}</span>
                <span className="text-sm text-ink-muted">
                  <span className="block tabular-nums">{o.order_number} · {o.delivery_zone_name}</span>
                  {formatDateTime(o.created_at)}
                </span>
                <span className="flex items-start justify-end gap-2">
                  {o.needs_attention ? <Badge tone="warn">Check</Badge> : null}
                  <Badge tone={statusTone(o.status)}>{ORDER_STATUS_LABEL[o.status]}</Badge>
                </span>
              </Link>
            </li>
          ))}
        </ul>
      )}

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
