import "server-only";
import { createHash } from "node:crypto";
import { headers } from "next/headers";
import { hasPublicSupabaseEnv } from "@/lib/env";
import { createAdminClient } from "@/lib/supabase/admin";

/** [attempts, per this many seconds]. Generous for people, tight for scripts. */
export const LIMITS = {
  order: [10, 600],
  payment: [20, 600],
  paymentCheck: [90, 600],
  signIn: [10, 600],
  signInVisitor: [40, 600],
  /** Per account, from anywhere: stops guessing one password from many addresses. */
  signInAccount: [20, 3600],
  adminSignInAccount: [10, 3600],
  signUp: [6, 3600],
  email: [5, 3600],
  newsletter: [5, 3600],
} as const;

export type LimitName = keyof typeof LIMITS;

const hash = (value: string) => createHash("sha256").update(value).digest("hex").slice(0, 32);

/** The visitor's network address, or "" when it can't be known. */
export async function visitor(): Promise<string> {
  try {
    const h = await headers();
    return h.get("x-forwarded-for")?.split(",")[0]?.trim() || h.get("x-real-ip") || "";
  } catch {
    return "";
  }
}

/**
 * Counts one attempt and returns false once over the limit. Counted per visitor network address,
 * or per `subject` (such as an email address) when one is given.
 *
 * Fails open: if the limiter itself breaks, customers can still shop and the error is logged.
 * The address comes from x-forwarded-for, which Vercel sets itself; behind another proxy, make sure
 * that proxy overwrites the header.
 */
export async function allow(name: LimitName, subject?: string): Promise<boolean> {
  if (!hasPublicSupabaseEnv()) return true;
  try {
    let who = subject?.trim().toLowerCase();
    who ||= await visitor();
    if (!who) return true;
    const [limit, seconds] = LIMITS[name];
    const { data, error } = await createAdminClient().rpc("hit_rate_limit", {
      p_key: `${name}:${subject ? "s" : "ip"}:${hash(who)}`,
      p_limit: limit,
      p_window_seconds: seconds,
    });
    if (error) throw new Error(error.message);
    return data !== false;
  } catch (e) {
    console.error("Rate limit check failed", e instanceof Error ? e.message : e);
    return true;
  }
}
