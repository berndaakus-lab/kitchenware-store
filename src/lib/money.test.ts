import { describe, expect, it } from "vitest";
import { formatMoney, toMajorString, toMinor } from "./money";

describe("money", () => {
  it("formats minor units for display", () => {
    expect(formatMoney(2_450_000, "NGN", "en-NG")).toMatch(/24,500\.00/);
    expect(formatMoney(50, "USD", "en-US")).toBe("$0.50");
  });

  it("rejects fractional minor units so prices can never drift", () => {
    expect(() => formatMoney(10.5, "NGN", "en-NG")).toThrow();
  });

  it("converts admin-entered amounts to integer minor units without float error", () => {
    expect(toMinor(24_500.5, "NGN", "en-NG")).toBe(2_450_050);
    expect(toMinor(0.29, "USD", "en-US")).toBe(29);
    expect(toMinor(19.99, "USD", "en-US")).toBe(1999);
  });

  it("round-trips through an editable string", () => {
    expect(toMajorString(2_450_050, "NGN", "en-NG")).toBe("24500.50");
    expect(toMinor(Number(toMajorString(1999, "USD", "en-US")), "USD", "en-US")).toBe(1999);
  });

  it("rejects negative or non-finite amounts", () => {
    expect(() => toMinor(-1)).toThrow();
    expect(() => toMinor(Number.NaN)).toThrow();
  });
});
