import "server-only";
import { cacheLife, cacheTag } from "next/cache";
import { isDeliveryKind } from "@/lib/delivery/kinds";
import { hasPublicSupabaseEnv } from "@/lib/env";
import { publicImageUrl } from "@/lib/images";
import { createPublicClient } from "@/lib/supabase/public";
import { fixtureSource } from "./fixtures";
import type {
  CatalogueSource,
  CategorySummary,
  DeliveryPromo,
  DeliveryZone,
  ListParams,
  ProductDetail,
  ProductPage,
  ProductSummary,
} from "./types";

/**
 * Public catalogue reads. Every function is cached and tagged "catalogue"; admin actions call
 * updateTag("catalogue"), so edits appear on the storefront straight away.
 *
 * Source: Supabase when configured. With CATALOGUE_FIXTURES=1 (development only) a built-in
 * sample catalogue is used. With neither, the shop is simply empty rather than crashing.
 */

const EMPTY_PAGE: ProductPage = { items: [], total: 0 };
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

type ListRow = {
  id: string;
  slug: string;
  name: string;
  price_minor: number;
  compare_at_price_minor: number | null;
  stock_quantity: number;
  track_inventory: boolean;
  is_available: boolean;
  is_featured: boolean;
  category_name: string | null;
  category_slug: string | null;
  cover_path: string | null;
  cover_alt: string | null;
  published_at: string | null;
  total_count: number | string;
};

function toSummary(r: ListRow): ProductSummary {
  return {
    id: r.id,
    slug: r.slug,
    name: r.name,
    priceMinor: r.price_minor,
    compareAtMinor: r.compare_at_price_minor,
    stockQuantity: r.stock_quantity,
    trackInventory: r.track_inventory,
    isAvailable: r.is_available,
    isFeatured: r.is_featured,
    categoryName: r.category_name,
    categorySlug: r.category_slug,
    coverUrl: r.cover_path ? publicImageUrl(r.cover_path) : null,
    coverAlt: r.cover_alt,
    publishedAt: r.published_at,
  };
}

const PRODUCT_SUMMARY_SELECT = `id, slug, name, price_minor, compare_at_price_minor, stock_quantity, track_inventory,
  is_available, is_featured, published_at,
  category:categories(name, slug),
  images:product_images(storage_path, alt, position, created_at)`;

type SummaryRow = Omit<ListRow, "category_name" | "category_slug" | "cover_path" | "cover_alt" | "total_count"> & {
  category: { name: string; slug: string } | { name: string; slug: string }[] | null;
  images: { storage_path: string; alt: string | null; position: number; created_at: string }[] | null;
};

/** A product row fetched with PRODUCT_SUMMARY_SELECT, shaped like the catalogue_list result. */
function rowToSummary(p: SummaryRow): ProductSummary {
  const category = Array.isArray(p.category) ? p.category[0] : p.category;
  const cover = [...(p.images ?? [])].sort((a, b) => a.position - b.position || a.created_at.localeCompare(b.created_at))[0];
  return toSummary({
    ...p,
    category_name: category?.name ?? null,
    category_slug: category?.slug ?? null,
    cover_path: cover?.storage_path ?? null,
    cover_alt: cover?.alt ?? null,
    total_count: 0,
  });
}

