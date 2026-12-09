import { describe, expect, it } from "vitest";
import { NAV_GROUPS, TAB_ITEMS, isCurrent } from "./nav-config";

describe("isCurrent", () => {
  it("matches Overview only on /admin itself", () => {
    expect(isCurrent("/admin", "/admin")).toBe(true);
    expect(isCurrent("/admin/orders", "/admin")).toBe(false);
  });

  it("matches a section and everything under it", () => {
    expect(isCurrent("/admin/orders", "/admin/orders")).toBe(true);
    expect(isCurrent("/admin/orders/abc-123", "/admin/orders")).toBe(true);
    expect(isCurrent("/admin/homepage/collections/new", "/admin/homepage")).toBe(true);
  });

  it("does not match a section that only shares a prefix", () => {
    expect(isCurrent("/admin/products-old", "/admin/products")).toBe(false);
    expect(isCurrent("/admin/customers", "/admin/categories")).toBe(false);
  });
});

describe("nav config", () => {
  const hrefs = NAV_GROUPS.flatMap((g) => g.items.map((i) => i.href));

  it("lists every section once", () => {
    expect(new Set(hrefs).size).toBe(hrefs.length);
    expect(hrefs).toHaveLength(8);
  });

  it("uses only links that are in the sidebar for the phone tab bar", () => {
    for (const tab of TAB_ITEMS) expect(hrefs).toContain(tab.href);
  });
});
