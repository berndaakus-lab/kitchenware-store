import type { NextRequest } from "next/server";
import { refreshSession } from "@/lib/supabase/session";

export function proxy(request: NextRequest) {
  return refreshSession(request);
}

// Only routes that depend on a signed-in user. Public storefront pages skip the proxy
// entirely so they can be served from cache.
export const config = {
  matcher: ["/admin/:path*", "/account/:path*", "/auth/:path*", "/login", "/signup"],
};
