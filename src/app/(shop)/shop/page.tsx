import type { Metadata } from "next";
import { Suspense } from "react";
import { Listing, ListingFallback } from "@/components/shop/listing";
import { PageTransition } from "@/components/shop/page-transition";
import { siteConfig } from "@/config/site";
import { pageMetadata } from "@/lib/seo";

// Filtered and paginated views all point back to the plain listing (the canonical address).
export const metadata: Metadata = pageMetadata({
  title: "Shop all cookware, bakeware and kitchen tools",
  description: `Browse the full range of cookware, bakeware, knives, tableware and kitchen tools. Delivered to your door in ${siteConfig.region}.`,
  path: "/shop",
  keywords: ["shop cookware online", "buy kitchen tools online", `cookware ${siteConfig.region}`, "pots and pans", "bakeware"],
});

export default function ShopPage({ searchParams }: PageProps<"/shop">) {
  return (
    <PageTransition>
    <div className="mx-auto w-full max-w-6xl px-5 pb-8 pt-10 sm:px-8">
      <h1 className="mb-8 text-title">Shop all products</h1>
      <Suspense fallback={<ListingFallback />}>
        <Listing searchParams={searchParams} basePath="/shop" />
      </Suspense>
    </div>
    </PageTransition>
  );
}
