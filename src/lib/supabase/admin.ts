import "server-only";
import { createClient } from "@supabase/supabase-js";
import { publicEnv } from "@/lib/env";
import { serverEnv } from "@/lib/env.server";

/**
 * Service-role client. BYPASSES Row Level Security.
 *
 * Allowed uses: order creation, reading one order for the person who proved they own it (secret link or
 * verified session), Paystack webhook and verification, notification sending, and deleting a signed-in
 * customer's own account (the id always comes from their verified session, never from the request).
 * Never import this from a client component, and never pass its results to the browser without
 * choosing exactly which fields to return. Anything an admin does through the UI should use the
 * normal server client so RLS stays in force.
 */
export function createAdminClient() {
  return createClient(publicEnv().NEXT_PUBLIC_SUPABASE_URL, serverEnv().SUPABASE_SERVICE_ROLE_KEY, {
    auth: { persistSession: false, autoRefreshToken: false },
  });
}
