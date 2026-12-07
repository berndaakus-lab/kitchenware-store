import type { FormState } from "@/lib/admin/form-state";

/** Result of the "Pay now" action. Lives outside the "use server" file, which may only export functions. */
export type PayFormState = FormState;

export const idlePayState: PayFormState = { status: "idle" };

/** What the return page learned about a payment. */
export type VerifyResult = "paid" | "flagged" | "failed" | "pending" | "unavailable";
