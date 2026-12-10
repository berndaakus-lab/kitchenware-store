import { describe, expect, it } from "vitest";
import { mapsLink, normalizeDigitalAddress } from "./kinds";
import { orderDelivery, receiver, riderText } from "./summary";

describe("normalizeDigitalAddress", () => {
  it("accepts the usual ways people type a digital address", () => {
    expect(normalizeDigitalAddress("GA-123-4567")).toBe("GA-123-4567");
    expect(normalizeDigitalAddress(" ga 123 4567 ")).toBe("GA-123-4567");
    expect(normalizeDigitalAddress("ak0395028")).toBe("AK-039-5028");
    expect(normalizeDigitalAddress("GT-1234-567")).toBe("GT-1234-567");
  });
  it("refuses anything else", () => {
    for (const bad of ["", "near the mall", "G-123-4567", "GA-12-34", "GA1234567890"]) expect(normalizeDigitalAddress(bad)).toBeNull();
  });
});

describe("mapsLink", () => {
  it("prefers the map pin, then the digital address", () => {
    expect(mapsLink({ lat: 5.556, lng: -0.1969, digitalAddress: "GA-123-4567" })).toBe("https://www.google.com/maps/search/?api=1&query=5.556,-0.1969");
    expect(mapsLink({ lat: null, lng: null, digitalAddress: "GA-123-4567" })).toBe("https://www.google.com/maps/search/?api=1&query=GA-123-4567");
    expect(mapsLink({ lat: null, lng: null, digitalAddress: null })).toBeNull();
  });
});

const base = {
  order_number: "KW-001050",
  customer_name: "Ama Mensah",
  customer_phone: "+233241234567",
  delivery_zone_name: "Accra delivery",
  delivery_address: "12 Ring Road, Osu",
  delivery_instructions: null,
};

describe("orderDelivery and riderText", () => {
  it("reads an order from before delivery details as a rider order", () => {
    const d = orderDelivery(base);
    expect(d.kind).toBe("rider");
    expect(riderText(d)).toBe("Order KW-001050\nDeliver to: 12 Ring Road, Osu\nReceiver: Ama Mensah, +233241234567");
  });

  it("gives the rider the address, digital address, map, receiver, best time and notes", () => {
    const d = orderDelivery({
      ...base,
      delivery_digital_address: "GA-123-4567",
      delivery_lat: 5.556,
      delivery_lng: -0.1969,
      recipient_name: "Kofi Mensah",
      recipient_phone: "+233201112222",
      alt_phone: "+233551234567",
      delivery_window: "evening",
      delivery_instructions: "Blue gate",
    });
    expect(receiver(d)).toEqual({ name: "Kofi Mensah", phone: "+233201112222" });
    expect(riderText(d).split("\n")).toEqual([
      "Order KW-001050",
      "Deliver to: 12 Ring Road, Osu",
      "Digital address: GA-123-4567",
      "Map: https://www.google.com/maps/search/?api=1&query=5.556,-0.1969",
      "Receiver: Kofi Mensah, +233201112222",
      "Best time: Evening (4pm to 7pm)",
      "Other number: +233551234567",
      "Notes: Blue gate",
    ]);
  });

  it("gives the bus the station, town and receiver", () => {
    const d = orderDelivery({ ...base, delivery_kind: "station", delivery_town: "Kumasi", delivery_station: "Kejetia, VIP", delivery_address: "Kejetia, VIP, Kumasi" });
    expect(riderText(d)).toBe("Order KW-001050\nSend by: Kejetia, VIP to Kumasi\nReceiver: Ama Mensah, +233241234567");
  });

  it("says a pick-up is collected at the shop", () => {
    expect(riderText(orderDelivery({ ...base, delivery_kind: "pickup" }))).toContain("Customer collects at the shop");
  });
});
