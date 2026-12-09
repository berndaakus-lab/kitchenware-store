import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { Suspense } from "react";
import { Listing, ListingFallback } from "@/components/shop/listing";
import { PageTransition } from "@/components/shop/page-transition";
import { JsonLd } from "@/components/seo/json-ld";
import { siteConfig } from "@/config/site";
import { getCategory, getSlugs } from "@/lib/catalogue/queries";
import { absoluteUrl, breadcrumbJsonLd, pageMetadata, snippet } from "@/lib/seo";

// A dynamic route needs at least one known value to prerender. With an empty catalogue the
// placeholder resolves to a 404 below.
export async function generateStaticParams() {
  const { categories } = await getSlugs();
  return (categories.length ? categories : ["_"]).map((slug) => ({ slug }));
}

export async function generateMetadata({ params }: PageProps<"/categories/[slug]">): Promise<Metadata> {
  const { slug } = await params;
  const category = await getCategory(slug);
  if (!category) return { title: "Category not found" };
  const lower = category.name.toLowerCase();
  return pageMetadata({
    title: `${category.name}: buy ${lower} online in ${siteConfig.region}`,
    description: snippet(category.description) || `Shop ${lower} online from ${siteConfig.name}. Delivered to your door in ${siteConfig.region}.`,
    path: `/categories/${category.slug}`,
    keywords: [category.name, `buy ${lower} online`, `${lower} ${siteConfig.region}`, `best ${lower}`],
  });
}

// The URL is read inside Suspense so the page frame can show instantly (see the product page).
export default function CategoryPage({ params, searchParams }: PageProps<"/categories/[slug]">) {
  return (
    <PageTransition>
      <Suspense fallback={<div className="mx-auto w-full max-w-6xl px-5 pb-8 pt-10 sm:px-8"><div className="mb-8 skeleton h-10 w-1/3 rounded-sm" /><ListingFallback /></div>}>
        <CategoryView params={params} searchParams={searchParams} />
      </Suspense>
    </PageTransition>
  );
}

async function CategoryView({ params, searchParams }: PageProps<"/categories/[slug]">) {
  const { slug } = await params;
  const category = await getCategory(slug);
  if (!category) notFound();

  return (
    <div className="mx-auto w-full max-w-6xl px-5 pb-8 pt-10 sm:px-8">
      <JsonLd
        data={[
          breadcrumbJsonLd([
            { name: "Home", path: "/" },
            { name: "Shop", path: "/shop" },
            { name: category.name, path: `/categories/${category.slug}` },
          ]),
          {
            "@context": "https://schema.org",
            "@type": "CollectionPage",
            name: category.name,
            url: absoluteUrl(`/categories/${category.slug}`),
            description: snippet(category.description) || undefined,
            isPartOf: { "@type": "WebSite", name: siteConfig.name, url: siteConfig.url },
          },
        ]}
      />
      <h1 className="text-title">{category.name}</h1>
      {category.description ? <p className="mt-2 mb-8 max-w-[56ch] text-ink-muted">{category.description}</p> : <div className="mb-8" />}
      <Suspense fallback={<ListingFallback />}>
        <Listing searchParams={searchParams} basePath={`/categories/${category.slug}`} fixedCategory={category.slug} />
      </Suspense>
    </div>
  );
}
