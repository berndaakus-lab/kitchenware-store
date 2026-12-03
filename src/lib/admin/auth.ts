import "server-only";
import { cache } from "react";
import { redirect } from "next/navigation";
import { createClient } from "@/lib/supabase/server";
import { errorState, type FormState } from "@/lib/admin/form-state";

export type AdminUser = { id: string; email: string | null; name: string | null };

/**
 * The signed-in admin, or null. The role comes from public.profiles.role (readable only by the
 * user themself and admins, and not editable by users), never from token metadata.
 * Cached per request so layouts, pages and actions can all ask without extra queries.
 */
export const getAdmin = cache(async (): Promise<AdminUser | null> => {
  const supabase = await createClient();
  const { data } = await supabase.auth.getClaims();
  const claims = data?.claims;
  if (!claims) return null;

  const { data: profile } = await supabase
    .from("profiles")
    .select("role, full_name")
    .eq("id", claims.sub)
    .maybeSingle();
  if (profile?.role !== "admin") return null;

  return { id: claims.sub, email: typeof claims.email === "string" ? claims.email : null, name: profile.full_name ?? null };
});

/** For pages and layouts: send anyone who is not an admin to the login page. */
export async function requireAdmin(): Promise<AdminUser> {
  const admin = await getAdmin();
  if (!admin) redirect("/admin/login");
  return admin;
}

export const NOT_AUTHORISED: FormState = errorState("Your session has ended or this account is not an admin. Sign in again.");

/** Only follow ?next= values that stay inside the admin area. */
export function safeAdminNext(next: string | null | undefined): string {
  if (next && next.startsWith("/admin") && !next.startsWith("//") && !next.includes("\\") && next !== "/admin/login") {
    return next;
  }
  return "/admin";
}
