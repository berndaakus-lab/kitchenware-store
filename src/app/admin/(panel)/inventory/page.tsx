import Link from "next/link";
import { Avatar } from "@/components/admin/avatar";
import { Chip, EmptyState, FilterPills, cardClass } from "@/components/admin/admin-ui";
import { RecentStockChanges } from "@/components/admin/chart-parts";
import { getRecentStockChanges } from "@/lib/admin/dashboard-charts";
import { StockAdjustForm } from "@/components/admin/stock-adjust-form";
import { PageHeader, buttonClass, inputClass } from "@/components/ui";
import { barPercent, stockSegments } from "@/lib/admin/dashboard-figures";
import { LOW_STOCK_THRESHOLD, stockLabel, type ProductRow } from "@/lib/admin/types";
import { publicImageUrl } from "@/lib/images";
import { createClient } from "@/lib/supabase/server";

// Signed-in, per-request page: it may wait for its data (loading.tsx covers the wait).
export const instant = false;

export const metadata = { title: "Inventory" };

type Row = Pick<ProductRow, "id" | "name" | "sku" | "stock_quantity" | "track_inventory" | "status"> & {
  product_images: { storage_path: string; position: number }[];
};

const first = (v: string | string[] | undefined) => (Array.isArray(v) ? v[0] : v) ?? "";

