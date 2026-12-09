import Link from "next/link";
import { Chip, EmptyState, cardClass } from "@/components/admin/admin-ui";
import { Notice, PageHeader, buttonClass } from "@/components/ui";
import type { CollectionRow, HomepageRow } from "@/lib/admin/types";
import { MAX_COLLECTIONS } from "@/lib/admin/validation";
import { destinationOptions } from "@/lib/homepage/destinations";
import { createClient } from "@/lib/supabase/server";
import { saveHomepage } from "./actions";
import { HomepageForm } from "./homepage-form";

// Signed-in, per-request page: it may wait for its data (loading.tsx covers the wait).
export const instant = false;

export const metadata = { title: "Homepage" };

export default async function HomepageAdminPage({ searchParams }: PageProps<"/admin/homepage">) {
  const sp = await searchParams;
  const deleted = (Array.isArray(sp.notice) ? sp.notice[0] : sp.notice) === "deleted";

  const supabase = await createClient();
  const [{ data: content }, { data: collections }, { data: categories }] = await Promise.all([
    supabase
      .from("homepage_content")
      .select("headline, subheadline, hero_image_path, hero_image_alt, primary_label, primary_href, secondary_label, secondary_href")
      .maybeSingle(),
    supabase.from("homepage_collections").select("id, title, description, image_path, image_alt, href, position, is_active").order("position").order("title"),
    supabase.from("categories").select("slug, name").order("position").order("name"),
  ]);
  const row = (content ?? null) as HomepageRow | null;
  const rows = (collections ?? []) as CollectionRow[];
  const cats = categories ?? [];

  return (
    <>
      <PageHeader title="Homepage" description="Change what visitors see first. Empty boxes use the standard wording.">
        <Link href="/" className={buttonClass("secondary")}>View homepage</Link>
      </PageHeader>

      <section aria-labelledby="top-heading">
        <h2 id="top-heading" className="mb-4 text-heading">Top of the page</h2>
        <HomepageForm
          action={saveHomepage}
          content={row}
          primaryOptions={destinationOptions(cats, row?.primary_href)}
          secondaryOptions={destinationOptions(cats, row?.secondary_href)}
        />
      </section>

      <div className="my-8" />

      <section aria-labelledby="collections-heading">
        <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
          <h2 id="collections-heading" className="text-heading">Collections</h2>
          {rows.length < MAX_COLLECTIONS ? (
            <Link href="/admin/homepage/collections/new" className={buttonClass("primary")}>Add collection</Link>
          ) : null}
        </div>
        <div className="mb-4 flex max-w-prose flex-col gap-3">
          <p className="text-ink-muted">
            Photo tiles that lead to a category or page, shown under the top of the homepage. Up to {MAX_COLLECTIONS}. With none, the homepage lists your categories instead.
          </p>
          {deleted ? <Notice kind="success">Collection deleted.</Notice> : null}
        </div>

        {rows.length === 0 ? (
          <div className={cardClass}>
            <EmptyState
              title="No collections yet"
              action={<Link href="/admin/homepage/collections/new" className={buttonClass("primary")}>Add collection</Link>}
            >
              Without collections, the homepage lists your categories instead.
            </EmptyState>
          </div>
        ) : (
          <div className={`${cardClass} overflow-x-auto`}>
            <table className="w-full min-w-[32rem] text-left">
              <caption className="sr-only">Homepage collections</caption>
              <thead>
                <tr className="border-b border-line bg-surface/60 text-xs uppercase tracking-wider text-ink-muted">
                  <th scope="col" className="px-5 py-3 font-semibold">Title</th>
                  <th scope="col" className="px-5 py-3 font-semibold">Photo</th>
                  <th scope="col" className="px-5 py-3 font-semibold">Shown</th>
                  <th scope="col" className="px-5 py-3 font-semibold"><span className="sr-only">Actions</span></th>
                </tr>
              </thead>
              <tbody className="divide-y divide-line">
                {rows.map((c) => (
                  <tr key={c.id} className="transition-colors hover:bg-surface/50">
                    <th scope="row" className="px-5 py-3 font-medium">{c.title}</th>
                    <td className="px-5 py-3 text-ink-muted">{c.image_path ? "Yes" : "None"}</td>
                    <td className="px-5 py-3">{c.is_active ? <Chip tone="good">Yes</Chip> : <Chip tone="neutral">Hidden</Chip>}</td>
                    <td className="px-5 py-3 text-right">
                      <Link href={`/admin/homepage/collections/${c.id}`} className={buttonClass("secondary")}>
                        Edit<span className="sr-only"> {c.title}</span>
                      </Link>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>
    </>
  );
}
