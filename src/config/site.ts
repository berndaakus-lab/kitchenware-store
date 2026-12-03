// Brand name is a placeholder until the client confirms it.
// Currency and locale are configuration, not code: set them per environment.
export const siteConfig = {
  name: "Kitchenware Store",
  description: "Cookware, bakeware and kitchen tools, delivered to your door.",
  currency: process.env.NEXT_PUBLIC_CURRENCY ?? "NGN",
  locale: process.env.NEXT_PUBLIC_LOCALE ?? "en-NG",
  url: process.env.NEXT_PUBLIC_SITE_URL ?? "http://localhost:3000",
} as const;
