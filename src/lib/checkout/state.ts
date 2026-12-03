import type { FormState } from "@/lib/admin/form-state";
import type { OrderIssue } from "./validation";

/** Result of the place-order action. Lives outside the "use server" file, which may only export functions. */
export type OrderFormState = FormState & { issues?: OrderIssue[] };

export const idleOrderState: OrderFormState = { status: "idle" };
