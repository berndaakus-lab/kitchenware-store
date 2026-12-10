import "server-only";
import { cache } from "react";
import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { hasPublicSupabaseEnv } from "@/lib/env";
import { createClient } from "@/lib/supabase/server";

/*
 * Read the session only from pages the proxy matches (/account, /login, /signup, /auth) and from
 * Server Actions. Elsewhere an expired token would be refreshed with nowhere to save the new cookie,
 * which can sign the customer out.
 */
const getClaims = cache(async () => {
  // Reading cookies first keeps these pages from being prerendered as "signed out".
  await cookies();
  if (!hasPublicSupabaseEnv()) return null;
  const supabase = await createClient();
  const { data } = await supabase.auth.getClaims();
  return data?.claims ?? null;
});

/** The signed-in user's id, verified from the token, or null. */
export async function getUserId(): Promise<string | null> {
  return (await getClaims())?.sub ?? null;
}

export type Customer = { id: string; email: string | null; name: string | null; phone: string | null; isAdmin: boolean };

export const getCustomer = cache(async (): Promise<Customer | null> => {
  const claims = await getClaims();
  if (!claims) return null;
  const supabase = await createClient();
  const { data: profile } = await supabase.from("profiles").select("full_name, phone, role").eq("id", claims.sub).maybeSingle();
  return {
    id: claims.sub,
    email: typeof claims.email === "string" ? claims.email : null,
    name: profile?.full_name ?? null,
    phone: profile?.phone ?? null,
    isAdmin: profile?.role === "admin",
  };
});

/** For account pages: send anyone signed out to sign in, then bring them back. */
export async function requireCustomer(next: string): Promise<Customer> {
  const customer = await getCustomer();
  if (!customer) redirect(`/login?next=${encodeURIComponent(next)}`);
  return customer;
}
