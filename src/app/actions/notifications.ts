"use server";

import { refresh } from "next/cache";
import { errorState, type FormState } from "@/lib/admin/form-state";
import { hasPublicSupabaseEnv } from "@/lib/env";
import { resolveAccessHash } from "@/lib/orders/resolve";
import { createAdminClient } from "@/lib/supabase/admin";

const FAILED = "We couldn't turn messages off just now. Please try again, or contact us.";

/** "Stop messages" on the order page. Proof of access is the same as for paying: link token or session. */
export async function stopMessages(_prev: FormState, formData: FormData): Promise<FormState> {
  const number = String(formData.get("number") ?? "");
  const token = String(formData.get("token") ?? "");
  if (!hasPublicSupabaseEnv()) return errorState(FAILED);

  try {
    const hash = await resolveAccessHash(number, token);
    if (!hash) return errorState(FAILED);
    const { data, error } = await createAdminClient().rpc("stop_order_messages", {
      p_order_number: number,
      p_token_hash: hash,
    });
    if (error) throw new Error(error.message);
    if (!data) return errorState(FAILED);
  } catch (e) {
    console.error("stopMessages failed", e instanceof Error ? e.message : e);
    return errorState(FAILED);
  }
  refresh();
  return { status: "success", message: "Messages to this number are off." };
}
