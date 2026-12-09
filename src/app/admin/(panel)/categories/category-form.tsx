"use client";

import Link from "next/link";
import { useActionState } from "react";
import { idleState, type FormState } from "@/lib/admin/form-state";
import { buttonClass, describedBy, Field, inputClass, Notice, Busy } from "@/components/ui";
import type { Category } from "@/lib/admin/types";

type Action = (prev: FormState, formData: FormData) => Promise<FormState>;

export function CategoryForm({ action, category }: { action: Action; category?: Category }) {
  const [state, formAction, pending] = useActionState(action, idleState);
  const errors = state.errors ?? {};
  const v = state.values;

  return (
    <form action={formAction} className="flex max-w-xl flex-col gap-5 rounded-[1rem] border border-line bg-paper p-5 shadow-[0_1px_2px_rgb(14_29_56/0.04),0_4px_14px_rgb(14_29_56/0.04)] sm:p-6" noValidate>
      {state.status === "error" && state.message ? <Notice kind="error">{state.message}</Notice> : null}

      <Field label="Name" name="name" error={errors.name}>
        <input
          id="name" name="name" required maxLength={80} className={inputClass}
          defaultValue={v?.name ?? category?.name ?? ""} {...describedBy("name", errors.name)}
        />
      </Field>

      <Field
        label="Web address" name="slug" error={errors.slug}
        hint="Leave empty to create it from the name, for example kitchen-tools."
      >
        <input
          id="slug" name="slug" maxLength={80} className={inputClass}
          defaultValue={v?.slug ?? category?.slug ?? ""} {...describedBy("slug", errors.slug, "x")}
        />
      </Field>

      <Field label="Description" name="description" error={errors.description} hint="Shown at the top of the category page.">
        <textarea
          id="description" name="description" rows={3} maxLength={500} className={inputClass}
          defaultValue={v?.description ?? category?.description ?? ""} {...describedBy("description", errors.description, "x")}
        />
      </Field>

      <Field
        label="Display order" name="position" error={errors.position}
        hint="Smaller numbers appear first. Categories with the same number are sorted by name."
      >
        <input
          id="position" name="position" inputMode="numeric" className={`${inputClass} max-w-32`}
          defaultValue={v?.position ?? String(category?.position ?? 0)} {...describedBy("position", errors.position, "x")}
        />
      </Field>

      <label className="flex min-h-11 items-center gap-3">
        <input
          type="checkbox" name="isActive" className="size-5 accent-enamel"
          defaultChecked={v ? v.isActive === "on" : (category?.is_active ?? true)}
        />
        <span>Show this category in the shop</span>
      </label>

      <div className="flex flex-wrap gap-3">
        <button type="submit" disabled={pending} className={buttonClass("primary")}>
          {pending ? <Busy>Saving…</Busy> : category ? "Save changes" : "Add category"}
        </button>
        <Link href="/admin/categories" className={buttonClass("secondary")}>
          Cancel
        </Link>
      </div>
    </form>
  );
}
