"use client";

import { useActionState, useState } from "react";
import { idleState } from "@/lib/admin/form-state";
import { buttonClass, describedBy, Field, inputClass, Notice, Busy } from "@/components/ui";
import { signIn } from "./actions";

export function LoginForm({ next }: { next: string }) {
  const [state, action, pending] = useActionState(signIn, idleState);
  const errors = state.errors ?? {};
  const [show, setShow] = useState(false);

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
        <div className="relative">
          <input
            id="password"
            name="password"
            type={show ? "text" : "password"}
            autoComplete="current-password"
            required
            className={`${inputClass} pr-16`}
            {...describedBy("password", errors.password)}
          />
          <button
            type="button"
            onClick={() => setShow((v) => !v)}
            aria-pressed={show}
            className="absolute inset-y-0 right-0 flex min-w-14 items-center justify-center px-3 text-sm font-medium text-enamel"
          >
            {show ? "Hide" : "Show"}
            <span className="sr-only"> password</span>
          </button>
        </div>
      </Field>

      <button type="submit" disabled={pending} className={buttonClass("primary", "w-full")}>
        {pending ? <Busy>Signing in…</Busy> : "Sign in"}
      </button>
    </form>
  );
}
