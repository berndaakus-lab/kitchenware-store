import Link from "next/link";
import { NewsletterForm } from "@/components/shop/newsletter-form";
import { ProductGrid } from "@/components/shop/product-tile";
import { ProductImage } from "@/components/shop/product-image";
import { siteConfig } from "@/config/site";
import { baseParams } from "@/lib/catalogue/params";
import { getBestSellers, getCategories, getDeliveryPromo, listProducts } from "@/lib/catalogue/queries";
import { buttonClass } from "@/components/admin/ui";
import { PageTransition } from "@/components/shop/page-transition";
import { Reveal } from "@/components/shop/reveal";
import { formatMoney } from "@/lib/money";

const section = "mx-auto w-full max-w-6xl px-5 sm:px-8";

function SectionHeading({ title, href, linkLabel }: { title: string; href?: string; linkLabel?: string }) {
  return (
    <Reveal className="mb-6 flex items-baseline justify-between gap-4">
      <h2 className="text-title">{title}</h2>
      {href ? (
        <Link href={href} className="inline-flex min-h-11 shrink-0 items-center text-sm font-medium text-enamel underline underline-offset-4">
          {linkLabel ?? "See all"}
        </Link>
      ) : null}
    </Reveal>
  );
}

export default async function HomePage() {
  const [featured, newest, bestSellers, categories, promo] = await Promise.all([
    listProducts(baseParams({ pageSize: 4 }), { featuredOnly: true }),
    listProducts(baseParams({ pageSize: 4, sort: "newest", inStockOnly: true })),
    getBestSellers(4),
    getCategories(),
    getDeliveryPromo(),
  ]);

  const hero = featured.items[0] ?? newest.items[0] ?? null;
  const empty = !hero;

  return (
    <PageTransition>
      {/* Hero: one large photograph, text left-aligned beside it. */}
      <section className={`${section} grid items-center gap-8 pb-16 pt-10 sm:pt-14 lg:grid-cols-[1.05fr_1fr] lg:gap-14`}>
        <div>
          <h1 className="hero-in max-w-[14ch] text-display" style={{ "--i": 0 } as React.CSSProperties}>Good tools make cooking easier.</h1>
          <p className="hero-in mt-6 max-w-[46ch] text-lg text-ink-muted" style={{ "--i": 1 } as React.CSSProperties}>
            Cookware, bakeware and kitchen tools chosen to last, delivered to your door.
          </p>
          {promo ? (
            <p className="hero-in mt-4 text-sm" style={{ "--i": 2 } as React.CSSProperties}>
              Free {promo.zoneName.toLowerCase()} on orders over {formatMoney(promo.thresholdMinor)}.
            </p>
          ) : null}
          <div className="hero-in mt-8 flex flex-wrap gap-3" style={{ "--i": 3 } as React.CSSProperties}>
            <Link href="/shop" className={buttonClass("primary", "px-6")}>
              Shop all products
            </Link>
            {categories[0] ? (
              <Link href={`/categories/${categories[0].slug}`} className={buttonClass("secondary", "px-6")}>
                Browse {categories[0].name.toLowerCase()}
              </Link>
            ) : null}
          </div>
        </div>

        {hero ? (
          <Link href={`/products/${hero.slug}`} className="group block" aria-label={`${hero.name}, ${formatMoney(hero.priceMinor)}`}>
            <ProductImage
              src={hero.coverUrl}
              alt={hero.coverAlt ?? hero.name}
              sizes="(min-width: 1024px) 45vw, 100vw"
              priority
              ratio="aspect-square"
              imageClassName="hero-settle"
            />
            <p className="mt-3 text-sm text-ink-muted">
              {hero.name} <span aria-hidden="true">·</span> <span className="tabular-nums">{formatMoney(hero.priceMinor)}</span>
            </p>
          </Link>
        ) : null}
      </section>

      {empty ? (
        <section className={`${section} pb-8`}>
          <p className="max-w-[52ch] text-ink-muted">The range is being photographed and will be here shortly. Check back soon.</p>
        </section>
      ) : null}

      {featured.items.length > 0 ? (
        <section className={`${section} pb-20`} aria-labelledby="featured-heading">
          <Reveal>
            <div className="mb-6 flex items-baseline justify-between gap-4">
              <h2 id="featured-heading" className="text-title">Featured</h2>
              <Link href="/shop" className="inline-flex min-h-11 items-center text-sm font-medium text-enamel underline underline-offset-4">
                See all
              </Link>
            </div>
          </Reveal>
          <ProductGrid products={featured.items} />
        </section>
      ) : null}

      {categories.length > 0 ? (
        <section className={`${section} pb-20`} aria-labelledby="categories-heading">
          <Reveal>
            <h2 id="categories-heading" className="mb-2 text-title">Shop by category</h2>
          </Reveal>
          <ul className="border-t border-line">
            {categories.map((c, i) => (
              <li key={c.id} className="border-b border-line">
                <Reveal index={i}>
                <Link href={`/categories/${c.slug}`} className="group flex min-h-16 items-baseline justify-between gap-6 py-4">
                  <span>
                    <span className="font-display text-heading group-hover:underline group-hover:decoration-1 group-hover:underline-offset-4">
                      {c.name}
                    </span>
                    {c.description ? <span className="mt-0.5 block text-sm text-ink-muted">{c.description}</span> : null}
                  </span>
                  <span className="shrink-0 text-sm text-ink-muted tabular-nums">
                    {c.productCount} {c.productCount === 1 ? "product" : "products"}
                  </span>
                </Link>
                </Reveal>
              </li>
            ))}
          </ul>
        </section>
      ) : null}

      {newest.items.length > 0 ? (
        <section className={`${section} pb-20`}>
          <SectionHeading title="New arrivals" href="/shop?sort=newest&stock=in" />
          <ProductGrid products={newest.items} />
        </section>
      ) : null}

      {bestSellers.length > 0 ? (
        <section className={`${section} pb-20`}>
          <SectionHeading title="Best sellers" />
          <ProductGrid products={bestSellers} />
        </section>
      ) : null}

      <section className={`${section} pb-20`}>
        <Reveal className="max-w-[60ch] border-t-2 border-brass pt-6">
          <h2 className="text-title">Made for real kitchens</h2>
          <p className="mt-4 text-ink-muted">
            {siteConfig.name} stocks cookware, bakeware, knives and tableware for everyday cooking. Browse by category, or search for what you need.
          </p>
        </Reveal>
      </section>

      <section className="bg-surface">
        <Reveal className={`${section} py-14`}>
          <h2 className="text-title">New arrivals and offers, by email</h2>
          <p className="mt-3 max-w-[50ch] text-ink-muted">
            A short note when something new comes in.
          </p>
          <div className="mt-6">
            <NewsletterForm />
          </div>
        </Reveal>
      </section>
    </PageTransition>
  );
}
