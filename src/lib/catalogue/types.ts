import type { DeliveryKind } from "@/lib/delivery/kinds";
export const LOW_STOCK_AT = 5;

export type ProductSummary = {
  id: string;
  slug: string;
  name: string;
  priceMinor: number;
  compareAtMinor: number | null;
  stockQuantity: number;
  trackInventory: boolean;
  isAvailable: boolean;
  isFeatured: boolean;
  categoryName: string | null;
  categorySlug: string | null;
  coverUrl: string | null;
  coverAlt: string | null;
  publishedAt: string | null;
};

export type ProductDetail = ProductSummary & {
  description: string | null;
  specs: Record<string, string>;
  sku: string | null;
  images: { url: string; alt: string }[];
};

export type CategorySummary = {
  id: string;
  slug: string;
  name: string;
  description: string | null;
  productCount: number;
};

export const SORTS = ["featured", "newest", "price_asc", "price_desc", "name", "relevance"] as const;
export type Sort = (typeof SORTS)[number];

export type ListParams = {
  q: string;
  category: string | null;
  inStockOnly: boolean;
  minMinor: number | null;
  maxMinor: number | null;
  sort: Sort;
  page: number;
  pageSize: number;
};

export type ProductPage = { items: ProductSummary[]; total: number };

export type DeliveryZone = { id: string; name: string; feeMinor: number; freeOverMinor: number | null; kind: DeliveryKind };

export type DeliveryPromo = { thresholdMinor: number; zoneName: string } | null;

export type Availability = {
  state: "in_stock" | "low" | "out" | "paused";
  label: string;
  purchasable: boolean;
  /** Highest quantity a customer can add, or null when stock isn't tracked. */
  maxQuantity: number | null;
};

/** Plain-language availability. Text always accompanies colour, so it never relies on colour alone. */
export function availabilityOf(p: Pick<ProductSummary, "isAvailable" | "trackInventory" | "stockQuantity">): Availability {
  if (!p.isAvailable) return { state: "paused", label: "Currently unavailable", purchasable: false, maxQuantity: 0 };
  if (!p.trackInventory) return { state: "in_stock", label: "In stock", purchasable: true, maxQuantity: null };
  if (p.stockQuantity <= 0) return { state: "out", label: "Out of stock", purchasable: false, maxQuantity: 0 };
  if (p.stockQuantity <= LOW_STOCK_AT) {
    return { state: "low", label: `Only ${p.stockQuantity} left`, purchasable: true, maxQuantity: p.stockQuantity };
  }
  return { state: "in_stock", label: "In stock", purchasable: true, maxQuantity: p.stockQuantity };
}

export function isReduced(p: Pick<ProductSummary, "priceMinor" | "compareAtMinor">): boolean {
  return p.compareAtMinor !== null && p.compareAtMinor > p.priceMinor;
}

export interface CatalogueSource {
  list(params: ListParams, opts?: { featuredOnly?: boolean; excludeId?: string }): Promise<ProductPage>;
  bySlug(slug: string): Promise<ProductDetail | null>;
  /** Current data for specific products (cart re-pricing). Ignores ids that are unknown or hidden. */
  byIds(ids: string[]): Promise<ProductSummary[]>;
  bestSellers(limit: number): Promise<ProductSummary[]>;
  categories(): Promise<CategorySummary[]>;
  deliveryPromo(): Promise<DeliveryPromo>;
  deliveryZones(): Promise<DeliveryZone[]>;
  slugs(): Promise<{ products: string[]; categories: string[] }>;
}
