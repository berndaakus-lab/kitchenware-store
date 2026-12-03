import { describe, expect, it } from "vitest";
import { deliveryFeeMinor } from "./delivery";

describe("deliveryFeeMinor", () => {
  const local = { feeMinor: 150_000, freeOverMinor: 5_000_000 };
  it("charges the fee below the threshold, nothing at or above it", () => {
    expect(deliveryFeeMinor(local, 4_999_999)).toBe(150_000);
    expect(deliveryFeeMinor(local, 5_000_000)).toBe(0);
    expect(deliveryFeeMinor(local, 9_000_000)).toBe(0);
  });
  it("always charges when the zone has no threshold", () => {
    expect(deliveryFeeMinor({ feeMinor: 350_000, freeOverMinor: null }, 99_000_000)).toBe(350_000);
    expect(deliveryFeeMinor({ feeMinor: 0, freeOverMinor: null }, 100)).toBe(0);
  });
});
