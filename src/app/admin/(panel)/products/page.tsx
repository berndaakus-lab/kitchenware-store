import Link from "next/link";
import { Avatar } from "@/components/admin/avatar";
import { Chip, EmptyState, cardClass } from "@/components/admin/admin-ui";
import { Notice, PageHeader, buttonClass, inputClass } from "@/components/ui";
import { STATUS_LABEL, stockLabel, type Category, type ProductRow, type ProductStatus } from "@/lib/admin/types";
import { publicImageUrl } from "@/lib/images";
import { formatMoney } from "@/lib/money";
import { createClient } from "@/lib/supabase/server";
import { toggleProductFlag } from "./actions";

// Signed-in, per-request page: it may wait for its data (loading.tsx covers the wait).
export const instant = false;

export const metadata = { title: "Products" };

const PAGE_SIZE = 25;
const NOTICES: Record<string, string> = {
  archived: "Product archived. It is hidden from the shop and kept for order history.",
  deleted: "Product deleted.",
};

// What the "Sort by" box can ask for. Anything else falls back to newest edits first.
const SORTS = {
  updated: { label: "Recently edited", column: "updated_at", ascending: false },
  name: { label: "Name, A to Z", column: "name", ascending: true },
  price_low: { label: "Price, low to high", column: "price_minor", ascending: true },
  price_high: { label: "Price, high to low", column: "price_minor", ascending: false },
  stock_low: { label: "Stock, lowest first", column: "stock_quantity", ascending: true },
} as const;
type SortKey = keyof typeof SORTS;

type Row = ProductRow & { product_images: { storage_path: string; position: number }[] };

function first(v: string | string[] | undefined): string {
  return (Array.isArray(v) ? v[0] : v) ?? "";
}

