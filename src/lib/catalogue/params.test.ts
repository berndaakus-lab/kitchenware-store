import { describe, expect, it } from "vitest";
import { hasActiveFilters, listQuery, parseListParams } from "./params";
import { availabilityOf, isReduced } from "./types";

describe("parseListParams", () => {
  it("uses safe defaults", () => {
    expect(parseListParams({})).toEqual({
      q: "", category: null, inStockOnly: false, minMinor: null, maxMinor: null, sort: "featured", page: 1, pageSize: 24,
    });
  });

  it("switches the default sort to relevance when searching", () => {
    expect(parseListParams({ q: "  fry   pan " })).toMatchObject({ q: "fry pan", sort: "relevance" });
  });

  it("ignores unknown sorts, bad categories and nonsense pages", () => {
    const p = parseListParams({ sort: "DROP TABLE", category: "Bad Cat!", page: "-4" });
    expect(p).toMatchObject({ sort: "featured", category: null, page: 1 });
    expect(parseListParams({ page: "999999" }).page).toBe(500);
  });

  it("reads prices as major units and swaps a reversed range", () => {
    expect(parseListParams({ min: "5,000", max: "1000" })).toMatchObject({ minMinor: 100000, maxMinor: 500000 });
    expect(parseListParams({ min: "abc" }).minMinor).toBeNull();
  });

  it("lets a category page override the category param", () => {
    expect(parseListParams({ category: "knives" }, "cookware").category).toBe("cookware");
  });

  it("takes the first value when a param is repeated", () => {
    expect(parseListParams({ q: ["pan", "pot"] }).q).toBe("pan");
  });
});

describe("listQuery", () => {
  it("omits defaults and round-trips filters", () => {
    const params = parseListParams({ q: "pan", stock: "in", min: "100", sort: "price_asc", page: "2" });
    const qs = listQuery(params);
    expect(qs).toBe("?q=pan&stock=in&min=100.00&sort=price_asc&page=2");
    expect(parseListParams(Object.fromEntries(new URLSearchParams(qs)))).toEqual(params);
    expect(listQuery(parseListParams({}))).toBe("");
  });

  it("resets to page 1 when overridden and drops the category on category pages", () => {
    const params = parseListParams({ category: "knives", page: "3" });
    expect(listQuery(params, { page: 1 })).toBe("?category=knives");
    expect(listQuery(params, { page: 1 }, true)).toBe("");
  });
});

describe("hasActiveFilters", () => {
  it("is false for the default view", () => {
    expect(hasActiveFilters(parseListParams({}))).toBe(false);
    expect(hasActiveFilters(parseListParams({ sort: "newest" }))).toBe(false);
    expect(hasActiveFilters(parseListParams({ stock: "in" }))).toBe(true);
  });
});

describe("availabilityOf", () => {
  const base = { isAvailable: true, trackInventory: true, stockQuantity: 20 };
  it("describes each state in words", () => {
    expect(availabilityOf(base)).toMatchObject({ state: "in_stock", label: "In stock", purchasable: true, maxQuantity: 20 });
    expect(availabilityOf({ ...base, stockQuantity: 3 })).toMatchObject({ state: "low", label: "Only 3 left", purchasable: true });
    expect(availabilityOf({ ...base, stockQuantity: 0 })).toMatchObject({ state: "out", label: "Out of stock", purchasable: false });
    expect(availabilityOf({ ...base, isAvailable: false })).toMatchObject({ state: "paused", purchasable: false });
  });
  it("treats untracked stock as always available with no cap", () => {
    expect(availabilityOf({ ...base, trackInventory: false, stockQuantity: 0 })).toMatchObject({ purchasable: true, maxQuantity: null });
  });
});

describe("isReduced", () => {
  it("is true only when the old price is higher", () => {
    expect(isReduced({ priceMinor: 100, compareAtMinor: 150 })).toBe(true);
    expect(isReduced({ priceMinor: 100, compareAtMinor: null })).toBe(false);
  });
});
