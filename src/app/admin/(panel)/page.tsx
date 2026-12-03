import Link from "next/link";
import { PageHeader, buttonClass } from "@/components/admin/ui";
import { LOW_STOCK_THRESHOLD } from "@/lib/admin/types";
import { createClient } from "@/lib/supabase/server";

export const metadata = { title: "Overview" };

export default async function AdminOverviewPage() {
  const supabase = await createClient();
  const count = (q: PromiseLike<{ count: number | null }>) => q.then((r) => r.count ?? 0);

  const [live, drafts, outOfStock, lowStock, categories] = await Promise.all([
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
    count(supabase.from("categories").select("id", { count: "exact", head: true })),
  ]);

  const rows = [
    { label: "Products live in the shop", value: live, href: "/admin/products?status=active" },
    { label: "Drafts not yet published", value: drafts, href: "/admin/products?status=draft" },
    { label: "Out of stock", value: outOfStock, href: "/admin/inventory?filter=out" },
    { label: `Running low (${LOW_STOCK_THRESHOLD} or fewer)`, value: lowStock, href: "/admin/inventory?filter=low" },
    { label: "Categories", value: categories, href: "/admin/categories" },
  ];

  return (
    <>
      <PageHeader title="Overview">
        <Link href="/admin/products/new" className={buttonClass("primary")}>
          Add product
        </Link>
      </PageHeader>

      <dl className="max-w-2xl divide-y divide-line border-y border-line">
        {rows.map((row) => (
          <div key={row.label} className="flex items-baseline justify-between gap-4 py-4">
            <dt>
              <Link href={row.href} className="underline decoration-line-strong underline-offset-4 hover:decoration-enamel">
                {row.label}
              </Link>
            </dt>
            <dd className="font-display text-title tabular-nums">{row.value}</dd>
          </div>
        ))}
      </dl>

      <p className="mt-8 max-w-prose text-sm text-ink-muted">
        Orders, revenue and customers will appear here once checkout is built.
      </p>
    </>
  );
}
