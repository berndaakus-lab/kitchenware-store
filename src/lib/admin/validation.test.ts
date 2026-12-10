import { describe, expect, it } from "vitest";
import { slugify } from "@/lib/slug";
import { isProductImagePath } from "@/lib/images";
import {
  parseCategoryForm,
  parseCollectionForm,
  parseDeliveryZoneForm,
  parseHomepageForm,
  parseMoneyInput,
  parseProductForm,
  parseSpecs,
  parseStockForm,
  specsToText,
} from "./validation";

const validProduct = {
  name: "Frying pan, 28 cm",
  slug: "",
  categoryId: "",
  description: "Heavy-bottomed pan.",
  specsText: "Diameter: 28 cm\nMaterial: Aluminium",
  sku: "PAN-28",
  price: "24,500.50",
  compareAtPrice: "",
  status: "active",
  trackInventory: "on",
  isAvailable: "on",
};

describe("slugify", () => {
  it("makes clean slugs", () => {
    expect(slugify("Frying pan, 28 cm")).toBe("frying-pan-28-cm");
    expect(slugify("  Café & Tea Set  ")).toBe("cafe-and-tea-set");
    expect(slugify("---")).toBe("");
  });
  it("never ends with a hyphen after truncating", () => {
    expect(slugify("a".repeat(79) + " b", 80)).toBe("a".repeat(79));
  });
});

describe("parseMoneyInput", () => {
  it("accepts common formats", () => {
    expect(parseMoneyInput("24500")).toBe(2_450_000);
    expect(parseMoneyInput("24,500.50")).toBe(2_450_050);
    expect(parseMoneyInput(" 19.9 ")).toBe(1990);
  });
  it("rejects junk, negatives and extra decimals", () => {
    for (const bad of ["", "abc", "-5", "1.234", "1e3", "12.", "₦500"]) expect(parseMoneyInput(bad)).toBeNull();
  });
});

describe("specs", () => {
  it("round-trips label: value lines", () => {
    const specs = parseSpecs("Diameter: 28 cm\n\nMaterial: Aluminium: hard-anodised");
    expect(specs).toEqual({ Diameter: "28 cm", Material: "Aluminium: hard-anodised" });
    expect(parseSpecs(specsToText(specs))).toEqual(specs);
  });
  it("explains which line is wrong", () => {
    expect(() => parseSpecs("Diameter: 28 cm\nno colon here")).toThrow(/Line 2/);
    expect(() => parseSpecs("A: 1\nA: 2")).toThrow(/more than once/);
  });
});

describe("parseProductForm", () => {
  it("builds a valid product and derives the slug and minor-unit price", () => {
    const r = parseProductForm(validProduct);
    expect(r.ok).toBe(true);
    if (r.ok) {
      expect(r.data).toMatchObject({
        slug: "frying-pan-28-cm",
        price_minor: 2_450_050,
        compare_at_price_minor: null,
        track_inventory: true,
        is_available: true,
        is_featured: false,
        category_id: null,
        specs: { Diameter: "28 cm", Material: "Aluminium" },
      });
    }
  });

  it("reports field errors in plain language", () => {
    const r = parseProductForm({ ...validProduct, name: "x", price: "0", status: "bogus" });
    expect(r.ok).toBe(false);
    if (!r.ok) expect(Object.keys(r.errors).sort()).toEqual(["name", "price", "status"]);
  });

  it("requires the old price to be higher than the selling price", () => {
    const r = parseProductForm({ ...validProduct, price: "100", compareAtPrice: "100" });
    expect(r.ok).toBe(false);
    if (!r.ok) expect(r.errors.compareAtPrice).toMatch(/higher/);
  });

  it("rejects a malformed category id and a bad slug", () => {
    const r = parseProductForm({ ...validProduct, categoryId: "not-a-uuid", slug: "Bad Slug!" });
    expect(r.ok).toBe(false);
    if (!r.ok) expect(Object.keys(r.errors).sort()).toEqual(["categoryId", "slug"]);
  });

  it("treats unchecked checkboxes as false", () => {
    const rest: Record<string, string> = { ...validProduct };
    delete rest.trackInventory;
    delete rest.isAvailable;
    const r = parseProductForm(rest);
    expect(r.ok && r.data.track_inventory === false && r.data.is_available === false).toBe(true);
  });
});

describe("parseCategoryForm", () => {
  it("defaults position and slug", () => {
    const r = parseCategoryForm({ name: "Kitchen tools", isActive: "on" });
    expect(r).toEqual({
      ok: true,
      data: { name: "Kitchen tools", slug: "kitchen-tools", description: null, position: 0, is_active: true },
    });
  });
  it("rejects a non-numeric position", () => {
    const r = parseCategoryForm({ name: "Tools", position: "first" });
    expect(r.ok).toBe(false);
  });
});

