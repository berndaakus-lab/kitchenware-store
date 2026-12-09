"use client";

import { useActionState } from "react";
import { subscribeNewsletter } from "@/app/actions/newsletter";
import { idleState } from "@/lib/admin/form-state";
import { SuccessMark } from "./success-mark";
import { Busy } from "@/components/ui";

export function NewsletterForm() {
  const [state, action, pending] = useActionState(subscribeNewsletter, idleState);
  const error = state.errors?.email ?? (state.status === "error" ? state.message : undefined);

  if (state.status === "success") {
    return (
      <p role="status" className="fade-up flex items-center gap-3 text-base font-medium">
        <SuccessMark />
        {state.message}
      </p>
    );
  }

  return (
    <form action={action} noValidate className="max-w-md">
      <label htmlFor="newsletter-email" className="text-sm font-medium">
        Email address
      </label>
      <div className="mt-1.5 flex gap-2">
        <input
          id="newsletter-email"
          name="email"
          type="email"
          inputMode="email"
          autoComplete="email"
          required
          defaultValue={state.values?.email}
          aria-invalid={error ? true : undefined}
          aria-describedby={error ? "newsletter-error" : undefined}
          className="min-h-11 w-full rounded-button border border-line-strong bg-paper px-3 text-base"
        />
        <button
          type="submit"
          disabled={pending}
          className="btn-motion min-h-11 shrink-0 btn-face-primary rounded-button bg-enamel px-4 text-sm font-semibold text-on-enamel hover:bg-enamel-strong disabled:opacity-60"
        >
          {pending ? <Busy>Joining</Busy> : "Join the list"}
        </button>
      </div>
      {/* Honeypot: hidden from people and assistive tech, bots tend to fill it. */}
      <div aria-hidden="true" className="absolute -left-[9999px] h-0 w-0 overflow-hidden">
        <label>
          Leave this empty
          <input type="text" name="website" tabIndex={-1} autoComplete="off" />
        </label>
      </div>
      {error ? (
        <p id="newsletter-error" role="alert" className="mt-1.5 text-sm text-pepper">
          {error}
        </p>
      ) : null}
    </form>
  );
}
