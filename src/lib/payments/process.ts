import "server-only";
import { revalidateTag } from "next/cache";
import { sendNotificationsSoon } from "@/lib/notifications/send";
import type { PaystackTransaction } from "@/lib/paystack/client";
import { createAdminClient } from "@/lib/supabase/admin";

export type PaymentOutcome =
  | "paid" // the order is paid (now, or already was)
  | "flagged" // money arrived but something needs the owner (amount mismatch, duplicate, cancelled order)
  | "failed" // the attempt failed or was abandoned; the order can be paid again
  | "pending" // Paystack has not finished yet
  | "unknown"; // no payment with this reference

type ConfirmRow = { out_result: string; out_stock_changed: boolean };

/**
 * Apply what Paystack says about a payment to our records. The one place that does it, shared by
 * the webhook and the return page, so both paths behave identically. Safe to call repeatedly: the
 * database functions are idempotent.
 */
export async function applyTransaction(tx: PaystackTransaction): Promise<PaymentOutcome> {
  const db = createAdminClient();

  if (tx.status === "success") {
    const { data, error } = await db.rpc("confirm_payment", {
      p_reference: tx.reference,
      p_amount_minor: tx.amount,
      p_currency: tx.currency,
      p_transaction_id: tx.id === null ? null : String(tx.id),
      p_gateway_response: tx.gatewayResponse,
      p_raw: tx.raw,
    });
    if (error) throw new Error(`confirm_payment failed: ${error.message}`);
    const row = (data as ConfirmRow[] | null)?.[0];
    if (!row) throw new Error("confirm_payment returned nothing");

    if (row.out_stock_changed) {
      // Stock changed, so the cached catalogue (availability, "only 2 left") is stale. Marks it stale
      // immediately; works from both the webhook (a route handler) and the return page (a server action).
      revalidateTag("catalogue", { expire: 0 });
    }
    // The payment (or the problem with it) has queued messages for the customer or the owner.
    sendNotificationsSoon();
    switch (row.out_result) {
      case "confirmed":
      case "already_confirmed":
        return "paid";
      case "unknown_reference":
        return "unknown";
      default:
        return "flagged";
    }
  }

  if (tx.status === "failed" || tx.status === "abandoned") {
    const { error } = await db.rpc("fail_payment", {
      p_reference: tx.reference,
      p_status: tx.status,
      p_gateway_response: tx.gatewayResponse,
      p_raw: tx.raw,
    });
    if (error) throw new Error(`fail_payment failed: ${error.message}`);
    return "failed";
  }

  return "pending"; // ongoing, pending, queued, ...
}
