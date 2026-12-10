import { describe, expect, it } from "vitest";
import { describeOrderError, parseCheckout } from "./validation";

const good = {
  items: JSON.stringify([{ id: "11111111-1111-1111-1111-111111111111", quantity: 2 }]),
  zoneId: "22222222-2222-2222-2222-222222222222",
  name: "  Ada   Obi ",
  phone: "024 123 4567",
  email: "",
  address: "12 Marina Road, Lagos",
  instructions: "",
};

describe("parseCheckout", () => {
  it("accepts a good form and cleans it", () => {
    const r = parseCheckout(good, "233");
    expect(r).toEqual({
      ok: true,
      data: {
        items: [{ id: "11111111-1111-1111-1111-111111111111", quantity: 2 }],
        zoneId: good.zoneId,
        name: "Ada Obi",
        phone: "+233241234567",
        email: null,
        address: "12 Marina Road, Lagos",
        instructions: null,
        delivery: { kind: "rider" },
      },
    });
  });

  it("keeps a rider order's digital address, map pin, best time, receiver and second phone", () => {
    const r = parseCheckout(
      {
        ...good,
        deliveryKind: "rider",
        digitalAddress: "ga 123 4567",
        lat: "5.5560001234",
        lng: "-0.1969",
        window: "evening",
        recipientName: "Kofi  Mensah",
        recipientPhone: "020 111 2222",
        altPhone: "055 123 4567",
      },
      "233",
    );
    expect(r.ok && r.data.delivery).toEqual({
      kind: "rider",
      digital_address: "GA-123-4567",
      lat: 5.556,
      lng: -0.1969,
      window: "evening",
      recipient_name: "Kofi Mensah",
      recipient_phone: "+233201112222",
      alt_phone: "+233551234567",
    });
  });

  it("asks a station order for the town and station, not an address", () => {
    const bad = parseCheckout({ ...good, deliveryKind: "station", address: "" }, "233");
    expect(!bad.ok && Object.keys(bad.errors).sort()).toEqual(["station", "town"]);
    const r = parseCheckout({ ...good, deliveryKind: "station", address: "", town: " Kumasi ", station: "Kejetia, VIP", window: "morning" }, "233");
    expect(r.ok && r.data.address).toBe("Kejetia, VIP, Kumasi");
    expect(r.ok && r.data.delivery).toEqual({ kind: "station", town: "Kumasi", station: "Kejetia, VIP" });
  });

  it("needs no address for a pick-up", () => {
    const r = parseCheckout({ ...good, deliveryKind: "pickup", address: "" }, "233");
    expect(r.ok && r.data.address).toBe("Pick up at the shop");
  });

  it("explains bad optional answers, and drops a second phone that's the same as the first", () => {
    const r = parseCheckout({ ...good, digitalAddress: "near the mall", recipientName: "Kofi", altPhone: "12" }, "233");
    expect(!r.ok && Object.keys(r.errors).sort()).toEqual(["altPhone", "digitalAddress", "recipientPhone"]);
    const same = parseCheckout({ ...good, altPhone: good.phone }, "233");
    expect(same.ok && same.data.delivery.alt_phone).toBeUndefined();
  });

  it("reports every problem at once", () => {
    const r = parseCheckout({ ...good, name: "", phone: "abc", address: "", zoneId: "", email: "nope" }, "233");
    expect(r.ok).toBe(false);
    if (!r.ok) expect(Object.keys(r.errors).sort()).toEqual(["address", "email", "name", "phone", "zoneId"]);
  });

  it("rejects empty, malformed and tampered carts", () => {
    for (const items of ["", "[]", "not json", "{}", '[{"id":"x y","quantity":1}]', '[{"id":"abc","quantity":0}]', '[{"id":"abc","quantity":100}]', '[{"id":"abc","quantity":1.5}]', '[{"id":"abc","quantity":"2"}]']) {
      const r = parseCheckout({ ...good, items }, "233");
      expect(r.ok, items).toBe(false);
      if (!r.ok) expect(r.errors.items, items).toBeTruthy();
    }
  });

  it("never carries a price through", () => {
    const r = parseCheckout({ ...good, items: JSON.stringify([{ id: "abc", quantity: 1, price: 1, priceMinor: 1 }]) }, "233");
    expect(r.ok).toBe(true);
    if (r.ok) expect(r.data.items[0]).toEqual({ id: "abc", quantity: 1 });
  });

  it("enforces length limits", () => {
    expect(parseCheckout({ ...good, name: "x".repeat(121) }, "233").ok).toBe(false);
    expect(parseCheckout({ ...good, address: "x".repeat(501) }, "233").ok).toBe(false);
    expect(parseCheckout({ ...good, instructions: "x".repeat(501) }, "233").ok).toBe(false);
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
