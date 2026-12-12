import type { SupabaseClient } from "@supabase/supabase-js";
import { NextResponse, type NextRequest } from "next/server";
import { decideIdle, IDLE_COOKIE, idleCookieOptions, signStamp } from "@/lib/admin/idle";
import { serverEnv } from "@/lib/env.server";
import { carryCookies, refreshSession } from "@/lib/supabase/session";

const LOGIN_PATH = "/admin/login";

const FORBIDDEN_HTML = `<!doctype html><html lang="en"><head><meta charset="utf-8">
<meta name="viewport" content="width=device-width,initial-scale=1"><meta name="robots" content="noindex">
<title>No access</title>
<style>body{font:16px/1.55 system-ui,sans-serif;background:#ffffff;color:#16181d;margin:0;padding:3rem 1.25rem}
main{max-width:34rem}h1{font-size:1.5rem;margin:0 0 .75rem}a{color:#1f3a68}</style></head>
<body><main><h1>This account can't open the admin area</h1>
<p>You're signed in, but this account isn't an admin. Ask the store owner to give you access, or <a href="/">return to the shop</a>.</p>
</main></body></html>`;

export async function proxy(request: NextRequest) {
  const { response, supabase, claims } = await refreshSession(request);
  const { pathname } = request.nextUrl;

  const inAdmin = pathname === "/admin" || pathname.startsWith("/admin/");
  if (!inAdmin || pathname === LOGIN_PATH) return response;

  // First gate for the whole admin area, including Server Action POSTs. Pages and actions check again.
  const loginUrl = new URL(LOGIN_PATH, request.url);

  if (!supabase) return NextResponse.redirect(loginUrl);

  if (!claims) {
    loginUrl.searchParams.set("next", pathname);
    return carryCookies(response, NextResponse.redirect(loginUrl));
  }

  const { data: profile } = await supabase.from("profiles").select("role").eq("id", claims.sub).maybeSingle();
  if (profile?.role !== "admin") {
    return carryCookies(
      response,
      new NextResponse(FORBIDDEN_HTML, {
        status: 403,
        headers: { "content-type": "text/html; charset=utf-8", "cache-control": "no-store" },
      }),
    );
  }

  // Idle limit: an admin who hasn't made a request for an hour is signed out. Runs for pages and
  // Server Action POSTs alike, so there is no way around it by staying on an open page.
  const secret = serverEnv().SUPABASE_SERVICE_ROLE_KEY;
  const now = Date.now();
  const idle = await decideIdle(request.cookies.get(IDLE_COOKIE)?.value, now, secret);
  if (idle.expired) return endIdleSession(request, supabase, pathname);
  if (idle.touch) response.cookies.set(IDLE_COOKIE, await signStamp(now, secret), idleCookieOptions);

  return response;
}

/** Sign the admin out here and on the server, clear their cookies, and send them to sign in again. */
async function endIdleSession(request: NextRequest, supabase: SupabaseClient, pathname: string) {
  // Ends this browser's session on Supabase too, so the old refresh token can't be used again.
  await supabase.auth.signOut({ scope: "local" });

  const loginUrl = new URL(LOGIN_PATH, request.url);
  loginUrl.searchParams.set("next", pathname);
  loginUrl.searchParams.set("reason", "idle");
  const redirect = NextResponse.redirect(loginUrl);
  // The sign-out above can't reach this response, so clear the session cookies directly.
  for (const { name } of request.cookies.getAll()) {
    if (name === IDLE_COOKIE) redirect.cookies.set(name, "", { path: idleCookieOptions.path, maxAge: 0 });
    else if (name.startsWith("sb-")) redirect.cookies.set(name, "", { path: "/", maxAge: 0 });
  }
  redirect.headers.set("cache-control", "no-store");
  return redirect;
}

// Only routes that depend on a signed-in user. Public storefront pages skip the proxy
// entirely so they can be served from cache.
export const config = {
  matcher: ["/admin/:path*", "/account/:path*", "/auth/:path*", "/login", "/signup"],
};
