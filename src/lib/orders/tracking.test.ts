import { describe, expect, it } from "vitest";
import { normalizeOrderNumber, riderPhone, sceneFor, trackingHeadline, trackingSteps, type TrackedOrder } from "./tracking";

const base: TrackedOrder = {
  orderNumber: "KW-001048",
  status: "dispatched",
  placedAt: "2026-12-08T14:02:00Z",
  paidAt: "2026-12-08T14:05:00Z",
  preparedAt: "2026-12-09T09:10:00Z",
  dispatchedAt: "2026-12-10T10:40:00Z",
  deliveredAt: null,
  closedAt: null,
  zone: "Accra delivery",
  dispatchDetails: "Kwesi, 024 555 0101. Pay GH₵30 on arrival.",
  deliveryKind: "rider",
  town: null,
};

describe("sceneFor", () => {
  it("draws a scene for every status", () => {
    expect(sceneFor("pending_payment")).toBe("waiting");
    expect(sceneFor("paid")).toBe("packing");
    expect(sceneFor("processing")).toBe("packing");
    expect(sceneFor("dispatched")).toBe("riding");
    expect(sceneFor("delivered")).toBe("delivered");
    expect(sceneFor("cancelled")).toBe("closed");
    expect(sceneFor("refunded")).toBe("closed");
  });
});

describe("trackingSteps", () => {
  it("marks earlier steps done, the current one now and later ones next", () => {
    const steps = trackingSteps(base);
    expect(steps.map((s) => s.state)).toEqual(["done", "done", "done", "now", "next"]);
    expect(steps[3].at).toBe(base.dispatchedAt);
    expect(steps[4].at).toBeNull();
  });

  it("marks everything done once delivered", () => {
    const steps = trackingSteps({ ...base, status: "delivered", deliveredAt: "2026-12-10T12:00:00Z" });
    expect(steps.every((s) => s.state === "done")).toBe(true);
  });

  it("never shows a time for a step not reached", () => {
    const steps = trackingSteps({ ...base, status: "paid" });
    expect(steps.map((s) => s.state)).toEqual(["done", "now", "next", "next", "next"]);
    expect(steps[3].at).toBeNull();
  });

  it("has no steps for cancelled or refunded orders", () => {
    expect(trackingSteps({ ...base, status: "cancelled" })).toEqual([]);
    expect(trackingSteps({ ...base, status: "refunded" })).toEqual([]);
  });
});

describe("trackingHeadline", () => {
  it("has words for every status", () => {
    for (const s of ["pending_payment", "paid", "processing", "dispatched", "delivered", "cancelled", "refunded"] as const) {
      expect(trackingHeadline(s).title.length).toBeGreaterThan(0);
    }
  });
});

describe("by station and pick-up", () => {
  it("names the last steps for how the order goes", () => {
    expect(trackingSteps({ ...base, deliveryKind: "station", town: "Kumasi" }).map((s) => s.label)).toEqual([
      "Placed", "Paid", "Being prepared", "On the bus", "Delivered",
    ]);
    expect(trackingSteps({ ...base, deliveryKind: "pickup" }).map((s) => s.label).slice(3)).toEqual(["Ready to collect", "Collected"]);
  });
  it("says what to do in the headline", () => {
    expect(trackingHeadline("dispatched", "station", "Kumasi")).toEqual({
      title: "On the bus",
      text: "Your order has left our shop by bus to Kumasi. Pay the fare when you collect it.",
    });
    expect(trackingHeadline("dispatched", "pickup").title).toBe("Ready to collect");
    expect(trackingHeadline("delivered", "pickup").title).toBe("Collected");
    expect(trackingHeadline("dispatched").title).toBe("On its way");
  });
});

describe("riderPhone", () => {
  it("finds the first phone number in the delivery details", () => {
    expect(riderPhone(base.dispatchDetails)).toBe("0245550101");
    expect(riderPhone("Rider +233 24 555 0101")).toBe("+233245550101");
    expect(riderPhone("Pay GH₵30 on arrival")).toBeNull();
    expect(riderPhone(null)).toBeNull();
  });
});

describe("normalizeOrderNumber", () => {
  it("accepts the ways people type an order number", () => {
    expect(normalizeOrderNumber("KW-001048")).toBe("KW-001048");
    expect(normalizeOrderNumber(" kw 1048 ")).toBe("KW-001048");
    expect(normalizeOrderNumber("1048")).toBe("KW-001048");
    expect(normalizeOrderNumber("kw-1048")).toBe("KW-001048");
  });

  it("refuses anything else", () => {
    expect(normalizeOrderNumber("")).toBeNull();
    expect(normalizeOrderNumber("abc")).toBeNull();
    expect(normalizeOrderNumber("KW-12a")).toBeNull();
  });
});
