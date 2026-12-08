import { connection } from "next/server";
import { createClient } from "@supabase/supabase-js";
import { hasPublicSupabaseEnv, publicEnv } from "@/lib/env";

/** For an uptime monitor: 200 when the site can read its database, 503 when it can't. */
export async function GET(): Promise<Response> {
  await connection();
  const down = () => Response.json({ ok: false }, { status: 503, headers: { "Cache-Control": "no-store" } });
  if (!hasPublicSupabaseEnv()) return down();
  try {
    const env = publicEnv();
    const { error } = await createClient(env.NEXT_PUBLIC_SUPABASE_URL, env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY, { auth: { persistSession: false } })
      .from("categories")
      .select("id")
      .limit(1)
      .abortSignal(AbortSignal.timeout(5000));
    if (error) throw new Error(error.message);
    return Response.json({ ok: true }, { headers: { "Cache-Control": "no-store" } });
  } catch (e) {
    console.error("Health check failed", e instanceof Error ? e.message : e);
    return down();
  }
}
