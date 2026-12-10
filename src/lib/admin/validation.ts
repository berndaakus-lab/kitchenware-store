import { z } from "zod";
import { toMinor } from "@/lib/money";
import { isSiteImagePath } from "@/lib/images";
import { SLUG_PATTERN, slugify } from "@/lib/slug";

export type Result<T> = { ok: true; data: T } | { ok: false; errors: Record<string, string> };

/** Accepts "24500", "24,500.50", " 1 250.5 ". Returns integer minor units, or null if not a valid amount. */
export function parseMoneyInput(raw: string): number | null {
  const cleaned = raw.replace(/[,\s]/g, "");
  if (!/^\d+(\.\d{1,2})?$/.test(cleaned)) return null;
  return toMinor(Number(cleaned));
}

/** "Label: value" lines to an object. Blank lines are skipped. Throws a readable error on a bad line. */
export function parseSpecs(text: string): Record<string, string> {
  const specs: Record<string, string> = {};
  const lines = text.split(/\r?\n/).map((l) => l.trim()).filter(Boolean);
  for (const [i, line] of lines.entries()) {
    const idx = line.indexOf(":");
    const label = idx > 0 ? line.slice(0, idx).trim() : "";
    const value = idx > 0 ? line.slice(idx + 1).trim() : "";
    if (!label || !value) throw new Error(`Line ${i + 1} should look like "Material: Stainless steel".`);
    if (label.length > 60 || value.length > 200) throw new Error(`Line ${i + 1} is too long.`);
    if (label in specs) throw new Error(`"${label}" appears more than once.`);
    specs[label] = value;
  }
  return specs;
}

export function specsToText(specs: unknown): string {
  if (!specs || typeof specs !== "object") return "";
  return Object.entries(specs as Record<string, unknown>)
    .map(([k, v]) => `${k}: ${String(v)}`)
    .join("\n");
}

// An unchecked HTML checkbox is simply absent from FormData, so the key must be optional.
const checkbox = z
  .union([z.literal("on"), z.literal("true"), z.literal("false"), z.literal("")])
  .optional()
  .transform((v) => v === "on" || v === "true");

const optionalText = (max: number) =>
  z
    .string()
    .trim()
    .max(max, `Keep this under ${max} characters.`)
    .transform((v) => (v === "" ? null : v))
    .optional()
    .transform((v) => v ?? null);

const slugField = z
  .string()
  .trim()
  .max(80, "Keep the web address under 80 characters.")
  .optional()
  .transform((v) => v ?? "");

function flatten(error: z.ZodError): Record<string, string> {
  const out: Record<string, string> = {};
  for (const issue of error.issues) {
    const key = String(issue.path[0] ?? "form");
    if (!(key in out)) out[key] = issue.message;
  }
  return out;
}

// ---------------------------------------------------------------------------
// Products
// ---------------------------------------------------------------------------

const productSchema = z.object({
  name: z.string().trim().min(2, "Enter a product name.").max(120, "Keep the name under 120 characters."),
  slug: slugField,
  categoryId: z.string().trim().optional().transform((v) => v ?? ""),
  description: optionalText(5000),
  specsText: z.string().max(3000, "Keep specifications under 3000 characters.").optional().transform((v) => v ?? ""),
  sku: optionalText(40),
  price: z.string().trim().min(1, "Enter a price."),
  compareAtPrice: z.string().trim().optional().transform((v) => v ?? ""),
  trackInventory: checkbox,
  status: z.enum(["draft", "active", "archived"], { error: "Choose a status." }),
  isAvailable: checkbox,
  isFeatured: checkbox,
});

export type ProductInput = {
  name: string;
  slug: string;
  category_id: string | null;
  description: string | null;
  specs: Record<string, string>;
  sku: string | null;
  price_minor: number;
  compare_at_price_minor: number | null;
  track_inventory: boolean;
  status: "draft" | "active" | "archived";
  is_available: boolean;
  is_featured: boolean;
};

export function parseProductForm(values: Record<string, string>): Result<ProductInput> {
  // Collect every problem at once so the admin can fix the whole form in one pass.
  const parsed = productSchema.safeParse(values);
  const errors: Record<string, string> = parsed.success ? {} : flatten(parsed.error);

  const price = parseMoneyInput((values.price ?? "").trim());
  if (price === null || price <= 0) errors.price ??= "Enter a price greater than zero, like 24500 or 24500.50.";

  const rawCompareAt = (values.compareAtPrice ?? "").trim();
  let compareAt: number | null = null;
  if (rawCompareAt !== "") {
    compareAt = parseMoneyInput(rawCompareAt);
    if (compareAt === null) errors.compareAtPrice = "Enter an amount like 29000 or leave this empty.";
    else if (price !== null && compareAt <= price) errors.compareAtPrice = "The old price must be higher than the selling price.";
  }

  const rawSlug = (values.slug ?? "").trim();
  const slug = rawSlug === "" ? slugify(values.name ?? "") : rawSlug;
  if (!SLUG_PATTERN.test(slug)) errors.slug ??= "Use lowercase letters, numbers and single hyphens only.";

  const rawCategory = (values.categoryId ?? "").trim();
  let categoryId: string | null = null;
  if (rawCategory !== "") {
    if (z.uuid().safeParse(rawCategory).success) categoryId = rawCategory;
    else errors.categoryId = "Choose a category from the list.";
  }

  let specs: Record<string, string> = {};
  try {
    specs = parseSpecs(values.specsText ?? "");
  } catch (e) {
    errors.specsText ??= e instanceof Error ? e.message : "Check the specifications.";
  }

  if (!parsed.success || Object.keys(errors).length > 0 || price === null) return { ok: false, errors };
  const v = parsed.data;

  return {
    ok: true,
    data: {
      name: v.name,
      slug,
      category_id: categoryId,
      description: v.description,
      specs,
      sku: v.sku,
      price_minor: price,
      compare_at_price_minor: compareAt,
      track_inventory: v.trackInventory,
      status: v.status,
      is_available: v.isAvailable,
      is_featured: v.isFeatured,
    },
  };
}

