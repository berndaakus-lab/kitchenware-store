"use server";

import { randomBytes } from "node:crypto";
import { redirect } from "next/navigation";
import { errorState } from "@/lib/admin/form-state";
import { siteConfig } from "@/config/site";
import { hasPublicSupabaseEnv } from "@/lib/env";
import { looksLikeOrderAccess, looksLikeOrderNumber } from "@/lib/orders/access";
import { resolveAccessHash } from "@/lib/orders/resolve";
import { isMomoNetwork, localMomoNumber, MIN_APPROVAL_SECONDS, MOMO_CURRENCY } from "@/lib/payments/momo";
import { applyTransaction, type PaymentOutcome } from "@/lib/payments/process";
import type { MomoCheckResult, MomoCodeResult, MomoStartResult, PayFormState, VerifyResult } from "@/lib/payments/state";
import { allow } from "@/lib/rate-limit";
import {
  chargeMobileMoney,
  checkCharge,
  initializeTransaction,
  PaystackError,
  paystackSecret,
  submitChargeOtp,
  verifyTransaction,
  type ChargeState,
} from "@/lib/paystack/client";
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

const pathFor = (number: string, token: string) => (token ? `/orders/${number}?t=${token}` : `/account/orders/${number}`);

/** Letters, digits and dashes only: valid for Paystack and unguessable. */
const newReference = (number: string) => `${number}-${randomBytes(6).toString("hex")}`;

type Opened =
  | { ok: true; db: ReturnType<typeof createAdminClient>; row: { out_amount_minor: number; out_currency: string; out_email: string | null } }
  | { ok: false; message: string };

/**
 * Proves the caller may pay for the order, checks the stock, and records a new pending payment
 * attempt under `reference`, with the amount taken from the order in the database. Shared by the
 * Paystack page and Mobile Money, so both check exactly the same things before anything is charged.
 * Redirects to the order page when the order can no longer be paid.
 */
async function openAttempt(number: string, token: string, reference: string): Promise<Opened> {
  const hash = await resolveAccessHash(number, token);
  if (!hash) return { ok: false, message: "We couldn't find that order." };
  const db = createAdminClient();
  const { data, error } = await db.rpc("begin_payment", {
    p_order_number: number,
    p_token_hash: hash,
    p_reference: reference,
  });
  if (error) {
    if (error.message === "ORDER_NOT_FOUND") return { ok: false, message: "We couldn't find that order." };
    if (error.message === "ITEM_UNAVAILABLE" || error.message === "INSUFFICIENT_STOCK") {
      // Checked before anything is charged: the item sold out after the order was placed.
      const name = error.details || "An item in your order";
      const left = Number(error.hint);
      return {
        ok: false,
        message:
          error.message === "INSUFFICIENT_STOCK" && left > 0
            ? `Sorry, we only have ${left} of ${name} left, so we can't take payment for this order as it stands. Nothing has been charged. Please get in touch and we'll sort it out.`
            : `Sorry, ${name} is no longer available, so we can't take payment for this order as it stands. Nothing has been charged. Please get in touch and we'll sort it out.`,
      };
    }
    if (error.message === "NOT_PAYABLE") {
      // Already paid, cancelled or being handled: the order page shows the real state.
      redirect(pathFor(number, token));
    }
    console.error("begin_payment failed", error.message);
    return { ok: false, message: GENERIC };
  }
  const row = (data as { out_amount_minor: number; out_currency: string; out_email: string | null }[] | null)?.[0];
  if (!row) throw new Error("begin_payment returned nothing");
  return { ok: true, db, row };
}

