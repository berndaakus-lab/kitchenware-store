import { describe, expect, it } from "vitest";
import { orderSearchFilter, orderStepIndex, parseOrderView } from "./orders";

describe("orderStepIndex", () => {
  it("places each everyday status on the path", () => {
    expect(orderStepIndex("pending_payment")).toBe(0);
    expect(orderStepIndex("paid")).toBe(1);
    expect(orderStepIndex("processing")).toBe(2);
    expect(orderStepIndex("dispatched")).toBe(3);
    expect(orderStepIndex("delivered")).toBe(4);
  });
  it("keeps cancelled and refunded orders off the path", () => {
    expect(orderStepIndex("cancelled")).toBe(-1);
    expect(orderStepIndex("refunded")).toBe(-1);
  });
});

describe("orderSearchFilter", () => {
  it("searches number and name", () => {
    expect(orderSearchFilter("Ada")).toBe("order_number.ilike.*Ada*,customer_name.ilike.*Ada*");
  });

  it("matches a locally typed phone number against the international form", () => {
    expect(orderSearchFilter("024 123 4567")).toContain("customer_phone.ilike.*241234567*");
  });

  it("removes characters that would change the filter's meaning", () => {
    const f = orderSearchFilter('x),status.eq.paid,(customer_name.ilike.*"')!;
    expect(f.split(",")).toHaveLength(2);
    expect(f).not.toMatch(/[()"]/);
  });

  it("is null when there is nothing to search for", () => {
    expect(orderSearchFilter("   ")).toBeNull();
    expect(orderSearchFilter("(),%")).toBeNull();
  });
});

describe("parseOrderView", () => {
  it("defaults to the orders waiting to be prepared", () => {
    expect(parseOrderView("")).toBe("fulfil");
    expect(parseOrderView("toString")).toBe("fulfil");
    expect(parseOrderView("closed")).toBe("closed");
  });
});
