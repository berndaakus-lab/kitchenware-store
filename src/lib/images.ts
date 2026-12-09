import { publicEnv } from "@/lib/env";

export const PRODUCT_IMAGE_BUCKET = "product-images";
export const MAX_IMAGES_PER_PRODUCT = 8;
export const MAX_UPLOAD_BYTES = 5 * 1024 * 1024; // matches the bucket limit
export const ACCEPTED_IMAGE_TYPES = ["image/jpeg", "image/png", "image/webp", "image/avif"] as const;

const UUID = "[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}";

/** Storage path for a new product image: products/<productId>/<random>.<ext> */
export function newProductImagePath(productId: string, ext: "webp" | "jpg" = "webp"): string {
  return `products/${productId}/${crypto.randomUUID()}.${ext}`;
}

/** True only for a path this app generates for the given product. Guards the "register image" action. */
export function isProductImagePath(path: string, productId: string): boolean {
  return new RegExp(`^products/${productId}/${UUID}\\.(webp|jpg|png|avif)$`).test(path);
}

/** Public CDN URL for an object in the product-images bucket. */
export function publicImageUrl(path: string): string {
  const base = publicEnv().NEXT_PUBLIC_SUPABASE_URL.replace(/\/$/, "");
  return `${base}/storage/v1/object/public/${PRODUCT_IMAGE_BUCKET}/${path}`;
}

/** Storage path for a photo on the homepage: site/<random>.<ext> (same bucket as product photos). */
export function newSiteImagePath(ext: "webp" | "jpg" = "webp"): string {
  return `site/${crypto.randomUUID()}.${ext}`;
}

/** True only for a path this app generates for a homepage photo. Guards the save actions. */
export function isSiteImagePath(path: string): boolean {
  return new RegExp(`^site/${UUID}\.(webp|jpg)$`).test(path);
}
