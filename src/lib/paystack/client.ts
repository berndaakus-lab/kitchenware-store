import "server-only";
import { createHmac, timingSafeEqual } from "node:crypto";

const API = "https://api.paystack.co";
const TIMEOUT_MS = 15_000;

/** The slice of a Paystack transaction we act on. Everything else stays in `raw`. */
export type PaystackTransaction = {
  id: number | null;
  reference: string;
  status: string; // success | failed | abandoned | ongoing | pending | ...
  amount: number; // minor units
  currency: string;
  gatewayResponse: string | null;
  raw: unknown;
};

export class PaystackError extends Error {
  /**
   * notFound: Paystack has no record of the reference (the payment never started there).
   * uncertain: Paystack couldn't be reached or failed on its side, so we don't know whether the
   * request took effect. Never treat that as a refusal.
   */
  constructor(message: string, readonly notFound = false, readonly uncertain = false) {
    super(message);
  }
}

/** The secret key, or null when payments aren't configured (the order page then says so calmly). */
export function paystackSecret(): string | null {
  const key = process.env.PAYSTACK_SECRET_KEY?.trim();
  return key ? key : null;
}

async function call(path: string, init: RequestInit & { secret: string }): Promise<unknown> {
  const { secret, ...rest } = init;
  let res: Response;
  try {
    res = await fetch(`${API}${path}`, {
      ...rest,
      cache: "no-store",
      signal: AbortSignal.timeout(TIMEOUT_MS),
      headers: { Authorization: `Bearer ${secret}`, "Content-Type": "application/json", ...rest.headers },
    });
  } catch {
    throw new PaystackError("Could not reach Paystack", false, true);
  }
  const body = (await res.json().catch(() => null)) as { status?: boolean; message?: string; data?: unknown } | null;
  if (!res.ok || !body || body.status !== true) {
    throw new PaystackError(
      body?.message ? `Paystack: ${body.message}` : `Paystack returned ${res.status}`,
      res.status === 404,
      res.status >= 500 || (!body && !res.ok),
    );
  }
  return body.data;
}

/** Where a direct (Mobile Money) charge stands, as Paystack's charge endpoints report it. */
export type ChargeState = {
  /** success | failed | send_otp | pay_offline | pending | ongoing | ... */
  status: string;
  /** What Paystack suggests telling the customer, such as "Please complete authorization on your phone". */
  displayText: string | null;
  gatewayResponse: string | null;
};

function toChargeState(data: unknown): ChargeState {
  const d = (data ?? {}) as Record<string, unknown>;
  const text = (v: unknown) => (typeof v === "string" && v.trim() ? v.trim() : null);
  return {
    status: typeof d.status === "string" ? d.status : "unknown",
    displayText: text(d.display_text) ?? text(d.message),
    gatewayResponse: text(d.gateway_response),
  };
}

/**
 * Charge a Mobile Money wallet directly: Paystack sends an approval prompt to the customer's phone.
 * Calling it again with the same reference can never charge twice; Paystack refuses the duplicate.
 */
export async function chargeMobileMoney(input: {
  email: string;
  amountMinor: number;
  currency: string;
  reference: string;
  phone: string;
  provider: string;
  metadata: Record<string, unknown>;
}): Promise<ChargeState> {
  const secret = paystackSecret();
  if (!secret) throw new PaystackError("Paystack is not configured");
  const data = await call("/charge", {
    method: "POST",
    secret,
    body: JSON.stringify({
      email: input.email,
      amount: input.amountMinor,
      currency: input.currency,
      reference: input.reference,
      mobile_money: { phone: input.phone, provider: input.provider },
      metadata: input.metadata,
    }),
  });
  return toChargeState(data);
}

/** Send the one-time code the customer received by SMS, when Paystack asks for one before the prompt. */
export async function submitChargeOtp(reference: string, otp: string): Promise<ChargeState> {
  const secret = paystackSecret();
  if (!secret) throw new PaystackError("Paystack is not configured");
  const data = await call("/charge/submit_otp", { method: "POST", secret, body: JSON.stringify({ otp, reference }) });
  return toChargeState(data);
}

/** Where a charge stands now, including whether Paystack is waiting for a code. */
export async function checkCharge(reference: string): Promise<ChargeState> {
  const secret = paystackSecret();
  if (!secret) throw new PaystackError("Paystack is not configured");
  const data = await call(`/charge/${encodeURIComponent(reference)}`, { method: "GET", secret });
  return toChargeState(data);
}

export async function initializeTransaction(input: {
  email: string;
  amountMinor: number;
  currency: string;
  reference: string;
  callbackUrl: string;
  metadata: Record<string, unknown>;
}): Promise<{ authorizationUrl: string }> {
  const secret = paystackSecret();
  if (!secret) throw new PaystackError("Paystack is not configured");
  const data = (await call("/transaction/initialize", {
    method: "POST",
    secret,
    body: JSON.stringify({
      email: input.email,
      amount: input.amountMinor,
      currency: input.currency,
      reference: input.reference,
      callback_url: input.callbackUrl,
      metadata: input.metadata,
    }),
  })) as { authorization_url?: string } | null;

  const url = data?.authorization_url;
  // Only ever send the customer to Paystack's own checkout.
  if (!url || !/^https:\/\/checkout\.paystack\.com\//.test(url)) throw new PaystackError("Paystack returned no checkout address");
  return { authorizationUrl: url };
}

export function toTransaction(data: unknown): PaystackTransaction | null {
  const d = data as Record<string, unknown> | null;
  if (!d || typeof d.reference !== "string" || typeof d.status !== "string") return null;
  if (typeof d.amount !== "number" || typeof d.currency !== "string") return null;
  return {
    id: typeof d.id === "number" ? d.id : null,
    reference: d.reference,
    status: d.status,
    amount: d.amount,
    currency: d.currency,
    gatewayResponse: typeof d.gateway_response === "string" ? d.gateway_response : null,
    raw: data,
  };
}

/** Ask Paystack what really happened to a payment. Never trust the browser's say-so. */
export async function verifyTransaction(reference: string): Promise<PaystackTransaction> {
  const secret = paystackSecret();
  if (!secret) throw new PaystackError("Paystack is not configured");
  const data = await call(`/transaction/verify/${encodeURIComponent(reference)}`, { method: "GET", secret });
  const tx = toTransaction(data);
  if (!tx) throw new PaystackError("Paystack returned an unexpected response");
  return tx;
}

/** Paystack signs the raw request body with HMAC-SHA512 using the secret key. */
export function isValidSignature(rawBody: string, signature: string | null, secret: string): boolean {
  if (!signature) return false;
  const expected = createHmac("sha512", secret).update(rawBody).digest();
  let given: Buffer;
  try {
    given = Buffer.from(signature, "hex");
  } catch {
    return false;
  }
  return given.length === expected.length && timingSafeEqual(given, expected);
}
