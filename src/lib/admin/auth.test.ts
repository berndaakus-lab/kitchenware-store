import { describe, expect, it, vi } from "vitest";

// auth.ts imports server-only modules; stub them so the pure helper can be tested.
vi.mock("server-only", () => ({}));
vi.mock("next/navigation", () => ({ redirect: vi.fn() }));
vi.mock("@/lib/supabase/server", () => ({ createClient: vi.fn() }));

import { safeAdminNext } from "./auth";

describe("safeAdminNext", () => {
  it("keeps paths inside the admin area", () => {
    expect(safeAdminNext("/admin/products?status=draft")).toBe("/admin/products?status=draft");
  });
  it("falls back to /admin for anything else", () => {
    for (const bad of [null, undefined, "", "/", "/account", "https://evil.example", "//evil.example", "/admin\\evil", "/admin/login"]) {
      expect(safeAdminNext(bad)).toBe("/admin");
    }
  });
});
