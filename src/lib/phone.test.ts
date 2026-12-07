import { describe, expect, it } from "vitest";
import { normalizePhone } from "./phone";

describe("normalizePhone (Ghana by default)", () => {
  it.each([
    ["024 123 4567", "+233241234567"],
    ["0241234567", "+233241234567"],
    ["+233 24 123 4567", "+233241234567"],
    ["+233 (24) 123-4567", "+233241234567"],
    ["233241234567", "+233241234567"],
    ["241234567", "+233241234567"],
    ["00233241234567", "+233241234567"],
    ["+44 20 7946 0958", "+442079460958"],
  ])("accepts %s", (input, expected) => {
    expect(normalizePhone(input)).toBe(expected);
  });

  it.each(["", "   ", "abc", "02412", "+0123456789", "0241234567890123456", "024123x567", "++233241234567"])(
    "rejects %j",
    (input) => {
      expect(normalizePhone(input)).toBeNull();
    },
  );

  it("uses the configured country code for local numbers", () => {
    expect(normalizePhone("0801 234 5678", "234")).toBe("+2348012345678");
    expect(normalizePhone("2348012345678", "234")).toBe("+2348012345678");
  });
});
