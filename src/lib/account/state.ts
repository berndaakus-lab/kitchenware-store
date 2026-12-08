import type { FormState } from "@/lib/admin/form-state";

/** unconfirmedEmail is set when sign-in failed only because the address isn't confirmed yet. */
export type AccountState = FormState & { unconfirmedEmail?: string };

export const idleAccountState: AccountState = { status: "idle" };
