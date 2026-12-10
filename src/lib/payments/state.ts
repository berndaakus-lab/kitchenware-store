import type { FormState } from "@/lib/admin/form-state";

/** Result of the "Pay now" action. Lives outside the "use server" file, which may only export functions. */
export type PayFormState = FormState;

export const idlePayState: PayFormState = { status: "idle" };

/** What the return page learned about a payment. */
export type VerifyResult = "paid" | "flagged" | "failed" | "pending" | "unavailable";

/** Result of sending a Mobile Money prompt. */
export type MomoStartResult =
  | { status: "error"; message: string }
  | {
      status: "sent";
      reference: string;
      /** Paystack wants the one-time code from an SMS before it sends the prompt. */
      needsCode: boolean;
      /** Paystack's own instruction for the customer, when it gives one. */
      message: string | null;
    };

/**
 * Where a Mobile Money payment stands. "code" means Paystack is waiting for the SMS code;
 * "unavailable" means there's nothing left to wait for, so the page should show the order's real state.
 */
export type MomoCheckResult = {
  status: "paid" | "flagged" | "failed" | "pending" | "code" | "unavailable";
  message?: string | null;
};

/** Result of sending the SMS code. */
export type MomoCodeResult = { status: "ok" } | { status: "error"; message: string };