// ---------------------------------------------------------------------------
// Categories
// ---------------------------------------------------------------------------

const categorySchema = z.object({
  name: z.string().trim().min(2, "Enter a category name.").max(80, "Keep the name under 80 characters."),
  slug: slugField,
  description: optionalText(500),
  position: z
    .string()
    .trim()
    .optional()
    .transform((v) => (v === undefined || v === "" ? "0" : v))
    .pipe(
      z
        .string()
        .regex(/^\d+$/, "Enter a whole number.")
        .transform(Number)
        .pipe(z.number().max(9999, "Use a number under 10000.")),
    ),
  isActive: checkbox,
});

export type CategoryInput = {
  name: string;
  slug: string;
  description: string | null;
  position: number;
  is_active: boolean;
};

export function parseCategoryForm(values: Record<string, string>): Result<CategoryInput> {
  const parsed = categorySchema.safeParse(values);
  if (!parsed.success) return { ok: false, errors: flatten(parsed.error) };
  const v = parsed.data;
  const slug = v.slug === "" ? slugify(v.name) : v.slug;
  if (!SLUG_PATTERN.test(slug)) return { ok: false, errors: { slug: "Use lowercase letters, numbers and single hyphens only." } };
  return {
    ok: true,
    data: { name: v.name, slug, description: v.description, position: v.position, is_active: v.isActive },
  };
}

// ---------------------------------------------------------------------------
// Stock adjustments
// ---------------------------------------------------------------------------

export const STOCK_REASONS = ["restock", "adjustment", "return", "correction"] as const;

const stockSchema = z.object({
  productId: z.uuid("Choose a product."),
  direction: z.enum(["add", "remove"], { error: "Choose add or remove." }),
  quantity: z
    .string()
    .trim()
    .regex(/^\d+$/, "Enter a whole number.")
    .transform(Number)
    .pipe(z.number().int().min(1, "Enter at least 1.").max(100000, "That is too many to adjust at once.")),
  reason: z.enum(STOCK_REASONS, { error: "Choose a reason." }),
  note: optionalText(200),
});

export type StockInput = { productId: string; delta: number; reason: (typeof STOCK_REASONS)[number]; note: string | null };

export function parseStockForm(values: Record<string, string>): Result<StockInput> {
  const parsed = stockSchema.safeParse(values);
  if (!parsed.success) return { ok: false, errors: flatten(parsed.error) };
  const v = parsed.data;
  return {
    ok: true,
    data: { productId: v.productId, delta: v.direction === "add" ? v.quantity : -v.quantity, reason: v.reason, note: v.note },
  };
}

export const uuidSchema = z.uuid();

// ---------------------------------------------------------------------------
// Delivery options
// ---------------------------------------------------------------------------

const positionField = z
  .string()
  .trim()
  .optional()
  .transform((v) => (v === undefined || v === "" ? "0" : v))
  .pipe(
    z
      .string()
      .regex(/^\d+$/, "Enter a whole number.")
      .transform(Number)
      .pipe(z.number().max(9999, "Use a number under 10000.")),
  );

const deliverySchema = z.object({
  name: z.string().trim().min(2, "Enter a name customers will recognise.").max(60, "Keep the name under 60 characters."),
  position: positionField,
  isActive: checkbox,
  kind: z.enum(["rider", "station", "pickup"], { message: "Choose how this option is sent." }).default("rider"),
});

export type DeliveryZoneInput = {
  name: string;
  kind: "rider" | "station" | "pickup";
  fee_minor: number;
  free_over_minor: number | null;
  position: number;
  is_active: boolean;
};

