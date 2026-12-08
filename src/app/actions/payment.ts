"use server";

import { randomBytes } from "node:crypto";
import { redirect } from "next/navigation";
import { errorState } from "@/lib/admin/form-state";
import { siteConfig } from "@/config/site";
import { hasPublicSupabaseEnv } from "@/lib/env";
import { looksLikeOrderAccess, looksLikeOrderNumber } from "@/lib/orders/access";
import { resolveAccessHash } from "@/lib/orders/resolve";
import { applyTransaction, type PaymentOutcome } from "@/lib/payments/process";
import type { PayFormState, VerifyResult } from "@/lib/payments/state";
import { allow } from "@/lib/rate-limit";
import { initializeTransaction, PaystackError, paystackSecret, verifyTransaction } from "@/lib/paystack/client";
import { createAdminClient } from "@/lib/supabase/admin";

const UNAVAILABLE = "Online payment isn't available right now. Please try again shortly, or contact us to pay another way.";
const GENERIC = "We couldn't start your payment. Nothing has been charged. Please try again.";

/** Paystack needs an email address; guests who gave only a phone number get a stable placeholder. */
function payerEmail(email: string | null, orderNumber: string): string {
  if (email) return email;
  let host = "example.com";
  try {
    const h = new URL(siteConfig.url).hostname;
    if (h.includes(".")) host = h;
  } catch {
    // keep the default
  }
  return `${orderNumber.toLowerCase()}@${host}`;
}

/** An empty token means the request comes from the account pages, where the session proves ownership. */
const wellFormed = (number: string, token: string) =>
  token ? looksLikeOrderAccess(number, token) : looksLikeOrderNumber(number);

/**
 * "Pay now" on the order page. The browser sends only the order number and, for a guest, its secret
 * token; the amount always comes from the order in the database, never from the request.
 */
export async function startPayment(_prev: PayFormState, formData: FormData): Promise<PayFormState> {
  const number = String(formData.get("number") ?? "");
  const token = String(formData.get("token") ?? "");
  if (!wellFormed(number, token)) return errorState("We couldn't find that order.");
  if (!hasPublicSupabaseEnv() || !paystackSecret()) return errorState(UNAVAILABLE);

  if (!(await allow("payment"))) return errorState("Too many attempts. Please wait a few minutes, then try again.");

  const orderPath = token ? `/orders/${number}?t=${token}` : `/account/orders/${number}`;
  // Letters, digits and dashes only: valid for Paystack and unguessable.
  const reference = `${number}-${randomBytes(6).toString("hex")}`;

  let authorizationUrl: string;
  try {
    const hash = await resolveAccessHash(number, token);
    if (!hash) return errorState("We couldn't find that order.");
    const db = createAdminClient();
    const { data, error } = await db.rpc("begin_payment", {
      p_order_number: number,
      p_token_hash: hash,
      p_reference: reference,
    });
    if (error) {
      if (error.message === "ORDER_NOT_FOUND") return errorState("We couldn't find that order.");
      if (error.message === "ITEM_UNAVAILABLE" || error.message === "INSUFFICIENT_STOCK") {
        // Checked before anything is charged: the item sold out after the order was placed.
        const name = error.details || "An item in your order";
        const left = Number(error.hint);
        return errorState(
          error.message === "INSUFFICIENT_STOCK" && left > 0
            ? `Sorry, we only have ${left} of ${name} left, so we can't take payment for this order as it stands. Nothing has been charged. Please get in touch and we'll sort it out.`
            : `Sorry, ${name} is no longer available, so we can't take payment for this order as it stands. Nothing has been charged. Please get in touch and we'll sort it out.`,
        );
      }
      if (error.message === "NOT_PAYABLE") {
        // Already paid, cancelled or being handled: the order page shows the real state.
        redirect(orderPath);
      }
      console.error("begin_payment failed", error.message);
      return errorState(GENERIC);
    }
    const row = (data as { out_amount_minor: number; out_currency: string; out_email: string | null }[] | null)?.[0];
    if (!row) throw new Error("begin_payment returned nothing");

    try {
      const init = await initializeTransaction({
        email: payerEmail(row.out_email, number),
        amountMinor: row.out_amount_minor,
        currency: row.out_currency,
        reference,
        callbackUrl: `${siteConfig.url}${orderPath}${token ? "&" : "?"}payment=return`,
        metadata: { order_number: number },
      });
      authorizationUrl = init.authorizationUrl;
    } catch (e) {
      console.error("Paystack initialize failed", e instanceof Error ? e.message : e);
      // Close the attempt we just opened so it doesn't linger as pending.
      await db.rpc("fail_payment", { p_reference: reference, p_status: "failed", p_gateway_response: "Could not start checkout", p_raw: null });
      return errorState(GENERIC);
    }
  } catch (e) {
    // redirect() throws to navigate; let that through.
    if (e instanceof Error && (e as { digest?: string }).digest?.startsWith("NEXT_REDIRECT")) throw e;
    console.error("startPayment failed", e instanceof Error ? e.message : e);
    return errorState(GENERIC);
  }

  redirect(authorizationUrl);
}

/**
 * Called by the order page when the customer comes back from Paystack (and while it waits). Asks
 * Paystack directly what happened, so it works even if the webhook is late, and is safe to repeat.
 */
export async function verifyPayment(number: string, token: string): Promise<VerifyResult> {
  if (typeof number !== "string" || typeof token !== "string" || !wellFormed(number, token)) return "unavailable";
  if (!hasPublicSupabaseEnv() || !paystackSecret()) return "unavailable";
  // Over the limit, don't ask Paystack again yet; the webhook still records the payment.
  if (!(await allow("paymentCheck"))) return "pending";

  try {
    const hash = await resolveAccessHash(number, token);
    if (!hash) return "unavailable";
    const { data, error } = await createAdminClient().rpc("unfinished_payment_references", {
      p_order_number: number,
      p_token_hash: hash,
    });
    if (error) throw new Error(error.message);
    const references = (data as string[] | null) ?? [];
    if (references.length === 0) return "unavailable"; // nothing waiting: the order is already settled or never started

    // Newest first. An attempt Paystack never heard of (checkout failed to start) is skipped; a payment that
    // went through wins over everything else, even an older attempt that failed.
    const rank: Record<PaymentOutcome, number> = { paid: 4, flagged: 3, pending: 2, failed: 1, unknown: 0 };
    let best: PaymentOutcome = "unknown";
    let unreachable = false;
    for (const reference of references) {
      let outcome: PaymentOutcome;
      try {
        outcome = await applyTransaction(await verifyTransaction(reference));
      } catch (e) {
        if (e instanceof PaystackError && e.notFound) continue;
        unreachable = true;
        continue;
      }
      if (rank[outcome] > rank[best]) best = outcome;
      if (best === "paid") break;
    }
    if (best === "unknown") return unreachable ? "pending" : "unavailable";
    return best;
  } catch (e) {
    console.error("verifyPayment failed", e instanceof Error ? e.message : e);
    return "pending"; // couldn't confirm yet; the page tries again and the webhook is the backstop
  }
}
