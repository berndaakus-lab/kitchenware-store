"use client";

import { useActionState } from "react";
import { idleState } from "@/lib/admin/form-state";
import { buttonClass, describedBy, Field, inputClass, Notice } from "@/components/admin/ui";
import { signIn } from "./actions";

export function LoginForm({ next }: { next: string }) {
  const [state, action, pending] = useActionState(signIn, idleState);
  const errors = state.errors ?? {};

  return (
    <form action={action} className="flex flex-col gap-5" noValidate>
      <input type="hidden" name="next" value={next} />
      {state.status === "error" && state.message ? <Notice kind="error">{state.message}</Notice> : null}

      <Field label="Email" name="email" error={errors.email}>
        <input
          id="email"
          name="email"
          type="email"
          autoComplete="username"
          inputMode="email"
          defaultValue={state.values?.email ?? ""}
          required
          className={inputClass}
          {...describedBy("email", errors.email)}
        />
      </Field>

      <Field label="Password" name="password" error={errors.password}>
        <input
          id="password"
          name="password"
          type="password"
          autoComplete="current-password"
          required
          className={inputClass}
          {...describedBy("password", errors.password)}
        />
      </Field>

      <button type="submit" disabled={pending} className={buttonClass("primary")}>
        {pending ? "Signing in…" : "Sign in"}
      </button>
    </form>
  );
}
