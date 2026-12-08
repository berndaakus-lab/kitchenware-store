import "server-only";
import { hasPublicSupabaseEnv } from "@/lib/env";
import { createAdminClient } from "@/lib/supabase/admin";

/**
 * Cancels orders left unpaid for three days. Returns how many. A failure is logged and reported as
 * null so it never stops messages from going out.
 */
export async function expireUnpaidOrders(): Promise<number | null> {
  if (!hasPublicSupabaseEnv()) return 0;
  const { data, error } = await createAdminClient().rpc("expire_unpaid_orders");
  if (error) {
    console.error("expire_unpaid_orders failed", error.message);
    return null;
  }
  return Number(data ?? 0);
}
