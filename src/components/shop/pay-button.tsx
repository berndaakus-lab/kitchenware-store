"use client";

import { useActionState } from "react";
import { startPayment } from "@/app/actions/payment";
import { buttonClass, Busy } from "@/components/ui";
import { formatMoney } from "@/lib/money";
import { idlePayState } from "@/lib/payments/state";

/** Sends the customer to Paystack. The amount is never sent from here: the server reads it from the order. */
export function PayButton({ number, token, totalMinor, retry = false }: { number: string; token: string; totalMinor: number; retry?: boolean }) {
  const [state, action, pending] = useActionState(startPayment, idlePayState);

  return (
    <form action={action}>
      <input type="hidden" name="number" value={number} />
      <input type="hidden" name="token" value={token} />
      <button type="submit" disabled={pending} className={buttonClass("primary", "w-full sm:w-auto sm:min-w-56")}>
        {pending ? <Busy>Taking you to Paystack…</Busy> : retry ? `Try again · ${formatMoney(totalMinor)}` : `Pay ${formatMoney(totalMinor)}`}
      </button>
      <p className="mt-2 text-sm text-ink-muted">You’ll pay on Paystack’s secure page, using any method it offers for your country.</p>
      {state.status === "error" ? (
        <p role="alert" className="fade-up mt-3 text-sm font-medium text-pepper">
          {state.message}
        </p>
      ) : null}
    </form>
  );
}
