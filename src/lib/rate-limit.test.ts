import { beforeEach, describe, expect, it, vi } from "vitest";

vi.mock("server-only", () => ({}));
vi.mock("@/lib/env", () => ({ hasPublicSupabaseEnv: () => true }));

let address: string | null = "203.0.113.7";
vi.mock("next/headers", () => ({
  headers: async () => new Headers(address ? { "x-forwarded-for": `${address}, 10.0.0.1` } : {}),
}));

const rpc = vi.fn();
vi.mock("@/lib/supabase/admin", () => ({ createAdminClient: () => ({ rpc }) }));

import { allow } from "./rate-limit";

beforeEach(() => {
  address = "203.0.113.7";
  rpc.mockReset().mockResolvedValue({ data: true, error: null });
  vi.spyOn(console, "error").mockImplementation(() => {});
});

describe("allow", () => {
  it("counts by a hash of the visitor's address, never the address itself", async () => {
    expect(await allow("order")).toBe(true);
    const [name, args] = rpc.mock.calls[0];
    expect(name).toBe("hit_rate_limit");
    expect(args).toMatchObject({ p_limit: 10, p_window_seconds: 600 });
    expect(args.p_key).toMatch(/^order:ip:[0-9a-f]{32}$/);
    expect(args.p_key).not.toContain("203.0.113.7");
  });

  it("counts an email address the same however it is typed", async () => {
    await allow("email", "Ama@Example.com ");
    await allow("email", "ama@example.com");
    expect(rpc.mock.calls[0][1].p_key).toBe(rpc.mock.calls[1][1].p_key);
  });

  it("refuses once the database says the limit is passed", async () => {
    rpc.mockResolvedValue({ data: false, error: null });
    expect(await allow("signIn")).toBe(false);
  });

  it("lets people through if the limiter itself fails or the address is unknown", async () => {
    rpc.mockResolvedValue({ data: null, error: { message: "function does not exist" } });
    expect(await allow("order")).toBe(true);
    address = null;
    expect(await allow("order")).toBe(true);
  });
});
