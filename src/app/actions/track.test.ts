import { beforeEach, describe, expect, it, vi } from "vitest";

vi.mock("server-only", () => ({}));
vi.mock("@/lib/env", () => ({ hasPublicSupabaseEnv: () => true }));
const allow = vi.hoisted(() => vi.fn(async () => true));
vi.mock("@/lib/rate-limit", () => ({ allow }));
const rpc = vi.fn();
vi.mock("@/lib/supabase/admin", () => ({ createAdminClient: () => ({ rpc }) }));

import { trackOrder } from "./track";

const form = (orderNumber: string, phone: string) => {
  const f = new FormData();
  f.set("orderNumber", orderNumber);
  f.set("phone", phone);
  return f;
};
const idle = { status: "idle" } as const;
const row = {
  order_number: "KW-001048",
  status: "dispatched",
  placed_at: "2026-12-08T14:02:00Z",
  paid_at: "2026-12-08T14:05:00Z",
  prepared_at: "2026-12-09T09:10:00Z",
  dispatched_at: "2026-12-10T10:40:00Z",
  delivered_at: null,
  closed_at: null,
  delivery_zone_name: "Accra delivery",
  dispatch_details: "Kwesi, 024 555 0101",
};

beforeEach(() => {
  allow.mockReset().mockResolvedValue(true);
  rpc.mockReset().mockResolvedValue({ data: [row], error: null });
  vi.spyOn(console, "error").mockImplementation(() => {});
});

describe("trackOrder", () => {
  it("looks the order up with a tidied number and the phone in international form", async () => {
    const r = await trackOrder(idle, form("kw 1048", "024 123 4567"));
    expect(rpc).toHaveBeenCalledWith("track_order", { p_order_number: "KW-001048", p_phone: "+233241234567" });
    expect(r.status).toBe("found");
    expect(r.order).toMatchObject({ orderNumber: "KW-001048", status: "dispatched", zone: "Accra delivery", dispatchDetails: "Kwesi, 024 555 0101" });
  });

  it("checks the fields before asking the database", async () => {
    const r = await trackOrder(idle, form("abc", "x"));
    expect(r.errors).toMatchObject({ orderNumber: expect.any(String), phone: expect.any(String) });
    expect(rpc).not.toHaveBeenCalled();
    expect(allow).not.toHaveBeenCalled();
  });

  it("stops when the visitor has looked up too many times", async () => {
    allow.mockResolvedValue(false);
    const r = await trackOrder(idle, form("KW-001048", "0241234567"));
    expect(r.message).toMatch(/a lot of lookups/);
    expect(rpc).not.toHaveBeenCalled();
  });

  it("gives one answer for a wrong number and a wrong phone", async () => {
    rpc.mockResolvedValue({ data: [], error: null });
    const r = await trackOrder(idle, form("KW-001048", "0200000000"));
    expect(r.status).toBe("error");
    expect(r.message).toMatch(/couldn't find an order/);
    expect(r.order).toBeUndefined();
  });

  it("says so when the lookup fails", async () => {
    rpc.mockResolvedValue({ data: null, error: { code: "x", message: "boom" } });
    expect((await trackOrder(idle, form("KW-001048", "0241234567"))).message).toMatch(/went wrong/);
  });
});
