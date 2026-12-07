import { applyTransaction } from "@/lib/payments/process";
import { isValidSignature, paystackSecret, toTransaction } from "@/lib/paystack/client";
import { createAdminClient } from "@/lib/supabase/admin";

/**
 * Paystack webhook. The signature is checked on the raw body before anything is parsed or stored,
 * and each distinct event is recorded once (replays are acknowledged and ignored). The money
 * logic itself lives in the idempotent confirm_payment database function, so a replay could not
 * change anything even if the bookkeeping here failed.
 *
 * Responds 200 for anything valid (even events we don't use) so Paystack stops retrying, and 5xx
 * only when processing failed, so Paystack tries again.
 */
export async function POST(request: Request): Promise<Response> {
  const secret = paystackSecret();
  if (!secret) return new Response("Not configured", { status: 503 });

  const raw = await request.text();
  if (!isValidSignature(raw, request.headers.get("x-paystack-signature"), secret)) {
    return new Response("Invalid signature", { status: 401 });
  }

  let body: { event?: unknown; data?: Record<string, unknown> };
  try {
    body = JSON.parse(raw);
  } catch {
    return new Response("Bad request", { status: 400 });
  }
  const event = typeof body.event === "string" ? body.event : "";
  const data = body.data ?? {};
  if (event !== "charge.success") return new Response("Ignored", { status: 200 });

  const key = `${event}:${String(data.id ?? data.reference ?? "")}`;
  if (key.endsWith(":")) return new Response("Bad request", { status: 400 });

  try {
    const db = createAdminClient();
    const { error: insertError } = await db
      .from("webhook_events")
      .insert({ provider: "paystack", event_key: key, event_type: event, payload: body });

    if (insertError) {
      if (insertError.code !== "23505") throw new Error(insertError.message);
      // Seen before. If it was fully processed there is nothing left to do.
      const { data: seen, error } = await db
        .from("webhook_events")
        .select("processed_at")
        .eq("provider", "paystack")
        .eq("event_key", key)
        .maybeSingle();
      if (error) throw new Error(error.message);
      if (seen?.processed_at) return new Response("Already processed", { status: 200 });
      // Seen but never finished (an earlier attempt failed): fall through and finish it.
    }

    const tx = toTransaction(data);
    if (!tx) return new Response("Bad request", { status: 400 });
    await applyTransaction(tx);

    const { error: doneError } = await db
      .from("webhook_events")
      .update({ processed_at: new Date().toISOString() })
      .eq("provider", "paystack")
      .eq("event_key", key);
    if (doneError) throw new Error(doneError.message);

    return new Response("OK", { status: 200 });
  } catch (e) {
    console.error("Paystack webhook failed", e instanceof Error ? e.message : e);
    return new Response("Processing failed", { status: 500 });
  }
}
