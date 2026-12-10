import type { DeliveryKind } from "@/lib/delivery/kinds";
// Hand-written row types for the admin screens. Replace with `supabase gen types` output
// once a Supabase project is linked (Phase 2 follow-up).

export type ProductStatus = "draft" | "active" | "archived";

export type Category = {
  id: string;
  parent_id: string | null;
  slug: string;
  name: string;
  description: string | null;
  position: number;
  is_active: boolean;
};

export type ProductRow = {
  id: string;
  category_id: string | null;
  slug: string;
  name: string;
  description: string | null;
  specs: Record<string, string>;
  sku: string | null;
  price_minor: number;
  compare_at_price_minor: number | null;
  stock_quantity: number;
  track_inventory: boolean;
  status: ProductStatus;
  is_available: boolean;
  is_featured: boolean;
  published_at: string | null;
  updated_at: string;
};

export type ProductImageRow = {
  id: string;
  product_id: string;
  storage_path: string;
  alt: string | null;
  position: number;
};

export const LOW_STOCK_THRESHOLD = 5;

export const STATUS_LABEL: Record<ProductStatus, string> = {
  draft: "Draft",
  active: "Live",
  archived: "Archived",
};

/** Plain-language stock state for the admin. */
export function stockLabel(p: Pick<ProductRow, "track_inventory" | "stock_quantity">): {
  text: string;
  tone: "neutral" | "good" | "warn";
} {
  if (!p.track_inventory) return { text: "Not tracked", tone: "neutral" };
  if (p.stock_quantity === 0) return { text: "Out of stock", tone: "warn" };
  if (p.stock_quantity <= LOW_STOCK_THRESHOLD) return { text: `Low: ${p.stock_quantity} left`, tone: "warn" };
  return { text: `${p.stock_quantity} in stock`, tone: "good" };
}

export type DeliveryZoneRow = {
  id: string;
  name: string;
  fee_minor: number;
  free_over_minor: number | null;
  position: number;
  is_active: boolean;
  kind: DeliveryKind;
};

export type HomepageRow = {
  headline: string | null;
  subheadline: string | null;
  hero_image_path: string | null;
  hero_image_alt: string | null;
  primary_label: string | null;
  primary_href: string | null;
  secondary_label: string | null;
  secondary_href: string | null;
};

export type CollectionRow = {
  id: string;
  title: string;
  description: string | null;
  image_path: string | null;
  image_alt: string | null;
  href: string;
  position: number;
  is_active: boolean;
};
