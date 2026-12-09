import type { Metadata } from "next";
import Link from "next/link";
import { JsonLd } from "@/components/seo/json-ld";
import { absoluteUrl, pageMetadata } from "@/lib/seo";
import { NewsletterForm } from "@/components/shop/newsletter-form";
import { ProductGrid } from "@/components/shop/product-tile";
import { ProductImage } from "@/components/shop/product-image";
import { siteConfig } from "@/config/site";
import { baseParams } from "@/lib/catalogue/params";
import { getBestSellers, getCategories, getDeliveryPromo, listProducts } from "@/lib/catalogue/queries";
import { buttonClass } from "@/components/ui";
import { PageTransition } from "@/components/shop/page-transition";
import { Reveal } from "@/components/shop/reveal";
import { formatMoney } from "@/lib/money";
import { getHomepageCollections, getHomepageContent } from "@/lib/homepage/queries";

export const metadata: Metadata = pageMetadata({
  title: `${siteConfig.name} | Cookware, Bakeware & Kitchen Tools in ${siteConfig.region}`,
  absoluteTitle: true,
  description: `Shop cookware, bakeware, knives, tableware and kitchen tools from ${siteConfig.name}. Chosen to last, delivered to your door in ${siteConfig.region}.`,
  path: "/",
  keywords: siteConfig.keywords,
});