export function parseDeliveryZoneForm(values: Record<string, string>): Result<DeliveryZoneInput> {
  const parsed = deliverySchema.safeParse(values);
  const errors: Record<string, string> = parsed.success ? {} : flatten(parsed.error);

  // An empty fee means nothing is charged on the site.
  const rawFee = (values.fee ?? "").trim();
  const fee = rawFee === "" ? 0 : parseMoneyInput(rawFee);
  if (fee === null) errors.fee = "Enter an amount like 15 or 15.50, or 0 to charge nothing on the site.";
  else if (fee > 100_000_00) errors.fee = "That fee looks too high. Check the amount.";

  const rawFreeOver = (values.freeOver ?? "").trim();
  let freeOver: number | null = null;
  if (rawFreeOver !== "") {
    freeOver = parseMoneyInput(rawFreeOver);
    if (freeOver === null || freeOver <= 0) errors.freeOver = "Enter an amount greater than zero, or leave this empty.";
    else if (fee === 0) errors.freeOver = "Free delivery over an amount only makes sense when there is a fee. Leave this empty.";
  }

  if (!parsed.success || Object.keys(errors).length > 0 || fee === null) return { ok: false, errors };
  const v = parsed.data;
  return { ok: true, data: { name: v.name, kind: v.kind, fee_minor: fee, free_over_minor: freeOver, position: v.position, is_active: v.isActive } };
}

// ---------------------------------------------------------------------------
// Homepage
// ---------------------------------------------------------------------------

/** A link inside this shop: one leading slash, no web address. Matches the database check. */
export const SHOP_LINK = /^\/([A-Za-z0-9_?=&.%-][A-Za-z0-9/_?=&.%-]*)?$/;

const optionalLine = (max: number) =>
  z
    .string()
    .trim()
    .max(max, `Keep this under ${max} characters.`)
    .optional()
    .transform((v) => (v === undefined || v === "" ? null : v));

const homepageSchema = z.object({
  headline: optionalLine(80),
  subheadline: optionalLine(240),
  heroImageAlt: optionalLine(200),
  primaryLabel: optionalLine(30),
  secondaryLabel: optionalLine(30),
});

export type HomepageInput = {
  headline: string | null;
  subheadline: string | null;
  hero_image_path: string | null;
  hero_image_alt: string | null;
  primary_label: string | null;
  primary_href: string | null;
  secondary_label: string | null;
  secondary_href: string | null;
};

/** The photo path is either empty or one this app generated; links stay inside the shop. */
function checkPhoto(values: Record<string, string>, altKey: string, errors: Record<string, string>) {
  const path = (values.imagePath ?? "").trim();
  if (path === "") return null;
  if (!isSiteImagePath(path)) {
    errors.imagePath = "That photo wasn't recognised. Upload it again.";
    return null;
  }
  if ((values[altKey] ?? "").trim() === "") errors[altKey] = "Describe the photo for people who can't see it.";
  return path;
}

function checkButton(values: Record<string, string>, label: string | null, hrefKey: string, errors: Record<string, string>) {
  if (label === null) return null;
  const href = (values[hrefKey] ?? "").trim();
  if (!SHOP_LINK.test(href)) {
    errors[hrefKey] = "Choose where this button goes.";
    return null;
  }
  return href;
}

export function parseHomepageForm(values: Record<string, string>): Result<HomepageInput> {
  const parsed = homepageSchema.safeParse(values);
  const errors: Record<string, string> = parsed.success ? {} : flatten(parsed.error);
  const path = checkPhoto(values, "heroImageAlt", errors);
  if (!parsed.success) return { ok: false, errors };
  const v = parsed.data;
  const primaryHref = checkButton(values, v.primaryLabel, "primaryHref", errors);
  const secondaryHref = checkButton(values, v.secondaryLabel, "secondaryHref", errors);
  if (Object.keys(errors).length > 0) return { ok: false, errors };
  return {
    ok: true,
    data: {
      headline: v.headline,
      subheadline: v.subheadline,
      hero_image_path: path,
      hero_image_alt: path ? v.heroImageAlt : null,
      primary_label: v.primaryLabel,
      primary_href: primaryHref,
      secondary_label: v.secondaryLabel,
      secondary_href: secondaryHref,
    },
  };
}

const collectionSchema = z.object({
  title: z.string().trim().min(2, "Enter a title.").max(60, "Keep the title under 60 characters."),
  description: optionalLine(160),
  imageAlt: optionalLine(200),
  position: positionField,
  isActive: checkbox,
});

export type CollectionInput = {
  title: string;
  description: string | null;
  image_path: string | null;
  image_alt: string | null;
  href: string;
  position: number;
  is_active: boolean;
};

export function parseCollectionForm(values: Record<string, string>): Result<CollectionInput> {
  const parsed = collectionSchema.safeParse(values);
  const errors: Record<string, string> = parsed.success ? {} : flatten(parsed.error);
  const path = checkPhoto(values, "imageAlt", errors);
  const href = (values.href ?? "").trim();
  if (!SHOP_LINK.test(href)) errors.href = "Choose where this collection leads.";
  if (!parsed.success || Object.keys(errors).length > 0) return { ok: false, errors };
  const v = parsed.data;
  return {
    ok: true,
    data: {
      title: v.title,
      description: v.description,
      image_path: path,
      image_alt: path ? v.imageAlt : null,
      href,
      position: v.position,
      is_active: v.isActive,
    },
  };
}

export const MAX_COLLECTIONS = 6;
