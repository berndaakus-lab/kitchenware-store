"use server";

import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { IDLE_COOKIE, idleCookieOptions } from "@/lib/admin/idle";
import { createClient } from "@/lib/supabase/server";

export async function signOut() {
  const supabase = await createClient();
  await supabase.auth.signOut();
  (await cookies()).set(IDLE_COOKIE, "", { path: idleCookieOptions.path, maxAge: 0 });
  redirect("/admin/login");
}
