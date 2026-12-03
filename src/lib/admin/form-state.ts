/** Shape returned by every admin Server Action used with useActionState. */
export type FormState = {
  status: "idle" | "error" | "success";
  message?: string;
  /** Field name -> message, shown under the matching input. */
  errors?: Record<string, string>;
  /** Submitted values, so inputs keep what the admin typed after a failed save. */
  values?: Record<string, string>;
};

export const idleState: FormState = { status: "idle" };

export function errorState(message: string, errors?: Record<string, string>, values?: Record<string, string>): FormState {
  return { status: "error", message, errors, values };
}

/** FormData -> plain string record (files and non-strings ignored). */
export function formValues(formData: FormData): Record<string, string> {
  const out: Record<string, string> = {};
  for (const [key, value] of formData.entries()) {
    if (typeof value === "string") out[key] = value;
  }
  return out;
}
