import "server-only";
import { errorState, type FormState } from "@/lib/admin/form-state";

type PgError = { code?: string; message?: string; details?: string } | null;

/**
 * Turn a Supabase/Postgres error into a form state an admin can act on.
 * `uniqueFields` maps a constraint-name fragment to the form field to highlight.
 */
export function dbErrorState(
  error: PgError,
  values: Record<string, string>,
  uniqueFields: Record<string, { field: string; message: string }> = {},
): FormState {
  if (error?.code === "23505") {
    const haystack = `${error.message ?? ""} ${error.details ?? ""}`;
    for (const [fragment, { field, message }] of Object.entries(uniqueFields)) {
      if (haystack.includes(fragment)) return errorState(message, { [field]: message }, values);
    }
    return errorState("That value is already used by another record.", undefined, values);
  }
  if (error?.code === "42501") {
    return errorState("You don't have permission to do that. Sign in again as an admin.", undefined, values);
  }
  console.error("Admin database error", error);
  return errorState("Couldn't save your changes. Try again in a moment.", undefined, values);
}
