import { createServerClient } from "@supabase/ssr";
import { NextResponse, type NextRequest } from "next/server";
import { hasPublicSupabaseEnv, publicEnv } from "@/lib/env";

/**
 * Refreshes the Supabase session cookie. Called from proxy.ts.
 * Returns the response to continue with, plus the Supabase client and verified token claims
 * so the proxy can make a routing decision (for example, the admin gate).
 * Refreshing a session is not authorisation: pages, Server Actions and RLS each check access themselves.
 */
export async function refreshSession(request: NextRequest) {
  let response = NextResponse.next({ request });

  // Lets the app run before Supabase keys exist (fresh clone, preview without env).
  if (!hasPublicSupabaseEnv()) return { response, supabase: null, claims: null };

  const env = publicEnv();
  const supabase = createServerClient(env.NEXT_PUBLIC_SUPABASE_URL, env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY, {
    cookies: {
      getAll() {
        return request.cookies.getAll();
      },
      setAll(cookiesToSet, headers) {
        cookiesToSet.forEach(({ name, value }) => request.cookies.set(name, value));
        response = NextResponse.next({ request });
        cookiesToSet.forEach(({ name, value, options }) => response.cookies.set(name, value, options));
        // Stops a CDN caching a response that carries a fresh session cookie.
        Object.entries(headers ?? {}).forEach(([key, value]) => response.headers.set(key, value));
      },
    },
  });

  // Must run before any response is produced so a refreshed token can be written.
  const { data } = await supabase.auth.getClaims();
  return { response, supabase, claims: data?.claims ?? null };
}

/** Copy refreshed session cookies onto a different response (a redirect or a 403). */
export function carryCookies(from: NextResponse, to: NextResponse): NextResponse {
  from.cookies.getAll().forEach((cookie) => to.cookies.set(cookie));
  return to;
}
