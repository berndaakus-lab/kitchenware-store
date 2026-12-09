import type { MetadataRoute } from "next";
import { siteConfig } from "@/config/site";

export default function robots(): MetadataRoute.Robots {
  return {
    rules: {
      userAgent: "*",
      allow: "/",
      // Private areas, plus search and filtered listings (they would only create duplicate pages).
      disallow: ["/admin", "/account", "/auth", "/orders", "/api/", "/login", "/signup", "/forgot-password", "/cart", "/checkout", "/*?q=", "/*?*q=", "/*?*sort=", "/*?*stock=", "/*?*min=", "/*?*max="],
    },
    sitemap: `${siteConfig.url}/sitemap.xml`,
  };
}
