import { describe, expect, it } from "vitest";
import { detectNetwork, isMomoNetwork, localMomoNumber, spacedNumber } from "./momo";

describe("localMomoNumber", () => {
  it("accepts the ways people write a Ghana number", () => {
    expect(localMomoNumber("0241234567")).toBe("0241234567");
    expect(localMomoNumber("024 123 4567")).toBe("0241234567");
    expect(localMomoNumber("024-123-4567")).toBe("0241234567");
    expect(localMomoNumber("+233241234567")).toBe("0241234567");
    expect(localMomoNumber("233 24 123 4567")).toBe("0241234567");
    expect(localMomoNumber("241234567")).toBe("0241234567");
  });

  it("refuses anything that isn't a Ghana mobile number", () => {
    expect(localMomoNumber("")).toBeNull();
    expect(localMomoNumber("024123456")).toBeNull(); // too short
    expect(localMomoNumber("02412345678")).toBeNull(); // too long
    expect(localMomoNumber("+2348012345678")).toBeNull(); // Nigeria
    expect(localMomoNumber("0302123456")).toBeNull(); // landline-style
    expect(localMomoNumber("02412x4567")).toBeNull();
  });
});

describe("detectNetwork", () => {
  it("tells the network from the first three digits", () => {
    expect(detectNetwork("0241234567")).toBe("mtn");
    expect(detectNetwork("0551234567")).toBe("mtn");
    expect(detectNetwork("+233591234567")).toBe("mtn");
    expect(detectNetwork("0201234567")).toBe("vod");
    expect(detectNetwork("0501234567")).toBe("vod");
    expect(detectNetwork("0271234567")).toBe("atl");
    expect(detectNetwork("0571234567")).toBe("atl");
  });

  it("leaves the choice to the customer when it can't tell", () => {
    expect(detectNetwork("0231234567")).toBeNull();
    expect(detectNetwork("not a number")).toBeNull();
  });
});

it("knows Paystack's provider codes and spaces a number for reading", () => {
  expect(isMomoNetwork("mtn")).toBe(true);
  expect(isMomoNetwork("tgo")).toBe(false);
  expect(spacedNumber("0241234567")).toBe("024 123 4567");
});
