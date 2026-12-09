import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { Suspense } from "react";
import { AddToCart } from "@/components/shop/add-to-cart";
import { PageTransition } from "@/components/shop/page-transition";
import { Price } from "@/components/shop/price";
import { ProductGallery } from "@/components/shop/product-gallery";
import { ProductGrid } from "@/components/shop/product-tile";
import { siteConfig } from "@/config/site";
import { getDeliveryPromo, getProduct, getRelated, getSlugs } from "@/lib/catalogue/queries";
import { availabilityOf } from "@/lib/catalogue/types";
import { formatMoney, toMajorString } from "@/lib/money";
import { LoadingMark } from "@/components/ui";

// A dynamic route needs at least one known value to prerender. With an empty catalogue the
// placeholder resolves to a 404 below.
export async function generateStaticParams() {
  const { products } = await getSlugs();
  return (products.length ? products : ["_"]).map((slug) => ({ slug }));
}

const plain = (text: string | null) => (text ?? "").replace(/\s+/g, " ").trim();

export async function generateMetadata({ params }: PageProps<"/products/[slug]">): Promise<Metadata> {
  const { slug } = await params;
  const product = await getProduct(slug);
  if (!product) return { title: "Product not found" };
  const description = plain(product.description).slice(0, 160) || `${product.name} from ${siteConfig.name}.`;
  return {
    title: product.name,
    description,
    alternates: { canonical: `/products/${product.slug}` },
    openGraph: {
      type: "website",
      title: product.name,
      description,
      images: product.coverUrl ? [{ url: product.coverUrl, alt: product.coverAlt ?? product.name }] : undefined,
    },
  };
}

// The URL is read inside Suspense so the page frame (header, footer, skeleton) can show instantly
// while the product itself, which is cached, streams in.
export default function ProductPage({ params }: PageProps<"/products/[slug]">) {
  return (
    <PageTransition>
      <Suspense fallback={<ProductSkeleton />}>
        <ProductView params={params} />
      </Suspense>
    </PageTransition>
  );
}

function ProductSkeleton() {
  return (
    <div className="mx-auto w-full max-w-6xl px-5 pb-8 pt-6 sm:px-8" aria-busy="true">
      <LoadingMark compact label="Loading product…" />
      <div className="grid gap-8 lg:grid-cols-[1.1fr_1fr] lg:gap-14">
        <div className="skeleton aspect-square rounded-md" />
        <div>
          <div className="skeleton h-10 w-3/4 rounded-sm" />
          <div className="skeleton mt-4 h-6 w-1/4 rounded-sm" />
          <div className="skeleton mt-8 h-11 w-2/3 rounded-md" />
        </div>
      </div>
    </div>
  );
}

async function ProductView({ params }: Pick<PageProps<"/products/[slug]">, "params">) {
  const { slug } = await params;
  const product = await getProduct(slug);
  if (!product) notFound();

  const [related, promo] = await Promise.all([getRelated(product, 4), getDeliveryPromo()]);
  const stock = availabilityOf(product);
  const specs = Object.entries(product.specs);
  const paragraphs = (product.description ?? "").split(/\n{2,}/).map((p) => p.trim()).filter(Boolean);

  const jsonLd = {
    "@context": "https://schema.org",
    "@type": "Product",
    name: product.name,
    description: plain(product.description) || undefined,
    sku: product.sku ?? undefined,
    image: product.images.length ? product.images.map((i) => i.url) : undefined,
    category: product.categoryName ?? undefined,
    offers: {
      "@type": "Offer",
      url: `${siteConfig.url}/products/${product.slug}`,
      priceCurrency: siteConfig.currency,
      price: toMajorString(product.priceMinor),
      availability: stock.purchasable ? "https://schema.org/InStock" : "https://schema.org/OutOfStock",
    },
  };

  return (
    <div className="mx-auto w-full max-w-6xl px-5 pb-8 pt-6 sm:px-8">
      <nav aria-label="Breadcrumb" className="mb-6 text-sm text-ink-muted">
        <ol className="flex flex-wrap items-center gap-x-2">
          <li><Link href="/shop" className="inline-flex min-h-11 items-center underline-offset-4 hover:underline">Shop</Link></li>
          {product.categorySlug ? (
            <>
              <li aria-hidden="true">/</li>
              <li>
                <Link href={`/categories/${product.categorySlug}`} className="inline-flex min-h-11 items-center underline-offset-4 hover:underline">
                  {product.categoryName}
                </Link>
              </li>
            </>
          ) : null}
        </ol>
      </nav>

      <div className="grid gap-8 lg:grid-cols-[1.1fr_1fr] lg:gap-14">
        <ProductGallery images={product.images.length ? product.images : product.coverUrl ? [{ url: product.coverUrl, alt: product.name }] : []} name={product.name} />

        <div>
          <h1 className="text-title">{product.name}</h1>
          <div className="mt-3">
            <Price priceMinor={product.priceMinor} compareAtMinor={product.compareAtMinor} large />
          </div>
          <p className={`mt-2 text-sm ${stock.state === "low" ? "text-pepper" : "text-ink-muted"}`}>{stock.label}</p>

          <div className="mt-6">
            <AddToCart
              product={{ id: product.id, slug: product.slug, name: product.name, priceMinor: product.priceMinor, image: product.coverUrl }}
              purchasable={stock.purchasable}
              maxQuantity={stock.maxQuantity}
              unavailableLabel={stock.state === "paused" ? "This product is currently unavailable." : "This product is out of stock right now."}
            />
          </div>

          {promo ? (
            <p className="mt-6 border-t border-line pt-4 text-sm text-ink-muted">
              Free {promo.zoneName.toLowerCase()} on orders over {formatMoney(promo.thresholdMinor)}.
            </p>
          ) : null}

          {paragraphs.length > 0 ? (
            <div className="mt-8 max-w-[62ch] space-y-3">
              <h2 className="text-heading">About this product</h2>
              {paragraphs.map((p, i) => (
                <p key={i} className="text-ink">{p}</p>
              ))}
            </div>
          ) : null}

          {specs.length > 0 || product.sku ? (
            <div className="mt-8">
              <h2 className="text-heading">Details</h2>
              <dl className="mt-3 border-t border-line text-sm">
                {specs.map(([k, v]) => (
                  <div key={k} className="grid grid-cols-[9rem_1fr] gap-4 border-b border-line py-2.5">
                    <dt className="text-ink-muted">{k}</dt>
                    <dd>{v}</dd>
                  </div>
                ))}
                {product.sku ? (
                  <div className="grid grid-cols-[9rem_1fr] gap-4 border-b border-line py-2.5">
                    <dt className="text-ink-muted">Product code</dt>
                    <dd>{product.sku}</dd>
                  </div>
                ) : null}
              </dl>
            </div>
          ) : null}
        </div>
      </div>

      {related.length > 0 ? (
        <section className="mt-20" aria-labelledby="related-heading">
          <h2 id="related-heading" className="mb-6 text-title">You might also like</h2>
          <ProductGrid products={related} />
        </section>
      ) : null}

      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{ __html: JSON.stringify(jsonLd).replace(/</g, "\\u003c") }}
      />
    </div>
  );
}
