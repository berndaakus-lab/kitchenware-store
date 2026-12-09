import Link from "next/link";
import { Avatar } from "@/components/admin/avatar";
import { EmptyState, cardClass } from "@/components/admin/admin-ui";
import { PageHeader, buttonClass, inputClass } from "@/components/ui";
import { formatDateTime } from "@/lib/admin/format";
import { formatMoney } from "@/lib/money";
import { createClient } from "@/lib/supabase/server";

// Signed-in, per-request page: it may wait for its data (loading.tsx covers the wait).
export const instant = false;

export const metadata = { title: "Customers" };

const PAGE_SIZE = 25;

type Row = {
  latest_order_id: string;
  name: string;
  phone: string;
  order_count: number;
  spent_minor: number;
  last_order_at: string;
  total_count: number;
};

const first = (v: string | string[] | undefined) => (Array.isArray(v) ? v[0] : v) ?? "";

export default async function CustomersPage({ searchParams }: PageProps<"/admin/customers">) {
  const sp = await searchParams;
  const q = first(sp.q).trim().slice(0, 60);
  const page = Math.max(1, Number.parseInt(first(sp.page), 10) || 1);

  const supabase = await createClient();
  const { data, error } = await supabase.rpc("admin_customers", {
    p_query: q || null,
    p_limit: PAGE_SIZE,
    p_offset: (page - 1) * PAGE_SIZE,
  });
  if (error) console.error("Customer list failed", error);
  const rows = (data ?? []) as Row[];
  const total = rows.length ? Number(rows[0].total_count) : 0;
  const pages = Math.max(1, Math.ceil(total / PAGE_SIZE));
  const href = (p: number) => {
    const params = new URLSearchParams();
    if (q) params.set("q", q);
    if (p > 1) params.set("page", String(p));
    const s = params.toString();
    return s ? `/admin/customers?${s}` : "/admin/customers";
  };

  return (
    <>
      <PageHeader title="Customers" description="People who have ordered from the shop." />
      <form role="search" className="mb-4 flex max-w-xl gap-2">
        <label htmlFor="q" className="sr-only">
          Search by name, phone or email
        </label>
        <input id="q" name="q" type="search" defaultValue={q} placeholder="Name, phone or email" className={`${inputClass} flex-1`} />
        <button type="submit" className={buttonClass("secondary")}>
          Search
        </button>
      </form>

      {error ? (
        <p role="alert" className={`${cardClass} p-5 text-pepper`}>Couldn’t load customers. Reload the page to try again.</p>
      ) : rows.length === 0 ? (
        <div className={cardClass}>
          <EmptyState title={q ? "Nobody matched" : "No customers yet"}>
            {q ? "Try part of a name, a phone number or an email." : "Customers appear here once they place an order."}
          </EmptyState>
        </div>
      ) : (
        <ul className={`${cardClass} divide-y divide-line`}>
          {rows.map((c) => (
            <li key={c.phone}>
              <Link href={`/admin/customers/${c.latest_order_id}`} className="flex items-center gap-4 px-5 py-4 transition-colors hover:bg-surface">
                <Avatar name={c.name} />
                <span className="grid min-w-0 flex-1 grid-cols-[1fr_auto] gap-x-4 gap-y-1">
                  <span className="truncate font-medium">{c.name}</span>
                  <span className="text-right font-medium tabular-nums">{formatMoney(Number(c.spent_minor))}</span>
                  <span className="text-sm text-ink-muted tabular-nums">{c.phone}</span>
                  <span className="text-right text-sm text-ink-muted">
                    {Number(c.order_count)} {Number(c.order_count) === 1 ? "order" : "orders"} · last {formatDateTime(c.last_order_at)}
                  </span>
                </span>
              </Link>
            </li>
          ))}
        </ul>
      )}

      {pages > 1 ? (
        <nav aria-label="Pages" className="mt-6 flex items-center gap-3 text-sm">
          {page > 1 ? <Link href={href(page - 1)} className={buttonClass("secondary")}>Previous</Link> : null}
          <span className="text-ink-muted">Page {page} of {pages}</span>
          {page < pages ? <Link href={href(page + 1)} className={buttonClass("secondary")}>Next</Link> : null}
        </nav>
      ) : null}
    </>
  );
}
