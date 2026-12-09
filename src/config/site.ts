// The shop name is the one on the logo. It is used in page titles, the header and footer, legal pages,
// the checkout consent line and SMS text, so it is set once here.
// Currency, locale and contact details are configuration, not code: set them per environment.
// Anything left empty is simply not shown on the site, so no placeholder numbers ever go live.
const optional = (v: string | undefined) => (v && v.trim() ? v.trim() : null);

const name = "Efuabless Pot & Pan";

export const siteConfig = {
  name,
  description: "Cookware, bakeware and kitchen tools, delivered to your door.",
  /** Where the shop sells, used in titles and search descriptions. */
  region: process.env.NEXT_PUBLIC_REGION?.trim() || "Ghana",
  /** Words people type into Google. Search engines mostly ignore the keywords tag, so the real work is in titles and text. */
  keywords: [
    "cookware",
    "bakeware",
    "kitchen tools",
    "pots and pans",
    "non-stick pans",
    "kitchenware",
    "knives and boards",
    "tableware",
    "buy cookware online",
  ],
  /** The logo shown in the header and footer. */
  logo: { src: "/brand/efuabless-logo.webp", width: 1470, height: 665, alt: name },
  currency: process.env.NEXT_PUBLIC_CURRENCY ?? "GHS",
  locale: process.env.NEXT_PUBLIC_LOCALE ?? "en-GH",
  /** Country code (digits, no +) added to local phone numbers typed at checkout. */
  phoneCallingCode: (process.env.NEXT_PUBLIC_PHONE_CALLING_CODE ?? "233").replace(/\D/g, ""),
  url: process.env.NEXT_PUBLIC_SITE_URL ?? "http://localhost:3000",
  contact: {
    phone: optional(process.env.NEXT_PUBLIC_CONTACT_PHONE),
    /** Digits only with country code, e.g. 2348012345678. Used for wa.me links. */
    whatsapp: optional(process.env.NEXT_PUBLIC_CONTACT_WHATSAPP)?.replace(/\D/g, "") ?? null,
    email: optional(process.env.NEXT_PUBLIC_CONTACT_EMAIL),
    address: optional(process.env.NEXT_PUBLIC_CONTACT_ADDRESS),
    hours: optional(process.env.NEXT_PUBLIC_CONTACT_HOURS),
  },
  social: {
    instagram: optional(process.env.NEXT_PUBLIC_SOCIAL_INSTAGRAM),
    facebook: optional(process.env.NEXT_PUBLIC_SOCIAL_FACEBOOK),
    tiktok: optional(process.env.NEXT_PUBLIC_SOCIAL_TIKTOK),
  },
} as const;
