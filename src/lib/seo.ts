import type { Metadata } from "next";
import { siteConfig } from "@/config/site";

/** Shown when a page is shared (WhatsApp, Facebook, X) and as the fallback picture in search results. */
export const DEFAULT_SHARE_IMAGE = { url: "/brand/og-image.png", width: 1200, height: 630, alt: siteConfig.name };

/** "en-GH" in the page language becomes "en_GH" for Open Graph. */
const ogLocale = siteConfig.locale.replace("-", "_");

type PageSeo = {
  /** Page title without the shop name (the layout adds it). Use `absolute` to set the whole title. */
  title: string;
  absoluteTitle?: boolean;
  description: string;
  /** Path on this site, such as /shop. Becomes the canonical address, so filtered copies count as one page. */
  path: string;
  keywords?: readonly string[];
  image?: { url: string; width?: number; height?: number; alt: string };
};

/**
 * Metadata for a page that should be found in search: title, description, canonical address, keywords,
 * and the cards shown when the link is shared. Pages that must not be found set robots themselves.
 */
export function pageMetadata({ title, absoluteTitle = false, description, path, keywords, image }: PageSeo): Metadata {
  const fullTitle = absoluteTitle ? title : `${title} | ${siteConfig.name}`;
  const picture = image ?? DEFAULT_SHARE_IMAGE;
  return {
    title: absoluteTitle ? { absolute: title } : title,
    description,
    ...(keywords?.length ? { keywords: [...keywords] } : {}),
    alternates: { canonical: path },
    openGraph: {
      type: "website",
      siteName: siteConfig.name,
      locale: ogLocale,
      title: fullTitle,
      description,
      url: path,
      images: [picture],
    },
    twitter: { card: "summary_large_image", title: fullTitle, description, images: [picture.url] },
  };
}

/** Shortens text for a search snippet without cutting a word in half. */
export function snippet(text: string | null | undefined, max = 158): string {
  const plain = (text ?? "").replace(/\s+/g, " ").trim();
  if (plain.length <= max) return plain;
  const cut = plain.slice(0, max - 1);
  return `${cut.slice(0, cut.lastIndexOf(" ") > 80 ? cut.lastIndexOf(" ") : cut.length).replace(/[,;:.\- ]+$/, "")}…`;
}

/** The home address of a path on this site. */
export const absoluteUrl = (path: string) => `${siteConfig.url.replace(/\/$/, "")}${path}`;

/** Breadcrumb trail for search results, from labels and paths. */
export function breadcrumbJsonLd(trail: { name: string; path: string }[]) {
  return {
    "@context": "https://schema.org",
    "@type": "BreadcrumbList",
    itemListElement: trail.map((item, i) => ({
      "@type": "ListItem",
      position: i + 1,
      name: item.name,
      item: absoluteUrl(item.path),
    })),
  };
}
