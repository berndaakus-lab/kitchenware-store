import { siteConfig } from "@/config/site";

/**
 * The legal pages are drafts until the owner has read them. They show in development, and go live only
 * with NEXT_PUBLIC_LEGAL_PAGES=1 and a way to contact the store. The returns page also needs the number
 * of days customers have, because that is the owner's promise to make.
 */
export const legalPublished =
  process.env.NEXT_PUBLIC_LEGAL_PAGES === "1" &&
  Boolean(siteConfig.contact.email || siteConfig.contact.phone || siteConfig.contact.whatsapp);

const days = Number(process.env.NEXT_PUBLIC_RETURN_DAYS);
export const returnDays = Number.isInteger(days) && days > 0 ? days : null;

const preview = process.env.NODE_ENV !== "production";

export const legalLinks = [
  { href: "/privacy", label: "Privacy", show: legalPublished || preview },
  { href: "/terms", label: "Terms", show: legalPublished || preview },
  { href: "/returns", label: "Returns", show: (legalPublished && returnDays !== null) || preview },
].filter((link) => link.show);

export const hasLegalPage = (href: string) => legalLinks.some((link) => link.href === href);
