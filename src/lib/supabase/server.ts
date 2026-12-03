import "server-only";
import { createServerClient } from "@supabase/ssr";
import { cookies } from "next/headers";
import { publicEnv } from "@/lib/env";

/**
 * Server client for Server Components, Server Actions and Route Handlers.
 * Runs as the signed-in user, so RLS applies. Reads cookies, so it is request-time data:
 * call it inside a <Suspense> boundary or a Server Action, never inside `use cache`.
 */
export async function createClient() {
  // Read cookies first: that marks this render as request-time, so a build without env vars
  // stops here instead of failing while it tries to prerender admin pages.
  const cookieStore = await cookies();
  const env = publicEnv();

  return createServerClient(env.NEXT_PUBLIC_SUPABASE_URL, env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY, {
    cookies: {
      getAll() {
        return cookieStore.getAll();
      },
      setAll(cookiesToSet) {
        try {
          cookiesToSet.forEach(({ name, value, options }) => cookieStore.set(name, value, options));
        } catch {
          // Called from a Server Component, which cannot set cookies. The proxy refreshes sessions.
        }
      },
    },
  });
}
