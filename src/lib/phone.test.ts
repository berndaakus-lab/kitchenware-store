import { describe, expect, it } from "vitest";
import { normalizePhone } from "./phone";

describe("normalizePhone", () => {
  it.each([
    ["0801 234 5678", "+2348012345678"],
    ["08012345678", "+2348012345678"],
    ["+234 801 234 5678", "+2348012345678"],
    ["+234 (801) 234-5678", "+2348012345678"],
    ["2348012345678", "+2348012345678"],
    ["8012345678", "+2348012345678"],
    ["002348012345678", "+2348012345678"],
    ["+44 20 7946 0958", "+442079460958"],
  ])("accepts %s", (input, expected) => {
    expect(normalizePhone(input)).toBe(expected);
  });

  it.each(["", "   ", "abc", "080123", "+0123456789", "0801234567890123456", "08012x45678", "++2348012345678"])(
    "rejects %j",
    (input) => {
      expect(normalizePhone(input)).toBeNull();
    },
  );

  it("uses the configured country code for local numbers", () => {
    expect(normalizePhone("0244 123 456", "233")).toBe("+233244123456");
  });
});
