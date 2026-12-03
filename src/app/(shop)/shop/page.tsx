import type { Metadata } from "next";
import { Suspense } from "react";
import { Listing, ListingFallback } from "@/components/shop/listing";
import { PageTransition } from "@/components/shop/page-transition";

export const metadata: Metadata = {
  title: "Shop all products",
  description: "Browse the full range of cookware, bakeware, knives, tableware and kitchen tools.",
  // Filtered and paginated views all point back to the plain listing.
  alternates: { canonical: "/shop" },
};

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