const isRedirect = (e: unknown) => e instanceof Error && Boolean((e as { digest?: string }).digest?.startsWith("NEXT_REDIRECT"));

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

  const orderPath = pathFor(number, token);
  const reference = newReference(number);

  let authorizationUrl: string;
  try {
    const opened = await openAttempt(number, token, reference);
    if (!opened.ok) return errorState(opened.message);
    const { db, row } = opened;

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
    if (isRedirect(e)) throw e;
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

// --- Mobile Money, paid on this site -----------------------------------------------------------
//
// The customer gives their MoMo number; Paystack sends an approval prompt to that phone and the page
// waits for it. Sometimes Paystack first wants a one-time code the customer gets by SMS. The order,
// the amount, the stock check and how a payment is confirmed are exactly as for the Paystack page:
// the same attempt record, the same confirm/fail functions, and the webhook as the backstop.

/** Paystack's reason, cut to a readable length, without its "Paystack:" prefix. */
const reasonOf = (e: unknown) =>
  (e instanceof Error ? e.message : "").replace(/^Paystack:\s*/, "").slice(0, 200) || "the payment service refused it";

/** True when `reference` is an unsettled payment attempt on an order the caller may act on. */
async function ownsAttempt(number: string, token: string, reference: string): Promise<boolean> {
  const hash = await resolveAccessHash(number, token);
  if (!hash) return false;
  const { data, error } = await createAdminClient().rpc("unfinished_payment_references", {
    p_order_number: number,
    p_token_hash: hash,
  });
  if (error) throw new Error(error.message);
  const references = (data as string[] | null) ?? [];
  // Not among the unsettled ones: it went through already, or it isn't this order's at all.
  // Either way there's nothing to wait for, and the order page shows the real state.
  return references.includes(reference);
}

const looksLikeReference = (number: string, reference: string) =>
  typeof reference === "string" && new RegExp(`^${number}-[0-9a-f]{12}$`).test(reference);

/** Send the approval prompt to the customer's phone. The amount comes from the order, never from here. */
export async function startMomoPayment(number: string, token: string, phone: string, network: string): Promise<MomoStartResult> {
  const fail = (message: string): MomoStartResult => ({ status: "error", message });
  if (typeof number !== "string" || typeof token !== "string" || !wellFormed(number, token)) return fail("We couldn't find that order.");
  const local = typeof phone === "string" ? localMomoNumber(phone) : null;
  if (!local) return fail("Enter the 10-digit Mobile Money number, such as 024 123 4567.");
  if (!isMomoNetwork(network)) return fail("Choose your Mobile Money network.");
  if (!hasPublicSupabaseEnv() || !paystackSecret()) return fail(UNAVAILABLE);
  if (!(await allow("payment"))) return fail("Too many attempts. Please wait a few minutes, then try again.");

  const reference = newReference(number);
  try {
    const opened = await openAttempt(number, token, reference);
    if (!opened.ok) return fail(opened.message);
    const { db, row } = opened;

    const close = (why: string) =>
      db.rpc("fail_payment", { p_reference: reference, p_status: "failed", p_gateway_response: why.slice(0, 200), p_raw: null });

    if (row.out_currency !== MOMO_CURRENCY) {
      await close("Mobile Money needs cedis");
      return fail("Mobile Money is only for payments in cedis. Please use “Pay with card or another method”.");
    }

    const charge = () =>
      chargeMobileMoney({
        email: payerEmail(row.out_email, number),
        amountMinor: row.out_amount_minor,
        currency: row.out_currency,
        reference,
        phone: local,
        provider: network,
        metadata: { order_number: number },
      });

    let result: ChargeState;
    try {
      try {
        result = await charge();
      } catch (e) {
        if (!(e instanceof PaystackError && e.uncertain)) throw e;
        // One retry with the same reference: Paystack can't charge twice for it.
        result = await charge();
      }
    } catch (e) {
      // The first try did reach Paystack: the charge exists, so wait for it.
      if (e instanceof PaystackError && /duplicate/i.test(e.message)) {
        return { status: "sent", reference, needsCode: false, message: null };
      }
      // Still can't tell whether the charge exists. Keep the attempt open and let the page check;
      // failing it here could hide a payment the customer approves a moment later.
      if (e instanceof PaystackError && e.uncertain) {
        console.error("Mobile Money charge uncertain", e.message);
        return { status: "sent", reference, needsCode: false, message: null };
      }
      console.error("Mobile Money charge refused", e instanceof Error ? e.message : e);
      const why = reasonOf(e);
      await close(why);
      return fail(`We couldn't send the payment prompt: ${why}. Nothing has been charged. Check the number and network, then try again.`);
    }

    if (result.status === "failed") {
      const why = result.gatewayResponse ?? result.displayText ?? "the payment service refused it";
      await close(why);
      return fail(`We couldn't send the payment prompt: ${why}. Nothing has been charged. Check the number and network, then try again.`);
    }
    if (result.status === "success") {
      // Rare, but possible: confirm straight away instead of waiting.
      await applyTransaction(await verifyTransaction(reference)).catch(() => undefined);
    }
    return { status: "sent", reference, needsCode: result.status === "send_otp", message: result.displayText };
  } catch (e) {
    if (isRedirect(e)) throw e;
    console.error("startMomoPayment failed", e instanceof Error ? e.message : e);
    return fail(GENERIC);
  }
}

/** Send the one-time code from the SMS; Paystack then sends the approval prompt. */
export async function submitMomoCode(number: string, token: string, reference: string, code: string): Promise<MomoCodeResult> {
  const fail = (message: string): MomoCodeResult => ({ status: "error", message });
  if (typeof number !== "string" || typeof token !== "string" || !wellFormed(number, token) || !looksLikeReference(number, reference)) {
    return fail("We couldn't find that payment.");
  }
  const otp = typeof code === "string" ? code.replace(/\s/g, "") : "";
  if (!/^\d{4,8}$/.test(otp)) return fail("Enter the code from the SMS: 4 to 8 digits.");
  if (!hasPublicSupabaseEnv() || !paystackSecret()) return fail(UNAVAILABLE);
  if (!(await allow("payment"))) return fail("Too many attempts. Please wait a few minutes, then try again.");

  try {
    const owns = await ownsAttempt(number, token, reference);
    // Already settled, or not this caller's: either way there's no code to send.
    if (!owns) return fail("This payment isn’t waiting for a code. Refresh the page to see your order.");
    const result = await submitChargeOtp(reference, otp);
    if (result.status === "failed") return fail(`That didn't work: ${result.gatewayResponse ?? result.displayText ?? "the code was refused"}. Check the code and try again.`);
    return { status: "ok" };
  } catch (e) {
    if (e instanceof PaystackError && e.uncertain) return fail("We couldn't reach the payment service. Please try the code again.");
    console.error("submitMomoCode failed", e instanceof Error ? e.message : e);
    return fail(`That code didn't work: ${reasonOf(e)}. Check it and try again.`);
  }
}

/**
 * Where a Mobile Money payment stands; the page calls this while it waits. `waitedSeconds` is how long
 * the customer has had the prompt. A "failed" before MIN_APPROVAL_SECONDS is not believed yet, because
 * networks sometimes report failure while the prompt is still on the phone. Safe to repeat.
 */
export async function checkMomoPayment(number: string, token: string, reference: string, waitedSeconds: number): Promise<MomoCheckResult> {
  if (typeof number !== "string" || typeof token !== "string" || !wellFormed(number, token) || !looksLikeReference(number, reference)) {
    return { status: "unavailable" };
  }
  if (!hasPublicSupabaseEnv() || !paystackSecret()) return { status: "unavailable" };
  // Over the limit, don't ask Paystack again yet; the webhook still records the payment.
  if (!(await allow("paymentCheck"))) return { status: "pending" };
  const waited = Number.isFinite(waitedSeconds) ? Math.max(0, waitedSeconds) : 0;

  try {
    const owns = await ownsAttempt(number, token, reference);
    if (!owns) return { status: "unavailable" };

    let charge: ChargeState;
    try {
      charge = await checkCharge(reference);
    } catch (e) {
      if (e instanceof PaystackError && e.notFound) {
        // Paystack never got the charge (the start lost contact). Give it a moment, then let the customer retry.
        if (waited < 45) return { status: "pending" };
        await createAdminClient().rpc("fail_payment", {
          p_reference: reference,
          p_status: "failed",
          p_gateway_response: "The payment prompt was never sent",
          p_raw: null,
        });
        return { status: "failed", message: "The payment prompt was never sent, and nothing has been charged." };
      }
      return { status: "pending" }; // couldn't reach Paystack; try again shortly
    }

    if (charge.status === "send_otp") return { status: "code", message: charge.displayText };
    if (charge.status === "failed" && waited < MIN_APPROVAL_SECONDS) return { status: "pending", message: charge.displayText };

    if (charge.status === "success" || charge.status === "failed") {
      // Settle it from Paystack's transaction record, exactly as the Paystack page and the webhook do.
      const outcome = await applyTransaction(await verifyTransaction(reference));
      if (outcome === "paid" || outcome === "flagged" || outcome === "pending") return { status: outcome };
      if (outcome === "failed") return { status: "failed", message: charge.gatewayResponse ?? charge.displayText };
      return { status: "unavailable" };
    }
    return { status: "pending", message: charge.displayText };
  } catch (e) {
    console.error("checkMomoPayment failed", e instanceof Error ? e.message : e);
    return { status: "pending" };
  }
}
