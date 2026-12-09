import Link from "next/link";
import { Avatar } from "@/components/admin/avatar";
import { StockAdjustForm } from "@/components/admin/stock-adjust-form";
import { Badge, PageHeader, buttonClass } from "@/components/ui";
import { LOW_STOCK_THRESHOLD, stockLabel, type ProductRow } from "@/lib/admin/types";
import { publicImageUrl } from "@/lib/images";
import { createClient } from "@/lib/supabase/server";

// Signed-in, per-request page: it may wait for its data (loading.tsx covers the wait).
export const instant = false;

export const metadata = { title: "Inventory" };

type Row = Pick<ProductRow, "id" | "name" | "sku" | "stock_quantity" | "track_inventory" | "status"> & {
  product_images: { storage_path: string; position: number }[];
};

export default async function InventoryPage({ searchParams }: PageProps<"/admin/inventory">) {
  const sp = await searchParams;
  const raw = Array.isArray(sp.filter) ? sp.filter[0] : sp.filter;
  const filter = raw === "low" || raw === "out" ? raw : "all";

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

  const { data } = await query;
  const rows = (data ?? []) as unknown as Row[];

  const tab = (value: string, label: string) => (
    <Link
      href={value === "all" ? "/admin/inventory" : `/admin/inventory?filter=${value}`}
      aria-current={filter === value ? "page" : undefined}
      className={buttonClass(filter === value ? "primary" : "secondary")}
    >
      {label}
    </Link>
  );

  return (
    <>
      <PageHeader title="Inventory" description="Stock levels, and a record of every change." />
      <nav aria-label="Stock filter" className="mb-6 flex flex-wrap gap-2">
        {tab("all", "All tracked products")}
        {tab("low", `Running low (${LOW_STOCK_THRESHOLD} or fewer)`)}
        {tab("out", "Out of stock")}
      </nav>

      {rows.length === 0 ? (
        <p className="max-w-prose text-ink-muted">
          {filter === "all" ? "No products with tracked stock yet." : "Nothing here. Every product in this group is in good supply."}
        </p>
      ) : (
        <ul className="divide-y divide-line border-y border-line">
          {rows.map((p) => {
            const stock = stockLabel(p);
            const cover = [...p.product_images].sort((a, b) => a.position - b.position)[0];
            return (
              <li key={p.id} className="py-4">
                <div className="flex flex-wrap items-center justify-between gap-3">
                  <div className="flex items-center gap-3">
                    <Avatar name={p.name} src={cover ? publicImageUrl(cover.storage_path) : null} />
                    <div>
                      <Link href={`/admin/products/${p.id}`} className="font-medium underline decoration-line-strong underline-offset-4 hover:decoration-enamel">
                        {p.name}
                      </Link>
                      {p.sku ? <span className="ml-2 text-sm text-ink-muted">{p.sku}</span> : null}
                    </div>
                  </div>
                  <Badge tone={stock.tone}>{stock.text}</Badge>
                </div>
                <details className="mt-3">
                  <summary className={`${buttonClass("secondary")} cursor-pointer list-none [&::-webkit-details-marker]:hidden`}>
                    Adjust stock<span className="sr-only"> for {p.name}</span>
                  </summary>
                  <div className="mt-4">
                    <StockAdjustForm productId={p.id} idPrefix={`stock-${p.id}`} />
                  </div>
                </details>
              </li>
            );
          })}
        </ul>
      )}
    </>
  );
}
