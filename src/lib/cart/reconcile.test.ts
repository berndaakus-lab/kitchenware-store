import { describe, expect, it } from "vitest";
import { reconcile, subtotalOf, type PricedProduct } from "./reconcile";
import type { CartLine } from "./store";

const line = (over: Partial<CartLine> = {}): CartLine => ({
  productId: "p1", slug: "pan", name: "Pan", priceMinor: 1_000_000, quantity: 2, image: null, max: 10, ...over,
});
const priced = (over: Partial<PricedProduct> = {}): PricedProduct => ({
  id: "p1", slug: "pan", name: "Pan", priceMinor: 1_000_000, compareAtMinor: null, stockQuantity: 10,
  trackInventory: true, isAvailable: true, image: null, ...over,
});

describe("reconcile", () => {
  it("passes an unchanged line through with no note", () => {
    const r = reconcile([line()], [priced()]);
    expect(r.lines[0]).toMatchObject({ state: "ok", unitMinor: 1_000_000, quantity: 2, note: undefined });
    expect(r.subtotalMinor).toBe(2_000_000);
  });

  it("uses the server price and says so when it changed", () => {
    const r = reconcile([line()], [priced({ priceMinor: 1_200_000 })]);
    expect(r.lines[0].unitMinor).toBe(1_200_000);
    expect(r.lines[0].note).toMatch(/Price changed from .*10,000.* to .*12,000/);
    expect(r.updates.p1.priceMinor).toBe(1_200_000);
    expect(r.subtotalMinor).toBe(2_400_000);
  });

  it("lowers the quantity to what is in stock and says so", () => {
    const r = reconcile([line({ quantity: 6 })], [priced({ stockQuantity: 4 })]);
    expect(r.lines[0]).toMatchObject({ quantity: 4, max: 4 });
    expect(r.lines[0].note).toMatch(/Only 4 available/);
    expect(r.updates.p1.quantity).toBe(4);
  });

  it("does not cap quantity for products that don't track stock", () => {
    const r = reconcile([line({ quantity: 50 })], [priced({ trackInventory: false, stockQuantity: 0 })]);
    expect(r.lines[0]).toMatchObject({ quantity: 50, state: "ok", max: null });
  });

  it("flags sold-out, switched-off and missing products and leaves them out of the total", () => {
    const lines = [
      line({ productId: "a" }),
      line({ productId: "b" }),
      line({ productId: "c" }),
      line({ productId: "d", priceMinor: 500_000, quantity: 1 }),
    ];
    const r = reconcile(lines, [
      priced({ id: "a", stockQuantity: 0 }),
      priced({ id: "b", isAvailable: false }),
      priced({ id: "d", priceMinor: 500_000 }),
    ]);
    expect(r.lines.map((l) => [l.state, l.note])).toEqual([
      ["unavailable", "Out of stock"],
      ["unavailable", "Currently unavailable"],
      ["unavailable", "No longer available"],
      ["ok", undefined],
    ]);
    expect(r.subtotalMinor).toBe(500_000);
    expect(Object.keys(r.updates)).toEqual(["d"]);
  });
});

describe("subtotalOf", () => {
  it("counts only lines that can be bought", () => {
    expect(
      subtotalOf([
        { unitMinor: 100, quantity: 2, state: "ok" },
        { unitMinor: 900, quantity: 1, state: "unavailable" },
      ]),
    ).toBe(200);
  });
});
