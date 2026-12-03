"use server";

import type { PricedProduct } from "@/lib/cart/reconcile";
import { getProductsByIds } from "@/lib/catalogue/queries";

const ID = /^[\w-]{1,64}$/;

/**
 * Current price and availability for the products in a cart. Read-only and public: it returns
 * only what the product pages already show. The browser uses it to refresh its display; the
 * order itself is priced again inside create_order.
 */
export async function priceCart(ids: string[]): Promise<PricedProduct[]> {
  if (!Array.isArray(ids)) return [];
  const clean = [...new Set(ids.filter((id): id is string => typeof id === "string" && ID.test(id)))].slice(0, 50);
  if (clean.length === 0) return [];
  const products = await getProductsByIds(clean);
  return products.map((p) => ({
    id: p.id,
    slug: p.slug,
    name: p.name,
    priceMinor: p.priceMinor,
    compareAtMinor: p.compareAtMinor,
    stockQuantity: p.stockQuantity,
    trackInventory: p.trackInventory,
    isAvailable: p.isAvailable,
    image: p.coverUrl,
  }));
}
