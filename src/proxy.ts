import { NextResponse, type NextRequest } from "next/server";
import { carryCookies, refreshSession } from "@/lib/supabase/session";

const LOGIN_PATH = "/admin/login";

const FORBIDDEN_HTML = `<!doctype html><html lang="en"><head><meta charset="utf-8">
<meta name="viewport" content="width=device-width,initial-scale=1"><meta name="robots" content="noindex">
<title>No access</title>
<style>body{font:16px/1.55 system-ui,sans-serif;background:#e9eae4;color:#22262a;margin:0;padding:3rem 1.25rem}
main{max-width:34rem}h1{font-size:1.5rem;margin:0 0 .75rem}a{color:#2f5d50}</style></head>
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

  return response;
}

// Only routes that depend on a signed-in user. Public storefront pages skip the proxy
// entirely so they can be served from cache.
export const config = {
  matcher: ["/admin/:path*", "/account/:path*", "/auth/:path*", "/login", "/signup"],
};
