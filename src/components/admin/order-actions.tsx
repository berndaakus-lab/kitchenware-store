"use client";

import { useActionState } from "react";
import { changeOrderStatus, markOrderPaid, saveOrderNotes } from "@/app/admin/(panel)/orders/actions";
import { buttonClass, describedBy, Field, inputClass, Notice } from "@/components/ui";
import { idleState } from "@/lib/admin/form-state";
import { ACTION_LABEL, isDestructive, nextStatuses } from "@/lib/admin/orders";
import type { OrderStatus } from "@/lib/orders/status";

const DETAILS_HINT = "The customer sees this: rider or courier, their number, and the delivery fee to pay.";

/** The next steps for an order. Everyday steps are one tap; cancelling and refunding are tucked away and confirmed. */
export function OrderActions({
  id,
  status,
  paymentStatus,
  dispatchDetails,
  canMarkPaid = false,
}: {
  id: string;
  status: OrderStatus;
  paymentStatus: string;
  dispatchDetails: string | null;
  /** Unpaid, with a payment Paystack reported for the wrong amount. */
  canMarkPaid?: boolean;
}) {
  const [state, action, pending] = useActionState(changeOrderStatus, idleState);
  const [paidState, paidAction, paidPending] = useActionState(markOrderPaid, idleState);
  const next = nextStatuses(status, paymentStatus);
  const forward = next.filter((s) => !isDestructive(s));
  const destructive = next.filter(isDestructive);
  const paid = paymentStatus === "paid";
  const notSentYet = status === "paid" || status === "processing" || status === "pending_payment";

  return (
    <div className="flex flex-col gap-4">
      <div aria-live="polite" className="empty:hidden">
        {state.status === "success" ? <Notice kind="success">{state.message}</Notice> : null}
        {state.status === "error" ? <Notice kind="error">{state.message}</Notice> : null}
        {paidState.status === "success" ? <Notice kind="success">{paidState.message}</Notice> : null}
        {paidState.status === "error" ? <Notice kind="error">{paidState.message}</Notice> : null}
      </div>

      {canMarkPaid ? (
        <details>
          <summary className={`${buttonClass("primary", "w-full")} cursor-pointer list-none [&::-webkit-details-marker]:hidden`}>
            Mark as paid
          </summary>
          <form action={paidAction} className="fade-up mt-3 flex flex-col gap-3 rounded-md border border-line-strong bg-surface p-4">
            <input type="hidden" name="id" value={id} />
            <p className="text-sm">
              Paystack reported a different amount from the order total. Only do this after you have checked in Paystack that the
              customer really paid. Stock is taken and the customer is told their payment arrived.
            </p>
            <Field label="What you checked" name="paid-note" error={paidState.errors?.note}>
              <textarea id="paid-note" name="note" rows={2} maxLength={500} required defaultValue={paidState.values?.note ?? ""} className={inputClass} {...describedBy("paid-note", paidState.errors?.note)} />
            </Field>
            <button type="submit" disabled={paidPending} className={buttonClass("primary")}>
              Yes, mark as paid
            </button>
          </form>
        </details>
      ) : null}

      {next.length === 0 ? <p className="text-sm text-ink-muted">Nothing more to do on this order.</p> : null}

      {forward
        .filter((s) => s !== "dispatched")
        .map((to) => (
          <form key={to} action={action}>
            <input type="hidden" name="id" value={id} />
            <input type="hidden" name="to" value={to} />
            <button type="submit" disabled={pending} className={buttonClass("primary", "w-full")}>
              {ACTION_LABEL[to]}
            </button>
          </form>
        ))}

      {forward.includes("dispatched") ? (
        <form action={action} className="flex flex-col gap-3 rounded-2xl bg-surface p-4">
          <input type="hidden" name="id" value={id} />
          <input type="hidden" name="to" value="dispatched" />
          <Field label="Delivery details (optional)" name="dispatch_details" hint={DETAILS_HINT}>
            <textarea id="dispatch_details" name="dispatch_details" rows={3} maxLength={500} defaultValue={dispatchDetails ?? ""} className={inputClass} {...describedBy("dispatch_details", undefined, "hint")} />
          </Field>
          <button type="submit" disabled={pending} className={buttonClass(forward.includes("processing") ? "secondary" : "primary")}>
            {ACTION_LABEL.dispatched}
          </button>
        </form>
      ) : null}

      {destructive.map((to) => (
        <details key={to}>
          <summary className={`${buttonClass("danger", "w-full")} cursor-pointer list-none [&::-webkit-details-marker]:hidden`}>
            {ACTION_LABEL[to]}
          </summary>
          <form action={action} className="fade-up mt-3 flex flex-col gap-3 rounded-md border border-pepper bg-surface p-4">
            <input type="hidden" name="id" value={id} />
            <input type="hidden" name="to" value={to} />
            <p className="text-sm">
              {to === "refunded"
                ? "This only records the refund. Send the money back in Paystack first."
                : paid
                  ? "This order has been paid. Cancelling does not send money back: refund it in Paystack."
                  : "The customer will no longer be able to pay for this order."}
            </p>
            <Field label={paid ? "Reason" : "Reason (optional)"} name={`note-${to}`} error={state.values?.to === to ? state.errors?.note : undefined}>
              <textarea id={`note-${to}`} name="note" rows={2} maxLength={500} required={paid} className={inputClass} />
            </Field>
            {paid ? (
              <label className="flex min-h-11 items-center gap-3 text-sm">
                <input type="checkbox" name="restock" defaultChecked={notSentYet} className="size-4 accent-enamel" />
                Put the items back in stock
              </label>
            ) : null}
            <button type="submit" disabled={pending} className={buttonClass("danger")}>
              Yes, {ACTION_LABEL[to]!.toLowerCase()}
            </button>
          </form>
        </details>
      ))}
    </div>
  );
}

export function OrderNotesForm({
  id,
  adminNote,
  dispatchDetails,
  needsAttention,
}: {
  id: string;
  adminNote: string | null;
  dispatchDetails: string | null;
  needsAttention: boolean;
}) {
  const [state, action, pending] = useActionState(saveOrderNotes, idleState);
  return (
    <form action={action} className="flex max-w-xl flex-col gap-4">
      <input type="hidden" name="id" value={id} />
      <div aria-live="polite" className="empty:hidden">
        {state.status === "success" ? <Notice kind="success">{state.message}</Notice> : null}
        {state.status === "error" ? <Notice kind="error">{state.message}</Notice> : null}
      </div>
      <Field label="Delivery details" name="notes-dispatch" hint={DETAILS_HINT}>
        <textarea key={dispatchDetails ?? ""} id="notes-dispatch" name="dispatch_details" rows={2} maxLength={500} defaultValue={state.values?.dispatch_details ?? dispatchDetails ?? ""} className={inputClass} {...describedBy("notes-dispatch", undefined, "hint")} />
      </Field>
      <Field label="Private note" name="admin_note" hint="Only you see this.">
        <textarea key={adminNote ?? ""} id="admin_note" name="admin_note" rows={4} maxLength={2000} defaultValue={state.values?.admin_note ?? adminNote ?? ""} className={inputClass} {...describedBy("admin_note", undefined, "hint")} />
      </Field>
      {needsAttention ? (
        <label className="flex min-h-11 items-center gap-3 text-sm">
          <input type="checkbox" name="resolve" className="size-4 accent-enamel" />
          I’ve dealt with this: remove “needs attention”
        </label>
      ) : null}
      <button type="submit" disabled={pending} className={buttonClass("secondary", "self-start")}>
        Save
      </button>
    </form>
  );
}
