import Link from "next/link";
import { Badge, PageHeader, buttonClass } from "@/components/ui";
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
        <p className="max-w-prose text-ink-muted">
          No categories yet. Add one, such as Cookware or Bakeware, then assign products to it.
        </p>
      ) : (
        <div className="overflow-x-auto">
          <table className="w-full min-w-[32rem] border-y border-line text-left">
            <caption className="sr-only">Product categories</caption>
            <thead>
              <tr className="border-b border-line text-sm text-ink-muted">
                <th scope="col" className="py-3 pr-4 font-medium">Name</th>
                <th scope="col" className="py-3 pr-4 font-medium">Web address</th>
                <th scope="col" className="py-3 pr-4 text-right font-medium">Products</th>
                <th scope="col" className="py-3 pr-4 font-medium">Shown in shop</th>
                <th scope="col" className="py-3 font-medium"><span className="sr-only">Actions</span></th>
              </tr>
            </thead>
            <tbody className="divide-y divide-line">
              {rows.map((c) => (
                <tr key={c.id}>
                  <th scope="row" className="py-3 pr-4 font-medium">{c.name}</th>
                  <td className="py-3 pr-4 text-ink-muted">{c.slug}</td>
                  <td className="py-3 pr-4 text-right tabular-nums">{counts.get(c.id) ?? 0}</td>
                  <td className="py-3 pr-4">{c.is_active ? <Badge tone="good">Yes</Badge> : <Badge>Hidden</Badge>}</td>
                  <td className="py-3 text-right">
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
