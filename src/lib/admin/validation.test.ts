import { describe, expect, it } from "vitest";
import { slugify } from "@/lib/slug";
import { isProductImagePath } from "@/lib/images";
import {
  parseCategoryForm,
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