/** Who the shop is, for search engines: the organisation, and the search box on the site. */
function siteJsonLd() {
  const { contact, social } = siteConfig;
  const sameAs = Object.values(social).filter((u): u is string => Boolean(u) && /^https?:\/\//.test(u as string));
  const contactPoint =
    contact.phone || contact.email
      ? [{ "@type": "ContactPoint", contactType: "customer service", telephone: contact.phone ?? undefined, email: contact.email ?? undefined, areaServed: siteConfig.region }]
      : undefined;
  return {
    "@context": "https://schema.org",
    "@graph": [
      {
        "@type": "Organization",
        "@id": absoluteUrl("/#organization"),
        name: siteConfig.name,
        url: siteConfig.url,
        logo: absoluteUrl("/brand/icon-512.png"),
        description: siteConfig.description,
        sameAs: sameAs.length ? sameAs : undefined,
        contactPoint,
      },
      {
        "@type": "WebSite",
        "@id": absoluteUrl("/#website"),
        url: siteConfig.url,
        name: siteConfig.name,
        inLanguage: siteConfig.locale,
        publisher: { "@id": absoluteUrl("/#organization") },
        potentialAction: {
          "@type": "SearchAction",
          target: { "@type": "EntryPoint", urlTemplate: absoluteUrl("/shop?q={search_term_string}") },
          "query-input": "required name=search_term_string",
        },
      },
    ],
  };
}

const section = "mx-auto w-full max-w-6xl px-5 sm:px-8";

function SectionHeading({ title, href, linkLabel }: { title: string; href?: string; linkLabel?: string }) {
  return (
    <Reveal className="mb-8 flex items-end justify-between gap-4 border-b border-line pb-4">
      <div>
        <span aria-hidden="true" className="mb-3 block h-0.5 w-10 bg-brass" />
        <h2 className="text-title">{title}</h2>
      </div>
      {href ? (
        <Link href={href} className="inline-flex min-h-11 shrink-0 items-center text-sm font-medium text-enamel underline underline-offset-4">
          {linkLabel ?? "See all"}
        </Link>
      ) : null}
    </Reveal>
  );
}

export default async function HomePage() {
  const [featured, newest, bestSellers, categories, promo, content, collections] = await Promise.all([
    listProducts(baseParams({ pageSize: 4 }), { featuredOnly: true }),
    listProducts(baseParams({ pageSize: 4, sort: "newest", inStockOnly: true })),
    getBestSellers(4),
    getCategories(),
    getDeliveryPromo(),
    getHomepageContent(),
    getHomepageCollections(),
  ]);

  const hero = featured.items[0] ?? newest.items[0] ?? null;
  const heroPhoto = content.heroImageUrl;
  const empty = !hero && !heroPhoto;

  return (
    <PageTransition>
      <JsonLd data={siteJsonLd()} />
      {/* Hero: one large photograph, text left-aligned beside it. */}
      <div className="bg-gradient-to-b from-surface to-paper">
      <section className={`${section} grid items-center gap-8 pb-12 pt-10 sm:pt-14 lg:grid-cols-[1.05fr_1fr] lg:gap-14`}>
        <div>
          <p className="hero-in mb-5 inline-flex rounded-full bg-paper px-4 py-1.5 text-xs font-semibold uppercase tracking-[0.14em] text-enamel shadow-sm ring-1 ring-line" style={{ "--i": 0 } as React.CSSProperties}>
            Cookware · Bakeware · Kitchen tools
          </p>
          <h1 className="hero-in max-w-[14ch] text-display" style={{ "--i": 0 } as React.CSSProperties}>{content.headline ?? "Good tools make cooking easier."}</h1>
          <p className="hero-in mt-6 max-w-[46ch] text-lg text-ink-muted" style={{ "--i": 1 } as React.CSSProperties}>
            {content.subheadline ?? "Cookware, bakeware and kitchen tools chosen to last, delivered to your door."}
          </p>
          {promo ? (
            <p className="hero-in mt-4 text-sm" style={{ "--i": 2 } as React.CSSProperties}>
              Free {promo.zoneName.toLowerCase()} on orders over {formatMoney(promo.thresholdMinor)}.
            </p>
          ) : null}
          <div className="hero-in mt-8 flex flex-wrap gap-3" style={{ "--i": 3 } as React.CSSProperties}>
            <Link href={content.primary?.href ?? "/shop"} className={buttonClass("primary", "px-6")}>
              {content.primary?.label ?? "Shop all products"}
            </Link>
            {content.secondary ? (
              <Link href={content.secondary.href} className={buttonClass("secondary", "px-6")}>
                {content.secondary.label}
              </Link>
            ) : categories[0] ? (
              <Link href={`/categories/${categories[0].slug}`} className={buttonClass("secondary", "px-6")}>
                Browse {categories[0].name.toLowerCase()}
              </Link>
            ) : null}
          </div>
        </div>

        {heroPhoto ? (
          <ProductImage
            src={heroPhoto}
            alt={content.heroImageAlt ?? ""}
            sizes="(min-width: 1024px) 45vw, 100vw"
            priority
            cover
            ratio="aspect-[4/5]"
            imageClassName="hero-settle"
          />
        ) : hero ? (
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
      <ul className={`${section} grid gap-3 pb-12 sm:grid-cols-3`} aria-label="Why shop here">
        {[
          { title: "Delivered to your door", text: "Choose your delivery option at checkout.", icon: "M3 7h11v9H3zM14 10h4l3 3v3h-7zM7 19a1.5 1.5 0 100-3 1.5 1.5 0 000 3zm10 0a1.5 1.5 0 100-3 1.5 1.5 0 000 3z" },
          { title: "Secure payment", text: "Paid on Paystack, never on our page.", icon: "M12 3l8 3v6c0 4.5-3.2 7.8-8 9-4.8-1.2-8-4.5-8-9V6zM9 12l2 2 4-4" },
          { title: "Follow your order", text: "A private link shows where it is.", icon: "M12 21s-7-6.2-7-11a7 7 0 1114 0c0 4.8-7 11-7 11zm0-8.5a2.5 2.5 0 100-5 2.5 2.5 0 000 5z" },
        ].map((item) => (
          <li key={item.title} className="flex items-start gap-4 rounded-2xl bg-paper p-4 shadow-sm ring-1 ring-line">
            <span aria-hidden="true" className="grid size-11 shrink-0 place-items-center rounded-full bg-enamel/10 text-enamel">
              <svg viewBox="0 0 24 24" width="22" height="22" fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round"><path d={item.icon} /></svg>
            </span>
            <span>
              <span className="block font-semibold">{item.title}</span>
              <span className="block text-sm text-ink-muted">{item.text}</span>
            </span>
          </li>
        ))}
      </ul>
      </div>

      {empty ? (
        <section className={`${section} pb-8`}>
          <p className="max-w-[52ch] text-ink-muted">The range is being photographed and will be here shortly. Check back soon.</p>
        </section>
      ) : null}

      {featured.items.length > 0 ? (
        <section className={`${section} pb-20`} aria-labelledby="featured-heading">
          <Reveal>
            <div className="mb-8 flex items-end justify-between gap-4 border-b border-line pb-4">
              <div>
                <span aria-hidden="true" className="mb-3 block h-0.5 w-10 bg-brass" />
                <h2 id="featured-heading" className="text-title">Featured</h2>
              </div>
              <Link href="/shop" className="inline-flex min-h-11 items-center text-sm font-medium text-enamel underline underline-offset-4">
                See all
              </Link>
            </div>
          </Reveal>
          <ProductGrid products={featured.items} />
        </section>
      ) : null}

      {collections.length > 0 ? (
        <section className={`${section} pb-20`} aria-labelledby="collections-heading">
          <Reveal>
            <div className="mb-8 border-b border-line pb-4">
              <span aria-hidden="true" className="mb-3 block h-0.5 w-10 bg-brass" />
              <h2 id="collections-heading" className="text-title">Shop by collection</h2>
            </div>
          </Reveal>
          <ul className="grid gap-x-4 gap-y-8 sm:grid-cols-2 lg:grid-cols-3">
            {collections.map((c, i) => (
              <li key={c.id}>
                <Reveal index={i}>
                  <Link href={c.href} className="group block">
                    {c.imageUrl ? (
                      <ProductImage
                        src={c.imageUrl}
                        alt={c.imageAlt ?? ""}
                        sizes="(min-width: 1024px) 30vw, (min-width: 640px) 45vw, 100vw"
                        cover
                        ratio="aspect-[3/2]"
                      />
                    ) : (
                      <div aria-hidden="true" className="aspect-[3/2] w-full bg-surface" />
                    )}
                    <span className="mt-3 block font-display text-heading group-hover:underline group-hover:decoration-1 group-hover:underline-offset-4">
                      {c.title}
                    </span>
                    {c.description ? <span className="mt-0.5 block text-sm text-ink-muted">{c.description}</span> : null}
                  </Link>
                </Reveal>
              </li>
            ))}
          </ul>
        </section>
      ) : categories.length > 0 ? (
        <section className={`${section} pb-20`} aria-labelledby="categories-heading">
          <Reveal>
            <div className="mb-8 border-b border-line pb-4">
              <span aria-hidden="true" className="mb-3 block h-0.5 w-10 bg-brass" />
              <h2 id="categories-heading" className="text-title">Shop by category</h2>
            </div>
          </Reveal>
          <ul className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
            {categories.map((c, i) => (
              <li key={c.id}>
                <Reveal index={i}>
                  <Link
                    href={`/categories/${c.slug}`}
                    className="group flex h-full min-h-32 flex-col justify-between gap-4 rounded-3xl border border-line bg-paper p-6 shadow-sm transition-[transform,box-shadow] duration-[var(--dur-base)] ease-[var(--ease-out)] hover:-translate-y-1 hover:shadow-lg"
                  >
                    <span>
                      <span className="font-display text-heading">{c.name}</span>
                      {c.description ? <span className="mt-1 block text-sm text-ink-muted">{c.description}</span> : null}
                    </span>
                    <span className="flex items-center justify-between text-sm font-medium">
                      <span className="rounded-full bg-surface px-3 py-1 text-ink-muted tabular-nums">
                        {c.productCount} {c.productCount === 1 ? "product" : "products"}
                      </span>
                      <span aria-hidden="true" className="text-lg text-enamel transition-transform duration-[var(--dur-base)] group-hover:translate-x-1">→</span>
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

      <section className={`${section} pb-4`}>
        <Reveal className="rounded-3xl bg-surface px-6 py-12 sm:px-12">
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