export default async function InventoryPage({ searchParams }: PageProps<"/admin/inventory">) {
  const sp = await searchParams;
  const raw = first(sp.filter);
  const filter = raw === "low" || raw === "out" ? raw : "all";
  // Search by name or SKU. Characters that mean something inside the filter are dropped.
  const q = first(sp.q).replace(/[,()*%_\\"':]/g, " ").replace(/\s+/g, " ").trim().slice(0, 60);

  const supabase = await createClient();
  let query = supabase
    .from("products")
    .select("id, name, sku, stock_quantity, track_inventory, status, product_images(storage_path, position)")
    .eq("track_inventory", true)
    .neq("status", "archived")
    .order("stock_quantity")
    .order("name")
    .limit(200);
  if (filter === "out") query = query.eq("stock_quantity", 0);
  if (filter === "low") query = query.gt("stock_quantity", 0).lte("stock_quantity", LOW_STOCK_THRESHOLD);
  if (q) query = query.or(`name.ilike.*${q}*,sku.ilike.*${q}*`);

  const count = (q2: PromiseLike<{ count: number | null }>) => q2.then((r) => r.count ?? 0);
  const tracked = () => supabase.from("products").select("id", { count: "exact", head: true }).eq("track_inventory", true).neq("status", "archived");
  const [{ data }, all, low, out, changes] = await Promise.all([
    query,
    count(tracked()),
    count(tracked().gt("stock_quantity", 0).lte("stock_quantity", LOW_STOCK_THRESHOLD)),
    count(tracked().eq("stock_quantity", 0)),
    getRecentStockChanges(supabase),
  ]);
  const rows = (data ?? []) as unknown as Row[];
  const health = stockSegments({ live: all, low, out });

  // Bars share one scale so they can be compared: 20 units, or the next ten up if something has more.
  const scale = Math.max(20, Math.ceil(Math.max(0, ...rows.map((r) => r.stock_quantity)) / 10) * 10);
  const markerAt = (LOW_STOCK_THRESHOLD / scale) * 100;

  const href = (value: string) => {
    const params = new URLSearchParams();
    if (value !== "all") params.set("filter", value);
    if (q) params.set("q", q);
    const s = params.toString();
    return s ? `/admin/inventory?${s}` : "/admin/inventory";
  };

  return (
    <>
      <PageHeader title="Inventory" description="Stock levels, and a record of every change." />

      <section aria-label="Stock summary" className="mb-5 grid grid-cols-3 gap-3 sm:gap-4">
        {health.segments.map((s) => (
          <div key={s.key} className={`${cardClass} p-4`}>
            <p className="text-[0.8125rem] text-ink-muted">{s.label}</p>
            <p className={`mt-1 text-2xl font-bold tracking-tight tabular-nums ${s.key === "out" && s.count > 0 ? "text-pepper" : ""}`}>
              {s.count}
            </p>
          </div>
        ))}
      </section>

      <div className="mb-4 grid gap-3">
        <form role="search" className="flex max-w-xl gap-2">
          {filter !== "all" ? <input type="hidden" name="filter" value={filter} /> : null}
          <label htmlFor="inv-q" className="sr-only">
            Search by product name or SKU
          </label>
          <input id="inv-q" name="q" type="search" defaultValue={q} placeholder="Product name or SKU" className={`${inputClass} flex-1`} />
          <button type="submit" className={buttonClass("secondary")}>
            Search
          </button>
        </form>
        <FilterPills
          label="Stock filter"
          items={[
            { href: href("all"), label: "All tracked products", current: filter === "all" },
            { href: href("low"), label: `Running low (${LOW_STOCK_THRESHOLD} or fewer)`, current: filter === "low" },
            { href: href("out"), label: "Out of stock", current: filter === "out" },
          ]}
        />
      </div>

      <section aria-label="Products" className={cardClass}>
        {rows.length === 0 ? (
          <EmptyState title={q ? "No products matched" : filter === "all" ? "No products with tracked stock yet" : "Nothing here"}>
            {q
              ? "Try part of a name or SKU."
              : filter === "all"
                ? "Turn on “Track stock” on a product to count it here."
                : "Every product in this group is in good supply."}
          </EmptyState>
        ) : (
          <ul className="divide-y divide-line">
            {rows.map((p) => {
              const stock = stockLabel(p);
              const cover = [...p.product_images].sort((a, b) => a.position - b.position)[0];
              const bar = p.stock_quantity === 0 ? "bg-pepper" : p.stock_quantity <= LOW_STOCK_THRESHOLD ? "bg-brass" : "bg-leaf";
              return (
                <li key={p.id} className="px-5 py-4">
                  <div className="flex flex-wrap items-center gap-x-4 gap-y-3">
                    <div className="flex min-w-0 flex-1 basis-56 items-center gap-3">
                      <Avatar name={p.name} src={cover ? publicImageUrl(cover.storage_path) : null} />
                      <div className="min-w-0">
                        <Link href={`/admin/products/${p.id}`} className="block truncate font-medium hover:text-enamel hover:underline hover:underline-offset-4">
                          {p.name}
                        </Link>
                        {p.sku ? <span className="text-sm text-ink-muted">{p.sku}</span> : null}
                      </div>
                    </div>
                    <div className="flex basis-48 flex-col gap-1.5">
                      <div className="relative h-2.5 overflow-hidden rounded-full bg-surface" aria-hidden="true">
                        <div className={`bar-grow h-full rounded-full ${bar}`} style={{ width: `${barPercent(p.stock_quantity, scale)}%` }} />
                        <span className="absolute inset-y-0 w-px bg-ink/40" style={{ left: `${markerAt}%` }} />
                      </div>
                    </div>
                    <Chip tone={stock.tone}>{stock.text}</Chip>
                  </div>
                  <details className="mt-3">
                    <summary className={`${buttonClass("secondary")} cursor-pointer list-none [&::-webkit-details-marker]:hidden`}>
                      Adjust stock<span className="sr-only"> for {p.name}</span>
                    </summary>
                    <div className="mt-4 rounded-2xl bg-surface p-4">
                      <StockAdjustForm productId={p.id} idPrefix={`stock-${p.id}`} />
                    </div>
                  </details>
                </li>
              );
            })}
          </ul>
        )}
      </section>
      <p className="mt-3 text-sm text-ink-muted">The thin line on each bar marks {LOW_STOCK_THRESHOLD} units, where a product counts as running low.</p>
      {changes ? (
        <div className="mt-6">
          <RecentStockChanges rows={changes} />
        </div>
      ) : null}
    </>
  );
}
