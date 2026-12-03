import { describe, expect, it } from "vitest";
import { describeOrderError, parseCheckout } from "./validation";

const good = {
  items: JSON.stringify([{ id: "11111111-1111-1111-1111-111111111111", quantity: 2 }]),
  zoneId: "22222222-2222-2222-2222-222222222222",
  name: "  Ada   Obi ",
  phone: "0801 234 5678",
  email: "",
  address: "12 Marina Road, Lagos",
  instructions: "",
};

describe("parseCheckout", () => {
  it("accepts a good form and cleans it", () => {
    const r = parseCheckout(good, "234");
    expect(r).toEqual({
      ok: true,
      data: {
        items: [{ id: "11111111-1111-1111-1111-111111111111", quantity: 2 }],
        zoneId: good.zoneId,
        name: "Ada Obi",
        phone: "+2348012345678",
        email: null,
        address: "12 Marina Road, Lagos",
        instructions: null,
      },
    });
  });

  it("reports every problem at once", () => {
    const r = parseCheckout({ ...good, name: "", phone: "abc", address: "", zoneId: "", email: "nope" }, "234");
    expect(r.ok).toBe(false);
    if (!r.ok) expect(Object.keys(r.errors).sort()).toEqual(["address", "email", "name", "phone", "zoneId"]);
  });

  it("rejects empty, malformed and tampered carts", () => {
    for (const items of ["", "[]", "not json", "{}", '[{"id":"x y","quantity":1}]', '[{"id":"abc","quantity":0}]', '[{"id":"abc","quantity":100}]', '[{"id":"abc","quantity":1.5}]', '[{"id":"abc","quantity":"2"}]']) {
      const r = parseCheckout({ ...good, items }, "234");
      expect(r.ok, items).toBe(false);
      if (!r.ok) expect(r.errors.items, items).toBeTruthy();
    }
  });

  it("never carries a price through", () => {
    const r = parseCheckout({ ...good, items: JSON.stringify([{ id: "abc", quantity: 1, price: 1, priceMinor: 1 }]) }, "234");
    expect(r.ok).toBe(true);
    if (r.ok) expect(r.data.items[0]).toEqual({ id: "abc", quantity: 1 });
  });

  it("enforces length limits", () => {
    expect(parseCheckout({ ...good, name: "x".repeat(121) }, "234").ok).toBe(false);
    expect(parseCheckout({ ...good, address: "x".repeat(501) }, "234").ok).toBe(false);
    expect(parseCheckout({ ...good, instructions: "x".repeat(501) }, "234").ok).toBe(false);
  });
});

describe("describeOrderError", () => {
  it("names the product and quantity behind stock problems", () => {
    expect(describeOrderError("INSUFFICIENT_STOCK", "p1", "3").issue).toEqual({ productId: "p1", kind: "stock", available: 3 });
    expect(describeOrderError("ITEM_UNAVAILABLE", "p2").issue).toEqual({ productId: "p2", kind: "unavailable" });
  });
  it("falls back to a calm generic message", () => {
    expect(describeOrderError("SOMETHING_ELSE").message).toMatch(/Nothing has been charged/);
  });
});
