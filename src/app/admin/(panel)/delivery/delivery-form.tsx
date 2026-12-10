"use client";

import Link from "next/link";
import { useActionState } from "react";
import { idleState, type FormState } from "@/lib/admin/form-state";
import { buttonClass, describedBy, Field, inputClass, Notice, Busy } from "@/components/ui";
import type { DeliveryZoneRow } from "@/lib/admin/types";
import { DELIVERY_KINDS } from "@/lib/delivery/kinds";
import { toMajorString } from "@/lib/money";

type Action = (prev: FormState, formData: FormData) => Promise<FormState>;

export function DeliveryForm({ action, zone }: { action: Action; zone?: DeliveryZoneRow }) {
  const [state, formAction, pending] = useActionState(action, idleState);
  const errors = state.errors ?? {};
  const v = state.values;

  return (
    <form action={formAction} className="flex max-w-xl flex-col gap-5 rounded-[1rem] border border-line bg-paper p-5 shadow-[0_1px_2px_rgb(14_29_56/0.04),0_4px_14px_rgb(14_29_56/0.04)] sm:p-6" noValidate>
      {state.status === "error" && state.message ? <Notice kind="error">{state.message}</Notice> : null}

      <Field label="Name" name="name" error={errors.name} hint="What customers pick at checkout, for example Accra delivery or Pick up at the shop.">
        <input
          id="name" name="name" required maxLength={60} className={inputClass}
          defaultValue={v?.name ?? zone?.name ?? ""} {...describedBy("name", errors.name, "x")}
        />
      </Field>

      <fieldset aria-describedby={errors.kind ? "kind-error" : undefined}>
        <legend className="font-semibold">How is it sent?</legend>
        <p className="text-sm text-ink-muted">Checkout asks only the questions that fit.</p>
        <div className="mt-2 grid gap-2">
          {DELIVERY_KINDS.map((k) => (
            <label key={k.value} className="flex cursor-pointer items-start gap-3 rounded-xl border border-line p-3 has-checked:border-enamel has-checked:bg-enamel-tint">
              <input
                type="radio" name="kind" value={k.value} className="mt-1 size-4 accent-enamel"
                defaultChecked={(v?.kind ?? zone?.kind ?? "rider") === k.value}
              />
              <span>
                <span className="block font-medium">{k.label}</span>
                <span className="block text-sm text-ink-muted">{k.hint}</span>
              </span>
            </label>
          ))}
        </div>
        {errors.kind ? (
          <p id="kind-error" role="alert" className="mt-1 text-sm text-pepper">{errors.kind}</p>
        ) : null}
      </fieldset>

      <Field
        label="Fee charged on the site (GH₵)" name="fee" error={errors.fee}
        hint="Leave at 0 if you arrange and collect delivery separately, which is how the shop works today. Anything above 0 is added to the order total and paid on Paystack."
      >
        <input
          id="fee" name="fee" inputMode="decimal" className={`${inputClass} max-w-40`}
          defaultValue={v?.fee ?? (zone ? toMajorString(zone.fee_minor) : "0")} {...describedBy("fee", errors.fee, "x")}
        />
      </Field>

      <Field
        label="Free when the order is over (GH₵)" name="freeOver" error={errors.freeOver}
        hint="Optional. Only used when there is a fee above. Leave empty for no free delivery."
      >
        <input
          id="freeOver" name="freeOver" inputMode="decimal" className={`${inputClass} max-w-40`}
          defaultValue={v?.freeOver ?? (zone?.free_over_minor ? toMajorString(zone.free_over_minor) : "")} {...describedBy("freeOver", errors.freeOver, "x")}
        />
      </Field>

      <Field label="Display order" name="position" error={errors.position} hint="Smaller numbers appear first at checkout.">
        <input
          id="position" name="position" inputMode="numeric" className={`${inputClass} max-w-32`}
          defaultValue={v?.position ?? String(zone?.position ?? 0)} {...describedBy("position", errors.position, "x")}
        />
      </Field>

      <div>
        <label className="flex min-h-11 items-center gap-3">
          <input
            type="checkbox" name="isActive" className="size-5 accent-enamel"
            defaultChecked={v ? v.isActive === "on" : (zone?.is_active ?? true)}
            {...describedBy("isActive", errors.isActive)}
          />
          <span>Customers can choose this at checkout</span>
        </label>
        {errors.isActive ? (
          <p id="isActive-error" role="alert" className="text-sm text-pepper">{errors.isActive}</p>
        ) : null}
      </div>

      <div className="flex flex-wrap gap-3">
        <button type="submit" disabled={pending} className={buttonClass("primary")}>
          {pending ? <Busy>Saving…</Busy> : zone ? "Save changes" : "Add delivery option"}
        </button>
        <Link href="/admin/delivery" className={buttonClass("secondary")}>
          Cancel
        </Link>
      </div>
    </form>
  );
}
