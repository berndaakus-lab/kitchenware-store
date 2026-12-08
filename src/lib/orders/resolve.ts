import "server-only";
import { getUserId } from "@/lib/account/auth";
import { createAdminClient } from "@/lib/supabase/admin";
import { hashToken, looksLikeOrderAccess, looksLikeOrderNumber } from "./access";

/**
 * Proves the caller may act on an order and returns the hash the payment functions need, or null.
 * A guest proves it with the secret token from their link. With no token, a signed-in customer
 * proves it by owning the order. The hash never leaves the server.
 */
export async function resolveAccessHash(number: string, token: string): Promise<string | null> {
  if (token) return looksLikeOrderAccess(number, token) ? hashToken(token) : null;
  if (!looksLikeOrderNumber(number)) return null;

  const userId = await getUserId();
  if (!userId) return null;
  const { data, error } = await createAdminClient()
    .from("orders")
    .select("access_token_hash")
    .eq("order_number", number)
    .eq("user_id", userId)
    .maybeSingle();
  if (error) throw new Error(`order lookup failed: ${error.message}`);
  return data?.access_token_hash ?? null;
}
