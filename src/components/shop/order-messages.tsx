"use client";

import { useActionState } from "react";
import { stopMessages } from "@/app/actions/notifications";
import { buttonClass, Notice, Busy } from "@/components/ui";
import { idleState } from "@/lib/admin/form-state";

/** Tells the customer where updates go and lets them stop them. */
export function OrderMessages({ number, token, phone, stopped }: { number: string; token: string; phone: string; stopped: boolean }) {
  const [state, action, pending] = useActionState(stopMessages, idleState);

  if (stopped) {
    return <p className="text-sm text-ink-muted">Messages to {phone} are off. Contact us if you’d like them again.</p>;
  }
  return (
    <form action={action}>
      <input type="hidden" name="number" value={number} />
      <input type="hidden" name="token" value={token} />
      <p className="text-sm text-ink-muted">We send updates about this order to {phone}.</p>
      <button type="submit" disabled={pending} className={buttonClass("secondary", "mt-2")}>
        {pending ? <Busy>Stopping…</Busy> : "Stop messages to this number"}
      </button>
      {state.status === "error" ? (
        <div className="mt-3">
          <Notice kind="error">{state.message}</Notice>
        </div>
      ) : null}
    </form>
  );
}
