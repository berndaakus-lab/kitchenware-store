"use client";

import Link from "next/link";
import { useActionState } from "react";
import { idleState, type FormState } from "@/lib/admin/form-state";
import { buttonClass, describedBy, Field, inputClass, Notice, Busy } from "@/components/ui";
import { specsToText } from "@/lib/admin/validation";
import { toMajorString } from "@/lib/money";
import type { Category, ProductRow } from "@/lib/admin/types";

type Action = (prev: FormState, formData: FormData) => Promise<FormState>;

export function ProductForm({
  action,
  categories,
  product,
  currency,
}: {
  action: Action;
  categories: Pick<Category, "id" | "name">[];
  product?: ProductRow;
  currency: string;
}) {
  const [state, formAction, pending] = useActionState(action, idleState);
  const errors = state.errors ?? {};
  const v = state.values;
  const checked = (key: string, fallback: boolean) => (v ? v[key] === "on" : fallback);

  return (
    <form action={formAction} className="flex max-w-2xl flex-col gap-6 rounded-[1rem] border border-line bg-paper p-5 shadow-[0_1px_2px_rgb(14_29_56/0.04),0_4px_14px_rgb(14_29_56/0.04)] sm:p-6" noValidate>
      {state.status === "error" && state.message ? <Notice kind="error">{state.message}</Notice> : null}
      {state.status === "success" && state.message ? <Notice kind="success">{state.message}</Notice> : null}

      <Field label="Product name" name="name" error={errors.name}>
        <input
          id="name" name="name" required maxLength={120} className={inputClass}
          defaultValue={v?.name ?? product?.name ?? ""} {...describedBy("name", errors.name)}
        />
      </Field>

      <div className="grid gap-6 sm:grid-cols-2">
        <Field label={`Price (${currency})`} name="price" error={errors.price} hint="For example 24500 or 24500.50.">
          <input
            id="price" name="price" required inputMode="decimal" className={inputClass}
            defaultValue={v?.price ?? (product ? toMajorString(product.price_minor) : "")}
            {...describedBy("price", errors.price, "x")}
          />
        </Field>
        <Field
          label={`Old price (${currency})`} name="compareAtPrice" error={errors.compareAtPrice}
          hint="Optional. Shown crossed out to mark a reduction."
        >
          <input
            id="compareAtPrice" name="compareAtPrice" inputMode="decimal" className={inputClass}
            defaultValue={v?.compareAtPrice ?? (product?.compare_at_price_minor ? toMajorString(product.compare_at_price_minor) : "")}
            {...describedBy("compareAtPrice", errors.compareAtPrice, "x")}
          />
        </Field>
      </div>

      <Field label="Category" name="categoryId" error={errors.categoryId}>
        <select
          id="categoryId" name="categoryId" className={inputClass}
          defaultValue={v?.categoryId ?? product?.category_id ?? ""} {...describedBy("categoryId", errors.categoryId)}
        >
          <option value="">No category</option>
          {categories.map((c) => (
            <option key={c.id} value={c.id}>{c.name}</option>
          ))}
        </select>
      </Field>

      <Field label="Description" name="description" error={errors.description}>
        <textarea
          id="description" name="description" rows={6} maxLength={5000} className={inputClass}
          defaultValue={v?.description ?? product?.description ?? ""} {...describedBy("description", errors.description)}
        />
      </Field>

      <Field
        label="Specifications" name="specsText" error={errors.specsText}
        hint="One per line, like “Material: Stainless steel” or “Capacity: 6 litres”."
      >
        <textarea
          id="specsText" name="specsText" rows={5} className={inputClass}
          defaultValue={v?.specsText ?? specsToText(product?.specs)} {...describedBy("specsText", errors.specsText, "x")}
        />
      </Field>

      <div className="grid gap-6 sm:grid-cols-2">
        <Field label="Product code (SKU)" name="sku" error={errors.sku} hint="Optional. Must be unique.">
          <input
            id="sku" name="sku" maxLength={40} className={inputClass}
            defaultValue={v?.sku ?? product?.sku ?? ""} {...describedBy("sku", errors.sku, "x")}
          />
        </Field>
        <Field
          label="Web address" name="slug" error={errors.slug}
          hint={product ? "Changing this breaks links people have saved." : "Leave empty to create it from the name."}
        >
          <input
            id="slug" name="slug" maxLength={80} className={inputClass}
            defaultValue={v?.slug ?? product?.slug ?? ""} {...describedBy("slug", errors.slug, "x")}
          />
        </Field>
      </div>

      {!product ? (
        <Field label="Opening stock" name="initialStock" error={errors.initialStock} hint="How many you have now. You can adjust it later.">
          <input
            id="initialStock" name="initialStock" inputMode="numeric" className={`${inputClass} max-w-40`}
            defaultValue={v?.initialStock ?? "0"} {...describedBy("initialStock", errors.initialStock, "x")}
          />
        </Field>
      ) : null}

      <fieldset className="flex flex-col gap-1">
        <legend className="mb-2 text-sm font-medium">Visibility and stock</legend>
        <Field label="Status" name="status" error={errors.status} hint="Only Live products appear in the shop.">
          <select
            id="status" name="status" className={`${inputClass} max-w-48`}
            defaultValue={v?.status ?? product?.status ?? "draft"} {...describedBy("status", errors.status, "x")}
          >
            <option value="draft">Draft</option>
            <option value="active">Live</option>
            <option value="archived">Archived</option>
          </select>
        </Field>
        <label className="flex min-h-11 items-center gap-3">
          <input type="checkbox" name="isAvailable" className="size-5 accent-enamel" defaultChecked={checked("isAvailable", product?.is_available ?? true)} />
          <span>Available to order (untick to pause sales without hiding the product)</span>
        </label>
        <label className="flex min-h-11 items-center gap-3">
          <input type="checkbox" name="isFeatured" className="size-5 accent-enamel" defaultChecked={checked("isFeatured", product?.is_featured ?? false)} />
          <span>Feature on the homepage</span>
        </label>
        <label className="flex min-h-11 items-center gap-3">
          <input type="checkbox" name="trackInventory" className="size-5 accent-enamel" defaultChecked={checked("trackInventory", product?.track_inventory ?? true)} />
          <span>Track stock (untick for made-to-order items)</span>
        </label>
      </fieldset>

      <div className="flex flex-wrap gap-3">
        <button type="submit" disabled={pending} className={buttonClass("primary")}>
          {pending ? <Busy>Saving…</Busy> : product ? "Save changes" : "Add product"}
        </button>
        <Link href="/admin/products" className={buttonClass("secondary")}>
          {product ? "Back to products" : "Cancel"}
        </Link>
      </div>
    </form>
  );
}