const supabaseSource: CatalogueSource = {
  async list(params, opts = {}) {
    const { data, error } = await createPublicClient().rpc("catalogue_list", {
      p_query: params.q || null,
      p_category_slug: params.category,
      p_in_stock_only: params.inStockOnly,
      p_featured_only: opts.featuredOnly ?? false,
      p_min_price: params.minMinor,
      p_max_price: params.maxMinor,
      p_sort: params.sort,
      p_exclude_id: opts.excludeId ?? null,
      p_limit: params.pageSize,
      p_offset: (params.page - 1) * params.pageSize,
    });
    if (error) throw new Error(`catalogue_list failed: ${error.message}`);
    const rows = (data ?? []) as ListRow[];
    return { items: rows.map(toSummary), total: rows.length ? Number(rows[0].total_count) : 0 };
  },

  async bySlug(slug) {
    const { data, error } = await createPublicClient()
      .from("products")
      .select(
        `id, slug, name, description, specs, sku, price_minor, compare_at_price_minor, stock_quantity,
         track_inventory, is_available, is_featured, published_at,
         category:categories(name, slug),
         images:product_images(storage_path, alt, position, created_at)`,
      )
      .eq("slug", slug)
      .maybeSingle();
    if (error) throw new Error(`product lookup failed: ${error.message}`);
    if (!data) return null;

    const category = Array.isArray(data.category) ? data.category[0] : data.category;
    const images = [...(data.images ?? [])]
      .sort((a, b) => a.position - b.position || a.created_at.localeCompare(b.created_at))
      .map((i) => ({ url: publicImageUrl(i.storage_path), alt: i.alt?.trim() || data.name }));
    const specs = Object.fromEntries(
      Object.entries((data.specs ?? {}) as Record<string, unknown>).map(([k, v]) => [k, String(v)]),
    );

    return {
      id: data.id,
      slug: data.slug,
      name: data.name,
      description: data.description,
      specs,
      sku: data.sku,
      priceMinor: data.price_minor,
      compareAtMinor: data.compare_at_price_minor,
      stockQuantity: data.stock_quantity,
      trackInventory: data.track_inventory,
      isAvailable: data.is_available,
      isFeatured: data.is_featured,
      categoryName: category?.name ?? null,
      categorySlug: category?.slug ?? null,
      coverUrl: images[0]?.url ?? null,
      coverAlt: images[0]?.alt ?? null,
      publishedAt: data.published_at,
      images,
    } satisfies ProductDetail;
  },

  async byIds(ids) {
    const valid = ids.filter((id) => UUID.test(id));
    if (valid.length === 0) return [];
    const { data, error } = await createPublicClient()
      .from("products")
      .select(PRODUCT_SUMMARY_SELECT)
      .in("id", valid);
    if (error) throw new Error(`product lookup failed: ${error.message}`);
    return ((data ?? []) as unknown as SummaryRow[]).map(rowToSummary);
  },

  async bestSellers(limit) {
    const client = createPublicClient();
    const { data: ids, error } = await client.rpc("best_sellers", { p_limit: limit });
    if (error) throw new Error(`best_sellers failed: ${error.message}`);
    const order = (ids ?? []) as string[];
    if (order.length === 0) return [];
    const { data, error: listError } = await client
      .from("products")
      .select(PRODUCT_SUMMARY_SELECT)
      .in("id", order);
    if (listError) throw new Error(`best sellers lookup failed: ${listError.message}`);
    const byId = new Map(((data ?? []) as unknown as SummaryRow[]).map((p) => [p.id, rowToSummary(p)] as const));
    // Keep the ranking returned by best_sellers.
    return order.flatMap((id) => (byId.has(id) ? [byId.get(id)!] : []));
  },

  async categories() {
    const { data, error } = await createPublicClient()
      .from("categories")
      .select("id, slug, name, description, position, products(count)")
      .eq("is_active", true)
      .order("position")
      .order("name");
    if (error) throw new Error(`categories failed: ${error.message}`);
    return (data ?? []).map((c) => ({
      id: c.id,
      slug: c.slug,
      name: c.name,
      description: c.description,
      productCount: (c.products as { count: number }[] | null)?.[0]?.count ?? 0,
    }));
  },

  async deliveryZones() {
    const { data, error } = await createPublicClient()
      .from("delivery_zones")
      .select("id, name, fee_minor, free_over_minor, kind")
      .eq("is_active", true)
      .order("position")
      .order("name");
    if (error) throw new Error(`delivery zones failed: ${error.message}`);
    return (data ?? []).map((z) => ({
      id: z.id,
      name: z.name,
      feeMinor: z.fee_minor,
      freeOverMinor: z.free_over_minor,
      // Until the delivery-details migration is applied, options have no kind: treat them as riders, as before.
      kind: isDeliveryKind(z.kind) ? z.kind : "rider",
    }));
  },

  async deliveryPromo() {
    const { data, error } = await createPublicClient()
      .from("delivery_zones")
      .select("name, free_over_minor")
      .eq("is_active", true)
      .not("free_over_minor", "is", null)
      .order("free_over_minor")
      .limit(1);
    if (error) throw new Error(`delivery zones failed: ${error.message}`);
    const z = data?.[0];
    return z?.free_over_minor ? { thresholdMinor: z.free_over_minor, zoneName: z.name } : null;
  },

  async slugs() {
    const client = createPublicClient();
    const [products, categories] = await Promise.all([
      client.from("products").select("slug").order("published_at", { ascending: false }).limit(1000),
      client.from("categories").select("slug").eq("is_active", true),
    ]);
    if (products.error) throw new Error(`product slugs failed: ${products.error.message}`);
    if (categories.error) throw new Error(`category slugs failed: ${categories.error.message}`);
    return {
      products: (products.data ?? []).map((p) => p.slug),
      categories: (categories.data ?? []).map((c) => c.slug),
    };
  },
};

