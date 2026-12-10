import type {
  CatalogueSource,
  CategorySummary,
  ListParams,
  ProductDetail,
  ProductPage,
  ProductSummary,
} from "./types";

/**
 * Development fixtures. Used only when CATALOGUE_FIXTURES=1, so the storefront can be reviewed
 * without a Supabase project. They mirror supabase/seed.sql. Never active in production.
 */

type Fx = {
  slug: string;
  name: string;
  category: string;
  description: string;
  specs: Record<string, string>;
  sku: string;
  price: number;
  compareAt: number | null;
  stock: number;
  featured: boolean;
  image: string;
  daysAgo: number;
};

const CATEGORIES = [
  { slug: "cookware", name: "Cookware", description: "Pots, pans and skillets for everyday cooking." },
  { slug: "bakeware", name: "Bakeware", description: "Trays, tins and moulds for baking." },
  { slug: "knives", name: "Knives and boards", description: "Cutting tools and boards." },
  { slug: "tableware", name: "Tableware", description: "Plates, bowls and serving pieces." },
  { slug: "kitchen-tools", name: "Kitchen tools", description: "Utensils and gadgets." },
  { slug: "storage", name: "Storage", description: "Containers and organisers." },
];

const PRODUCTS: Fx[] = [
  { slug: "sample-frying-pan-28", name: "Frying pan, 28 cm", category: "cookware", description: "Heavy-bottomed non-stick pan that heats evenly and goes from hob to table.\n\nSample product.", specs: { Diameter: "28 cm", Material: "Aluminium" }, sku: "SMP-001", price: 24500, compareAt: 29000, stock: 24, featured: true, image: "pan", daysAgo: 4 },
  { slug: "sample-stock-pot-6l", name: "Stock pot, 6 litre", category: "cookware", description: "Stainless steel pot with a tight-fitting lid.\n\nSample product.", specs: { Capacity: "6 L", Material: "Stainless steel" }, sku: "SMP-002", price: 38500, compareAt: null, stock: 12, featured: true, image: "pot", daysAgo: 9 },
  { slug: "sample-baking-tray-set", name: "Baking tray set of 3", category: "bakeware", description: "Carbon steel trays in three sizes.\n\nSample product.", specs: { Pieces: "3", Material: "Carbon steel" }, sku: "SMP-003", price: 16500, compareAt: null, stock: 40, featured: false, image: "trays", daysAgo: 2 },
  { slug: "sample-chef-knife-20", name: "Chef knife, 20 cm", category: "knives", description: "Forged blade with a full tang and a balanced handle.\n\nSample product.", specs: { Blade: "20 cm", Material: "High-carbon steel" }, sku: "SMP-004", price: 29500, compareAt: null, stock: 4, featured: true, image: "knife", daysAgo: 12 },
  { slug: "sample-chopping-board", name: "Hardwood chopping board", category: "knives", description: "Reversible acacia board with a juice groove.\n\nSample product.", specs: { Size: "40 x 30 cm", Material: "Acacia" }, sku: "SMP-005", price: 14500, compareAt: null, stock: 0, featured: false, image: "board", daysAgo: 20 },
  { slug: "sample-dinner-plates-6", name: "Dinner plates, set of 6", category: "tableware", description: "Glazed stoneware plates that are dishwasher safe.\n\nSample product.", specs: { Pieces: "6", Diameter: "27 cm" }, sku: "SMP-006", price: 32000, compareAt: 36000, stock: 15, featured: false, image: "plates", daysAgo: 6 },
  { slug: "sample-utensil-set", name: "Utensil set of 5", category: "kitchen-tools", description: "Silicone heads on wooden handles.\n\nSample product.", specs: { Pieces: "5" }, sku: "SMP-007", price: 12500, compareAt: null, stock: 30, featured: false, image: "utensils", daysAgo: 15 },
  { slug: "sample-glass-jars-4", name: "Glass storage jars, 4", category: "storage", description: "Airtight lids keep dry goods fresh.\n\nSample product.", specs: { Pieces: "4", Capacity: "1 L each" }, sku: "SMP-008", price: 18500, compareAt: null, stock: 22, featured: false, image: "jars", daysAgo: 1 },
];