describe("parseStockForm", () => {
  const id = "11111111-1111-4111-8111-111111111111";
  it("turns remove into a negative delta", () => {
    const r = parseStockForm({ productId: id, direction: "remove", quantity: "3", reason: "adjustment" });
    expect(r.ok && r.data.delta).toBe(-3);
  });
  it("rejects zero, decimals and unknown reasons", () => {
    expect(parseStockForm({ productId: id, direction: "add", quantity: "0", reason: "restock" }).ok).toBe(false);
    expect(parseStockForm({ productId: id, direction: "add", quantity: "1.5", reason: "restock" }).ok).toBe(false);
    expect(parseStockForm({ productId: id, direction: "add", quantity: "2", reason: "sale" }).ok).toBe(false);
  });
});

describe("isProductImagePath", () => {
  const product = "11111111-1111-4111-8111-111111111111";
  const file = "22222222-2222-4222-8222-222222222222";
  it("accepts only paths generated for that product", () => {
    expect(isProductImagePath(`products/${product}/${file}.webp`, product)).toBe(true);
    expect(isProductImagePath(`products/${product}/${file}.webp`, "33333333-3333-4333-8333-333333333333")).toBe(false);
    expect(isProductImagePath(`products/${product}/../../etc/passwd`, product)).toBe(false);
    expect(isProductImagePath(`products/${product}/${file}.svg`, product)).toBe(false);
  });
});

describe("parseDeliveryZoneForm", () => {
  it("treats an empty fee as nothing charged on the site", () => {
    const r = parseDeliveryZoneForm({ name: "Accra delivery", fee: "", freeOver: "", position: "1", isActive: "on" });
    expect(r.ok && r.data).toEqual({ name: "Accra delivery", kind: "rider", fee_minor: 0, free_over_minor: null, position: 1, is_active: true });
  });
  it("converts amounts to pesewas and respects the free-over amount", () => {
    const r = parseDeliveryZoneForm({ name: "Nearby towns", fee: "35.50", freeOver: "500", position: "", isActive: "" });
    expect(r.ok && r.data).toMatchObject({ fee_minor: 3550, free_over_minor: 50000, position: 0, is_active: false });
  });
  it("rejects bad names and amounts, and a free-over with no fee", () => {
    expect(parseDeliveryZoneForm({ name: "A", fee: "0" }).ok).toBe(false);
    expect(parseDeliveryZoneForm({ name: "Accra", fee: "abc" }).ok).toBe(false);
    expect(parseDeliveryZoneForm({ name: "Accra", fee: "-5" }).ok).toBe(false);
    const r = parseDeliveryZoneForm({ name: "Accra", fee: "0", freeOver: "100" });
    expect(!r.ok && r.errors.freeOver).toBeTruthy();
  });
  it("keeps how the option is sent, and refuses an unknown way", () => {
    const r = parseDeliveryZoneForm({ name: "By bus to your town", fee: "0", kind: "station" });
    expect(r.ok && r.data.kind).toBe("station");
    expect(parseDeliveryZoneForm({ name: "By drone", fee: "0", kind: "drone" }).ok).toBe(false);
  });
});

describe("homepage forms", () => {
  const photo = "site/22222222-2222-4222-8222-222222222222.webp";

  it("accepts an empty homepage form: everything falls back to the standard wording", () => {
    const r = parseHomepageForm({});
    expect(r.ok && r.data).toEqual({
      headline: null, subheadline: null, hero_image_path: null, hero_image_alt: null,
      primary_label: null, primary_href: null, secondary_label: null, secondary_href: null,
    });
  });
  it("needs a destination for a button and a description for a photo", () => {
    const r = parseHomepageForm({ primaryLabel: "Shop", primaryHref: "https://evil.example", imagePath: photo, heroImageAlt: " " });
    expect(!r.ok && Object.keys(r.errors).sort()).toEqual(["heroImageAlt", "primaryHref"]);
  });
  it("only accepts links inside the shop and photos this app uploaded", () => {
    for (const bad of ["https://x.com", "//x.com", "shop", "/a b", "javascript:alert(1)"]) {
      expect(parseCollectionForm({ title: "Cookware", href: bad }).ok).toBe(false);
    }
    expect(parseCollectionForm({ title: "Cookware", href: "/shop?sort=newest&stock=in" }).ok).toBe(true);
    expect(parseCollectionForm({ title: "Cookware", href: "/shop", imagePath: "products/x/y.webp", imageAlt: "Pots" }).ok).toBe(false);
  });
  it("keeps a described photo and trims text", () => {
    const r = parseCollectionForm({ title: "  Cookware ", description: "", href: "/categories/cookware", imagePath: photo, imageAlt: "Steel pots", position: "2", isActive: "on" });
    expect(r.ok && r.data).toEqual({
      title: "Cookware", description: null, image_path: photo, image_alt: "Steel pots",
      href: "/categories/cookware", position: 2, is_active: true,
    });
  });
});
