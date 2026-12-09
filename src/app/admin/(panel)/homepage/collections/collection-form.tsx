"use client";

import Link from "next/link";
import { useActionState } from "react";
import { idleState, type FormState } from "@/lib/admin/form-state";
import { buttonClass, describedBy, Field, inputClass, Notice, Busy } from "@/components/ui";
import type { CollectionRow } from "@/lib/admin/types";
import type { Destination } from "@/lib/homepage/destinations";
import { SitePhotoField } from "../site-photo-field";

type Action = (prev: FormState, formData: FormData) => Promise<FormState>;

export function CollectionForm({ action, collection, options }: { action: Action; collection?: CollectionRow; options: Destination[] }) {
  const [state, formAction, pending] = useActionState(action, idleState);
  const errors = state.errors ?? {};
  const v = state.values;

  return (
    <form action={formAction} className="flex max-w-xl flex-col gap-5 rounded-[1rem] border border-line bg-paper p-5 shadow-[0_1px_2px_rgb(14_29_56/0.04),0_4px_14px_rgb(14_29_56/0.04)] sm:p-6" noValidate>
      {state.status === "error" && state.message ? <Notice kind="error">{state.message}</Notice> : null}

      <Field label="Title" name="title" error={errors.title} hint="For example Cookware, or Gifts for the kitchen.">
        <input
          id="title" name="title" required maxLength={60} className={inputClass}
          defaultValue={v?.title ?? collection?.title ?? ""} {...describedBy("title", errors.title, "x")}
        />
      </Field>

      <Field label="Short description" name="description" error={errors.description} hint="Optional. One short line under the title.">
        <input
          id="description" name="description" maxLength={160} className={inputClass}
          defaultValue={v?.description ?? collection?.description ?? ""} {...describedBy("description", errors.description, "x")}
        />
      </Field>

      <Field label="Where it goes" name="href" error={errors.href}>
        <select id="href" name="href" defaultValue={v?.href ?? collection?.href ?? options[0]?.href} className={inputClass} {...describedBy("href", errors.href)}>
          {options.map((o) => (
            <option key={o.href} value={o.href}>{o.label}</option>
          ))}
        </select>
      </Field>

      <SitePhotoField
        label="Photo"
        initialPath={v ? (v.imagePath ?? "") || null : (collection?.image_path ?? null)}
        initialAlt={v?.imageAlt ?? collection?.image_alt ?? ""}
        altName="imageAlt"
        altError={errors.imageAlt}
        pathError={errors.imagePath}
      />

      <Field label="Display order" name="position" error={errors.position} hint="Smaller numbers appear first.">
        <input
          id="position" name="position" inputMode="numeric" className={`${inputClass} max-w-32`}
          defaultValue={v?.position ?? String(collection?.position ?? 0)} {...describedBy("position", errors.position, "x")}
        />
      </Field>

      <label className="flex min-h-11 items-center gap-3">
        <input
          type="checkbox" name="isActive" className="size-5 accent-enamel"
          defaultChecked={v ? v.isActive === "on" : (collection?.is_active ?? true)}
        />
        <span>Show this on the homepage</span>
      </label>

      <div className="flex flex-wrap gap-3">
        <button type="submit" disabled={pending} className={buttonClass("primary")}>
          {pending ? <Busy>Saving…</Busy> : collection ? "Save changes" : "Add collection"}
        </button>
        <Link href="/admin/homepage" className={buttonClass("secondary")}>Cancel</Link>
      </div>
    </form>
  );
}