const catName = (slug: string) => CATEGORIES.find((c) => c.slug === slug)?.name ?? null;
const ago = (days: number) => new Date(Date.now() - days * 86_400_000).toISOString();

function summary(p: Fx): ProductSummary {
  return {
    id: `fx-${p.slug}`,
    slug: p.slug,
    name: p.name,
    priceMinor: p.price,
    compareAtMinor: p.compareAt,
    stockQuantity: p.stock,
    trackInventory: true,
    isAvailable: true,
    isFeatured: p.featured,
    categoryName: catName(p.category),
    categorySlug: p.category,
    coverUrl: `/fixtures/${p.image}.svg`,
    coverAlt: p.name,
    publishedAt: ago(p.daysAgo),
  };
}

const soldOut = (p: Fx) => p.stock <= 0;

export const fixtureSource: CatalogueSource = {
  async list(params: ListParams, opts = {}): Promise<ProductPage> {
    const q = params.q.toLowerCase();
    let rows = PRODUCTS.filter((p) => {
      if (q && !`${p.name} ${p.description}`.toLowerCase().includes(q)) return false;
      if (params.category && p.category !== params.category) return false;
      if (params.inStockOnly && soldOut(p)) return false;
      if (opts.featuredOnly && !p.featured) return false;
      if (opts.excludeId && `fx-${p.slug}` === opts.excludeId) return false;
      if (params.minMinor !== null && p.price < params.minMinor) return false;
      if (params.maxMinor !== null && p.price > params.maxMinor) return false;
      return true;
    });
    const by: Record<string, (a: Fx, b: Fx) => number> = {
      price_asc: (a, b) => a.price - b.price,
      price_desc: (a, b) => b.price - a.price,
      newest: (a, b) => a.daysAgo - b.daysAgo,
      name: (a, b) => a.name.localeCompare(b.name),
      relevance: (a, b) => a.name.toLowerCase().indexOf(q) - b.name.toLowerCase().indexOf(q),
      featured: (a, b) => Number(soldOut(a)) - Number(soldOut(b)) || Number(b.featured) - Number(a.featured),
    };
    rows = [...rows].sort(by[params.sort] ?? by.featured);
    const start = (params.page - 1) * params.pageSize;
    return { items: rows.slice(start, start + params.pageSize).map(summary), total: rows.length };
  },

  async bySlug(slug): Promise<ProductDetail | null> {
    const p = PRODUCTS.find((x) => x.slug === slug);
    if (!p) return null;
    return {
      ...summary(p),
      description: p.description,
      specs: p.specs,
      sku: p.sku,
      images: [{ url: `/fixtures/${p.image}.svg`, alt: p.name }],
    };
  },

  async byIds(ids) {
    return PRODUCTS.filter((p) => ids.includes(`fx-${p.slug}`)).map(summary);
  },

  async bestSellers(limit) {
    // Fixtures have no orders; pretend the first products sell best.
    return PRODUCTS.filter((p) => !soldOut(p)).slice(0, limit).map(summary);
  },

  async categories(): Promise<CategorySummary[]> {
    return CATEGORIES.map((c) => ({
      id: `fx-${c.slug}`,
      ...c,
      productCount: PRODUCTS.filter((p) => p.category === c.slug).length,
    }));
  },

  async deliveryZones() {
    return [
      { id: "fx-zone-local", name: "Local delivery", feeMinor: 0, freeOverMinor: null, kind: "rider" },
      { id: "fx-zone-nearby", name: "Nearby towns", feeMinor: 0, freeOverMinor: null, kind: "station" },
      { id: "fx-zone-pickup", name: "Store pickup", feeMinor: 0, freeOverMinor: null, kind: "pickup" },
    ];
  },

  async deliveryPromo() {
    return null; // delivery is paid separately, so there is no free-delivery offer
  },

  async slugs() {
    return { products: PRODUCTS.map((p) => p.slug), categories: CATEGORIES.map((c) => c.slug) };
  },
};
