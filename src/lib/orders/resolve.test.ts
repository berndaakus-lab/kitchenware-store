import { beforeEach, describe, expect, it, vi } from "vitest";

vi.mock("server-only", () => ({}));

let userId: string | null = null;
vi.mock("@/lib/account/auth", () => ({ getUserId: async () => userId }));

// One order, owned by "owner". The fake honours both filters, as the database would.
const ORDER = { order_number: "KW-001001", user_id: "owner", access_token_hash: "h".repeat(64) };
vi.mock("@/lib/supabase/admin", () => ({
  createAdminClient: () => ({
    from: () => {
      const filters: [string, string][] = [];
      const query = {
        select: () => query,
        eq: (column: string, value: string) => {
          filters.push([column, value]);
          return query;
        },
        maybeSingle: async () => ({
          data: filters.every(([c, v]) => ORDER[c as keyof typeof ORDER] === v) ? ORDER : null,
          error: null,
        }),
      };
      return query;
    },
  }),
}));

import { hashToken } from "./access";
import { resolveAccessHash } from "./resolve";

const TOKEN = "t".repeat(43);

beforeEach(() => {
  userId = null;
});

describe("who may act on an order", () => {
  it("accepts a guest's secret token", async () => {
    expect(await resolveAccessHash(ORDER.order_number, TOKEN)).toBe(hashToken(TOKEN));
  });

  it("lets the signed-in owner act without a token", async () => {
    userId = "owner";
    expect(await resolveAccessHash(ORDER.order_number, "")).toBe(ORDER.access_token_hash);
  });

  it("refuses signed-out visitors and other customers who only know the number", async () => {
    expect(await resolveAccessHash(ORDER.order_number, "")).toBeNull();
    userId = "someone-else";
    expect(await resolveAccessHash(ORDER.order_number, "")).toBeNull();
  });

  it("does not fall back to the session when a bad token is sent", async () => {
    userId = "owner";
    expect(await resolveAccessHash(ORDER.order_number, "short")).toBeNull();
  });
});
