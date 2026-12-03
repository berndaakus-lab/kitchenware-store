import { siteConfig } from "@/config/site";

function minorUnitDigits(currency: string, locale: string): number {
  return (
    new Intl.NumberFormat(locale, { style: "currency", currency }).resolvedOptions()
      .maximumFractionDigits ?? 2
  );
}

/** Format an integer amount of minor units (kobo, pesewas, cents) for display. */
export function formatMoney(
  minor: number,
  currency: string = siteConfig.currency,
  locale: string = siteConfig.locale,
): string {
  if (!Number.isInteger(minor)) {
    throw new Error(`formatMoney expects integer minor units, received ${minor}`);
  }
  const digits = minorUnitDigits(currency, locale);
  return new Intl.NumberFormat(locale, { style: "currency", currency }).format(
    minor / 10 ** digits,
  );
}

/** Minor units to a plain editable string for form fields, e.g. 2450050 -> "24500.50". */
export function toMajorString(
  minor: number,
  currency: string = siteConfig.currency,
  locale: string = siteConfig.locale,
): string {
  const digits = minorUnitDigits(currency, locale);
  return (minor / 10 ** digits).toFixed(digits);
}

/** Convert a major-unit amount typed by an admin (e.g. 24500.50) to integer minor units. */
export function toMinor(
  major: number,
  currency: string = siteConfig.currency,
  locale: string = siteConfig.locale,
): number {
  if (!Number.isFinite(major) || major < 0) {
    throw new Error(`toMinor expects a non-negative number, received ${major}`);
  }
  return Math.round(major * 10 ** minorUnitDigits(currency, locale));
}