const emptySource: CatalogueSource = {
  list: async () => EMPTY_PAGE,
  bySlug: async () => null,
  byIds: async () => [],
  bestSellers: async () => [],
  categories: async () => [],
  deliveryPromo: async () => null,
  deliveryZones: async () => [],
  slugs: async () => ({ products: [], categories: [] }),
};

function source(): CatalogueSource {
  if (process.env.CATALOGUE_FIXTURES === "1" && process.env.NODE_ENV !== "production") return fixtureSource;
  return hasPublicSupabaseEnv() ? supabaseSource : emptySource;
}

export async function listProducts(
  params: ListParams,
  opts: { featuredOnly?: boolean; excludeId?: string } = {},
): Promise<ProductPage> {
  "use cache";
  cacheTag("catalogue");
  cacheLife("hours");
  return source().list(params, opts);
}

/**
 * Listing for the shop and category pages. Searches and free-form price ranges are effectively
 * unbounded, so those go straight to the database instead of filling the cache with one-off
 * entries. Plain browsing (category, stock, sort, page) is cached.
 */
export async function browseProducts(params: ListParams): Promise<ProductPage> {
  if (params.q || params.minMinor !== null || params.maxMinor !== null) return source().list(params);
  return listProducts(params);
}

/** Current data for specific products. Uncached: used to re-price carts, so it must be live. */
export async function getProductsByIds(ids: string[]): Promise<ProductSummary[]> {
  return source().byIds(ids);
}

export async function getProduct(slug: string): Promise<ProductDetail | null> {
  "use cache";
  cacheTag("catalogue");
  cacheLife("hours");
  return source().bySlug(slug);
}

export async function getBestSellers(limit = 4): Promise<ProductSummary[]> {
  "use cache";
  cacheTag("catalogue");
  cacheLife("hours");
  return source().bestSellers(limit);
}

export async function getCategories(): Promise<CategorySummary[]> {
  "use cache";
  cacheTag("catalogue");
  cacheLife("hours");
  return source().categories();
}

export async function getDeliveryPromo(): Promise<DeliveryPromo> {
  "use cache";
  cacheTag("catalogue");
  cacheLife("hours");
  return source().deliveryPromo();
}

export async function getDeliveryZones(): Promise<DeliveryZone[]> {
  "use cache";
  cacheTag("catalogue");
  cacheLife("hours");
  return source().deliveryZones();
}

export async function getSlugs(): Promise<{ products: string[]; categories: string[] }> {
  "use cache";
  cacheTag("catalogue");
  cacheLife("hours");
  return source().slugs();
}

/** Products in the same category, for the product page. Falls back to featured when there are none. */
export async function getRelated(product: Pick<ProductSummary, "id" | "categorySlug">, limit = 4): Promise<ProductSummary[]> {
  "use cache";
  cacheTag("catalogue");
  cacheLife("hours");
  const base: ListParams = {
    q: "", category: product.categorySlug, inStockOnly: false, minMinor: null, maxMinor: null,
    sort: "featured", page: 1, pageSize: limit,
  };
  const same = product.categorySlug ? await source().list(base, { excludeId: product.id }) : EMPTY_PAGE;
  if (same.items.length >= 2) return same.items;
  const featured = await source().list({ ...base, category: null }, { featuredOnly: true, excludeId: product.id });
  return featured.items;
}

export async function getCategory(slug: string): Promise<CategorySummary | null> {
  const all = await getCategories();
  return all.find((c) => c.slug === slug) ?? null;
}
