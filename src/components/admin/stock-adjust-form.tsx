"use client";

import { useActionState } from "react";
import { adjustStock } from "@/app/admin/(panel)/inventory/actions";
import { idleState } from "@/lib/admin/form-state";
import { buttonClass, describedBy, Field, inputClass, Notice, Busy } from "@/components/ui";

export function StockAdjustForm({ productId, idPrefix }: { productId: string; idPrefix: string }) {
  const [state, action, pending] = useActionState(adjustStock, idleState);
  const errors = state.errors ?? {};
  const id = (name: string) => `${idPrefix}-${name}`;

  return (
    <form action={action} className="flex max-w-xl flex-col gap-4" noValidate>
      <input type="hidden" name="productId" value={productId} />
      <div aria-live="polite" className="empty:hidden">
        {state.status === "error" && state.message ? <Notice kind="error">{state.message}</Notice> : null}
        {state.status === "success" && state.message ? <Notice kind="success">{state.message}</Notice> : null}
      </div>

      <div className="grid gap-4 sm:grid-cols-3">
        <Field label="Change" name={id("direction")} error={errors.direction}>
          <select id={id("direction")} name="direction" defaultValue={state.values?.direction ?? "add"} className={inputClass} {...describedBy(id("direction"), errors.direction)}>
            <option value="add">Add stock</option>
            <option value="remove">Remove stock</option>
          </select>
        </Field>
        <Field label="Quantity" name={id("quantity")} error={errors.quantity}>
          <input id={id("quantity")} name="quantity" inputMode="numeric" required defaultValue={state.values?.quantity ?? ""} className={inputClass} {...describedBy(id("quantity"), errors.quantity)} />
        </Field>
        <Field label="Reason" name={id("reason")} error={errors.reason}>
          <select id={id("reason")} name="reason" defaultValue={state.values?.reason ?? "restock"} className={inputClass} {...describedBy(id("reason"), errors.reason)}>
            <option value="restock">New delivery</option>
            <option value="adjustment">Stock count or damage</option>
            <option value="return">Customer return</option>
            <option value="correction">Correction</option>
          </select>
        </Field>
      </div>

      <Field label="Note (optional)" name={id("note")} error={errors.note}>
        <input id={id("note")} name="note" maxLength={200} defaultValue={state.values?.note ?? ""} className={inputClass} {...describedBy(id("note"), errors.note)} />
      </Field>

      <div>
        <button type="submit" disabled={pending} className={buttonClass("primary")}>
          {pending ? <Busy>Updating…</Busy> : "Update stock"}
        </button>
      </div>
    </form>
  );
}
