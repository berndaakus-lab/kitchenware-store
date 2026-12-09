import Link from "next/link";
import { Chip, EmptyState, cardClass } from "@/components/admin/admin-ui";
import { PageHeader, buttonClass } from "@/components/ui";
import type { Category } from "@/lib/admin/types";
import { createClient } from "@/lib/supabase/server";

export const metadata = { title: "Categories" };

export default async function CategoriesPage() {
  const supabase = await createClient();
  const [{ data: categories }, { data: products }] = await Promise.all([
    supabase.from("categories").select("id, parent_id, slug, name, description, position, is_active").order("position").order("name"),
    supabase.from("products").select("category_id"),
  ]);

  const counts = new Map<string, number>();
  for (const p of products ?? []) if (p.category_id) counts.set(p.category_id, (counts.get(p.category_id) ?? 0) + 1);
  const rows = (categories ?? []) as Category[];

  return (
    <>
      <PageHeader title="Categories" description="Groups that organise your products in the shop menu.">
        <Link href="/admin/categories/new" className={buttonClass("primary")}>
          Add category
        </Link>
      </PageHeader>

      {rows.length === 0 ? (
        <div className={cardClass}>
          <EmptyState
            title="No categories yet"
            action={<Link href="/admin/categories/new" className={buttonClass("primary")}>Add a category</Link>}
          >
            Add one, such as Cookware or Bakeware, then assign products to it.
          </EmptyState>
        </div>
      ) : (
        <div className={`${cardClass} overflow-x-auto`}>
          <table className="w-full min-w-[32rem] text-left">
            <caption className="sr-only">Product categories</caption>
            <thead>
              <tr className="border-b border-line bg-surface/60 text-xs uppercase tracking-wider text-ink-muted">
                <th scope="col" className="px-5 py-3 font-semibold">Name</th>
                <th scope="col" className="px-5 py-3 font-semibold">Web address</th>
                <th scope="col" className="px-5 py-3 text-right font-semibold">Products</th>
                <th scope="col" className="px-5 py-3 font-semibold">Shown in shop</th>
                <th scope="col" className="px-5 py-3 font-semibold"><span className="sr-only">Actions</span></th>
              </tr>
            </thead>
            <tbody className="divide-y divide-line">
              {rows.map((c) => (
                <tr key={c.id} className="transition-colors hover:bg-surface/50">
                  <th scope="row" className="px-5 py-3 font-medium">{c.name}</th>
                  <td className="px-5 py-3 text-ink-muted">{c.slug}</td>
                  <td className="px-5 py-3 text-right tabular-nums">{counts.get(c.id) ?? 0}</td>
                  <td className="px-5 py-3">{c.is_active ? <Chip tone="good">Yes</Chip> : <Chip tone="neutral">Hidden</Chip>}</td>
                  <td className="px-5 py-3 text-right">
                    <Link href={`/admin/categories/${c.id}`} className={buttonClass("secondary")}>
                      Edit<span className="sr-only"> {c.name}</span>
                    </Link>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </>
  );
}
