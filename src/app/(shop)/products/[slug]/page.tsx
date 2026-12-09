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
import { JsonLd } from "@/components/seo/json-ld";
import { absoluteUrl, breadcrumbJsonLd, pageMetadata, snippet } from "@/lib/seo";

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
  if (!product) return { title: "Product not found", robots: { index: false } };
  const price = formatMoney(product.priceMinor);
  const description =
    snippet(product.description, 140) ||
    `${product.name}${product.categoryName ? ` (${product.categoryName.toLowerCase()})` : ""} from ${siteConfig.name}.`;
  const lower = product.categoryName?.toLowerCase();
  return {
    ...pageMetadata({
      title: product.categoryName ? `${product.name} | ${product.categoryName}` : product.name,
      description: `${description} ${price}. Delivered in ${siteConfig.region}.`,
      path: `/products/${product.slug}`,
      keywords: [product.name, ...(lower ? [lower, `buy ${lower} online`, `${lower} ${siteConfig.region}`] : []), `${product.name} price ${siteConfig.region}`],
      image: product.coverUrl ? { url: product.coverUrl, alt: product.coverAlt ?? product.name } : undefined,
    }),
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
        <div className="skeleton aspect-square rounded-3xl" />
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
    url: absoluteUrl(`/products/${product.slug}`),
    offers: {
      "@type": "Offer",
      url: absoluteUrl(`/products/${product.slug}`),
      itemCondition: "https://schema.org/NewCondition",
      seller: { "@type": "Organization", name: siteConfig.name },
      priceCurrency: siteConfig.currency,
      price: toMajorString(product.priceMinor),
      availability: stock.purchasable ? "https://schema.org/InStock" : "https://schema.org/OutOfStock",
    },
  };

  const dot = stock.state === "in_stock" ? "bg-leaf" : stock.state === "low" ? "bg-pepper" : "bg-line-strong";
  const whatsapp = siteConfig.contact.whatsapp;

  return (
    <div className="mx-auto w-full max-w-6xl px-5 pb-8 pt-6 sm:px-8">
      <nav aria-label="Breadcrumb" className="mb-4 text-sm text-ink-muted">
        <ol className="flex flex-wrap items-center gap-x-2">
          <li><Link href="/shop" className="inline-flex min-h-11 items-center underline-offset-4 hover:text-ink hover:underline">Shop</Link></li>
          {product.categorySlug ? (
            <>
              <li aria-hidden="true">/</li>
              <li>
                <Link href={`/categories/${product.categorySlug}`} className="inline-flex min-h-11 items-center underline-offset-4 hover:text-ink hover:underline">
                  {product.categoryName}
                </Link>
              </li>
            </>
          ) : null}
          <li aria-hidden="true">/</li>
          <li aria-current="page" className="max-w-[30ch] truncate text-ink">{product.name}</li>
        </ol>
      </nav>

      <div className="grid gap-8 lg:grid-cols-[1.1fr_1fr] lg:gap-14">
        <ProductGallery images={product.images.length ? product.images : product.coverUrl ? [{ url: product.coverUrl, alt: product.name }] : []} name={product.name} />

        <div>
          {product.categorySlug ? (
            <Link
              href={`/categories/${product.categorySlug}`}
              className="inline-flex min-h-8 items-center rounded-full bg-surface px-3 text-xs font-semibold uppercase tracking-[0.12em] text-enamel hover:bg-line"
            >
              {product.categoryName}
            </Link>
          ) : null}
          <h1 className="mt-3 text-title">{product.name}</h1>

          <div className="mt-5 rounded-3xl border border-line bg-paper p-5 shadow-sm sm:p-6">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <Price priceMinor={product.priceMinor} compareAtMinor={product.compareAtMinor} large />
              <p className={`inline-flex items-center gap-2 rounded-full bg-surface px-3 py-1 text-sm font-medium ${stock.state === "low" ? "text-pepper" : "text-ink"}`}>
                <span aria-hidden="true" className={`size-2 rounded-full ${dot}`} />
                {stock.label}
              </p>
            </div>

            <div className="mt-5 border-t border-line pt-5">
              <AddToCart
                product={{ id: product.id, slug: product.slug, name: product.name, priceMinor: product.priceMinor, image: product.coverUrl }}
                purchasable={stock.purchasable}
                maxQuantity={stock.maxQuantity}
                unavailableLabel={stock.state === "paused" ? "This product is currently unavailable." : "This product is out of stock right now."}
              />
            </div>

            {promo ? (
              <p className="mt-4 rounded-2xl bg-surface px-4 py-3 text-sm">
                Free {promo.zoneName.toLowerCase()} on orders over {formatMoney(promo.thresholdMinor)}.
              </p>
            ) : null}

            <p className="mt-4 flex flex-wrap gap-x-5 text-sm">
              <Link href="/returns" className="inline-flex min-h-11 items-center font-medium text-enamel underline underline-offset-4">
                Delivery and returns
              </Link>
              {whatsapp ? (
                <a
                  href={`https://wa.me/${whatsapp}?text=${encodeURIComponent(`Hello, I have a question about ${product.name}.`)}`}
                  rel="noopener"
                  className="inline-flex min-h-11 items-center font-medium text-enamel underline underline-offset-4"
                >
                  Ask us about this product
                </a>
              ) : null}
            </p>
          </div>

          {paragraphs.length > 0 ? (
            <section className="mt-8 max-w-[62ch] space-y-3" aria-labelledby="about-heading">
              <h2 id="about-heading" className="text-heading">About this product</h2>
              {paragraphs.map((p, i) => (
                <p key={i} className="text-ink">{p}</p>
              ))}
            </section>
          ) : null}

          {specs.length > 0 || product.sku ? (
            <section className="mt-8" aria-labelledby="details-heading">
              <h2 id="details-heading" className="text-heading">Details</h2>
              <dl className="mt-3 overflow-hidden rounded-2xl border border-line text-sm">
                {[...specs, ...(product.sku ? [["Product code", product.sku] as [string, string]] : [])].map(([k, v]) => (
                  <div key={k} className="grid grid-cols-[9rem_1fr] gap-4 px-4 py-3 odd:bg-surface">
                    <dt className="text-ink-muted">{k}</dt>
                    <dd>{v}</dd>
                  </div>
                ))}
              </dl>
            </section>
          ) : null}
        </div>
      </div>

      {related.length > 0 ? (
        <section className="mt-20" aria-labelledby="related-heading">
          <div className="mb-6 flex items-end justify-between gap-4 border-b border-line pb-4">
            <div>
              <span aria-hidden="true" className="mb-3 block h-0.5 w-10 bg-brass" />
              <h2 id="related-heading" className="text-title">You might also like</h2>
            </div>
            <Link href={product.categorySlug ? `/categories/${product.categorySlug}` : "/shop"} className="inline-flex min-h-11 shrink-0 items-center text-sm font-medium text-enamel underline underline-offset-4">
              See more
            </Link>
          </div>
          <ProductGrid products={related} />
        </section>
      ) : null}

      <JsonLd
        data={[
          jsonLd,
          breadcrumbJsonLd([
            { name: "Home", path: "/" },
            { name: "Shop", path: "/shop" },
            ...(product.categorySlug && product.categoryName
              ? [{ name: product.categoryName, path: `/categories/${product.categorySlug}` }]
              : []),
            { name: product.name, path: `/products/${product.slug}` },
          ]),
        ]}
      />
    </div>
  );
}
