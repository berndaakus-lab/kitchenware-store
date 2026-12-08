import type { MetadataRoute } from "next";
import { siteConfig } from "@/config/site";
import { getSlugs } from "@/lib/catalogue/queries";
import { legalLinks, legalPublished } from "@/lib/legal";

export default async function sitemap(): Promise<MetadataRoute.Sitemap> {
  const { products, categories } = await getSlugs();
  const url = (path: string) => `${siteConfig.url}${path}`;
  return [
    { url: url("/"), changeFrequency: "weekly", priority: 1 },
    { url: url("/shop"), changeFrequency: "daily", priority: 0.9 },
    ...categories.map((slug) => ({ url: url(`/categories/${slug}`), changeFrequency: "weekly" as const, priority: 0.8 })),
    ...products.map((slug) => ({ url: url(`/products/${slug}`), changeFrequency: "weekly" as const, priority: 0.7 })),
    ...(legalPublished ? legalLinks.map((l) => ({ url: url(l.href), changeFrequency: "yearly" as const, priority: 0.2 })) : []),
  ];
}