export default async function ProductsPage({ searchParams }: PageProps<"/admin/products">) {
  const sp = await searchParams;
  const q = first(sp.q).trim().slice(0, 80);
  const status = first(sp.status);
  const categoryId = first(sp.category);
  const sortRaw = first(sp.sort);
  const sort: SortKey = Object.hasOwn(SORTS, sortRaw) ? (sortRaw as SortKey) : "updated";
  const page = Math.max(1, Number.parseInt(first(sp.page), 10) || 1);
  const notice = NOTICES[first(sp.notice)];

  const supabase = await createClient();
  let query = supabase
    .from("products")
    .select(
      "id, category_id, slug, name, description, specs, sku, price_minor, compare_at_price_minor, stock_quantity, track_inventory, status, is_available, is_featured, published_at, updated_at, product_images(storage_path, position)",
      { count: "exact" },
    )
    .order(SORTS[sort].column, { ascending: SORTS[sort].ascending })
    .order("name")
    .range((page - 1) * PAGE_SIZE, page * PAGE_SIZE - 1);

  if (status === "active" || status === "draft" || status === "archived") query = query.eq("status", status);
  else query = query.neq("status", "archived");
  if (categoryId) query = query.eq("category_id", categoryId);
  if (q) query = query.ilike("name", `%${q.replace(/[%_\\]/g, "\\$&")}%`);

  const [{ data, count }, { data: categories }] = await Promise.all([
    query,
    supabase.from("categories").select("id, name").order("position").order("name"),
  ]);

  const rows = (data ?? []) as unknown as Row[];
  const cats = (categories ?? []) as Pick<Category, "id" | "name">[];
  const catName = new Map(cats.map((c) => [c.id, c.name]));
  const total = count ?? 0;
  const pages = Math.max(1, Math.ceil(total / PAGE_SIZE));

  const pageHref = (p: number) => {
    const params = new URLSearchParams();
    if (q) params.set("q", q);
    if (status) params.set("status", status);
    if (categoryId) params.set("category", categoryId);
    if (sort !== "updated") params.set("sort", sort);
    if (p > 1) params.set("page", String(p));
    const s = params.toString();
    return s ? `/admin/products?${s}` : "/admin/products";
  };

  return (
    <>
      <PageHeader title="Products" description="Add products, set prices and manage photos.">
        <Link href="/admin/products/new" className={buttonClass("primary")}>
          Add product
        </Link>
      </PageHeader>

      {notice ? <div className="mb-6"><Notice kind="success">{notice}</Notice></div> : null}

      <form className={`${cardClass} mb-5 flex flex-wrap items-end gap-3 p-4`} role="search">
        <div className="flex flex-col gap-1.5">
          <label htmlFor="q" className="text-sm font-medium">Search by name</label>
          <input id="q" name="q" defaultValue={q} className={`${inputClass} w-56`} />
        </div>
        <div className="flex flex-col gap-1.5">
          <label htmlFor="status" className="text-sm font-medium">Status</label>
          <select id="status" name="status" defaultValue={status} className={`${inputClass} w-40`}>
            <option value="">All except archived</option>
            <option value="active">Live</option>
            <option value="draft">Draft</option>
            <option value="archived">Archived</option>
          </select>
        </div>
        <div className="flex flex-col gap-1.5">
          <label htmlFor="category" className="text-sm font-medium">Category</label>
          <select id="category" name="category" defaultValue={categoryId} className={`${inputClass} w-44`}>
            <option value="">All categories</option>
            {cats.map((c) => (
              <option key={c.id} value={c.id}>{c.name}</option>
            ))}
          </select>
        </div>
        <div className="flex flex-col gap-1.5">
          <label htmlFor="sort" className="text-sm font-medium">Sort by</label>
          <select id="sort" name="sort" defaultValue={sort} className={`${inputClass} w-48`}>
            {(Object.keys(SORTS) as SortKey[]).map((k) => (
              <option key={k} value={k}>{SORTS[k].label}</option>
            ))}
          </select>
        </div>
        <button type="submit" className={buttonClass("secondary")}>Apply</button>
        {q || status || categoryId || sort !== "updated" ? (
          <Link href="/admin/products" className={buttonClass("ghost")}>Clear</Link>
        ) : null}
      </form>

      {rows.length === 0 ? (
        <div className={cardClass}>
          <EmptyState
            title={q || status || categoryId ? "No products match these filters" : "No products yet"}
            action={
              q || status || categoryId ? (
                <Link href="/admin/products" className={buttonClass("secondary")}>Clear filters</Link>
              ) : (
                <Link href="/admin/products/new" className={buttonClass("primary")}>Add your first product</Link>
              )
            }
          >
            {q || status || categoryId
              ? "Try a different name, status or category."
              : "Add your first product to start building the shop."}
          </EmptyState>
        </div>
      ) : (
        <div className={`${cardClass} overflow-x-auto`}>
          <table className="w-full min-w-[48rem] text-left">
            <caption className="sr-only">Products</caption>
            <thead>
              <tr className="border-b border-line bg-surface/60 text-xs uppercase tracking-wider text-ink-muted">
                <th scope="col" className="px-5 py-3 font-semibold">Product</th>
                <th scope="col" className="px-5 py-3 font-semibold">Price</th>
                <th scope="col" className="px-5 py-3 font-semibold">Stock</th>
                <th scope="col" className="px-5 py-3 font-semibold">Status</th>
                <th scope="col" className="px-5 py-3 font-semibold">Quick settings</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-line">
              {rows.map((p) => {
                const cover = [...p.product_images].sort((a, b) => a.position - b.position)[0];
                const stock = stockLabel(p);
                return (
                  <tr key={p.id} className="align-middle transition-colors hover:bg-surface/50">
                    <th scope="row" className="px-5 py-3 font-normal">
                      <div className="flex items-center gap-3">
                        <Avatar name={p.name} src={cover ? publicImageUrl(cover.storage_path) : null} size="lg" />
                        <span>
                          <Link href={`/admin/products/${p.id}`} className="font-medium underline decoration-line-strong underline-offset-4 hover:decoration-enamel">
                            {p.name}
                          </Link>
                          <span className="block text-sm text-ink-muted">
                            {p.category_id ? catName.get(p.category_id) ?? "Unknown category" : "No category"}
                            {p.sku ? ` · ${p.sku}` : ""}
                          </span>
                        </span>
                      </div>
                    </th>
                    <td className="px-5 py-3 tabular-nums">
                      {formatMoney(p.price_minor)}
                      {p.compare_at_price_minor ? (
                        <span className="block text-sm text-ink-muted line-through">{formatMoney(p.compare_at_price_minor)}</span>
                      ) : null}
                    </td>
                    <td className="px-5 py-3"><Chip tone={stock.tone}>{stock.text}</Chip></td>
                    <td className="px-5 py-3">
                      <Chip tone={p.status === "active" ? "good" : "neutral"}>{STATUS_LABEL[p.status as ProductStatus]}</Chip>
                      {!p.is_available ? <span className="mt-1 block"><Chip tone="warn">Paused</Chip></span> : null}
                    </td>
                    <td className="px-5 py-3">
                      <div className="flex flex-wrap gap-2">
                        <form action={toggleProductFlag}>
                          <input type="hidden" name="id" value={p.id} />
                          <input type="hidden" name="flag" value="is_featured" />
                          <input type="hidden" name="value" value={String(!p.is_featured)} />
                          <button type="submit" aria-pressed={p.is_featured} className={buttonClass(p.is_featured ? "primary" : "secondary")}>
                            {p.is_featured ? "Featured" : "Feature"}
                            <span className="sr-only"> {p.name}</span>
                          </button>
                        </form>
                        <form action={toggleProductFlag}>
                          <input type="hidden" name="id" value={p.id} />
                          <input type="hidden" name="flag" value="is_available" />
                          <input type="hidden" name="value" value={String(!p.is_available)} />
                          <button type="submit" className={buttonClass("secondary")}>
                            {p.is_available ? "Pause sales" : "Resume sales"}
                            <span className="sr-only"> for {p.name}</span>
                          </button>
                        </form>
                      </div>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      )}

      {pages > 1 ? (
        <nav aria-label="Pages" className="mt-6 flex items-center gap-3 text-sm">
          {page > 1 ? <Link href={pageHref(page - 1)} className={buttonClass("secondary")}>Previous</Link> : null}
          <span className="text-ink-muted">Page {page} of {pages} ({total} products)</span>
          {page < pages ? <Link href={pageHref(page + 1)} className={buttonClass("secondary")}>Next</Link> : null}
        </nav>
      ) : null}
    </>
  );
}
