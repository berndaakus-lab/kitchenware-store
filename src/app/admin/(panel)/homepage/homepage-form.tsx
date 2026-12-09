"use client";

import { useActionState } from "react";
import { idleState, type FormState } from "@/lib/admin/form-state";
import { buttonClass, describedBy, Field, inputClass, Notice, Busy } from "@/components/ui";
import type { HomepageRow } from "@/lib/admin/types";
import type { Destination } from "@/lib/homepage/destinations";
import { SitePhotoField } from "./site-photo-field";

type Action = (prev: FormState, formData: FormData) => Promise<FormState>;

export function HomepageForm({
  action,
  content,
  primaryOptions,
  secondaryOptions,
}: {
  action: Action;
  content: HomepageRow | null;
  primaryOptions: Destination[];
  secondaryOptions: Destination[];
}) {
  const [state, formAction, pending] = useActionState(action, idleState);
  const errors = state.errors ?? {};
  const v = state.values;
  // After a failed save the form shows what was typed; otherwise what is stored.
  const text = (key: string, stored: string | null | undefined) => v?.[key] ?? stored ?? "";

  return (
    <form action={formAction} className="flex max-w-xl flex-col gap-5 rounded-[1rem] border border-line bg-paper p-5 shadow-[0_1px_2px_rgb(14_29_56/0.04),0_4px_14px_rgb(14_29_56/0.04)] sm:p-6" noValidate>
      {state.status === "error" && state.message ? <Notice kind="error">{state.message}</Notice> : null}
      {state.status === "success" && state.message ? <Notice kind="success">{state.message}</Notice> : null}

      <Field label="Headline" name="headline" error={errors.headline} hint="The big line at the top. Leave empty for the standard one: “Good tools make cooking easier.”">
        <input
          id="headline" name="headline" maxLength={80} className={inputClass}
          defaultValue={text("headline", content?.headline)} {...describedBy("headline", errors.headline, "x")}
        />
      </Field>

      <Field label="Text under the headline" name="subheadline" error={errors.subheadline} hint="One or two sentences. Leave empty for the standard text.">
        <textarea
          id="subheadline" name="subheadline" rows={3} maxLength={240} className={inputClass}
          defaultValue={text("subheadline", content?.subheadline)} {...describedBy("subheadline", errors.subheadline, "x")}
        />
      </Field>

      <SitePhotoField
        label="Main photo"
        initialPath={v ? (v.imagePath ?? "") || null : (content?.hero_image_path ?? null)}
        initialAlt={text("heroImageAlt", content?.hero_image_alt)}
        altName="heroImageAlt"
        altError={errors.heroImageAlt}
        pathError={errors.imagePath}
      />
      <p className="-mt-3 text-sm text-ink-muted">Without a photo here, the homepage shows the picture of a featured product.</p>

      <ButtonFields
        legend="First button"
        labelName="primaryLabel" hrefName="primaryHref"
        label={text("primaryLabel", content?.primary_label)}
        href={text("primaryHref", content?.primary_href)}
        options={primaryOptions}
        hrefError={errors.primaryHref} labelError={errors.primaryLabel}
        hint="Leave the words empty to use the standard “Shop all products” button."
      />
      <ButtonFields
        legend="Second button"
        labelName="secondaryLabel" hrefName="secondaryHref"
        label={text("secondaryLabel", content?.secondary_label)}
        href={text("secondaryHref", content?.secondary_href)}
        options={secondaryOptions}
        hrefError={errors.secondaryHref} labelError={errors.secondaryLabel}
        hint="Leave the words empty to use the standard category button."
      />

      <div>
        <button type="submit" disabled={pending} className={buttonClass("primary")}>
          {pending ? <Busy>Saving…</Busy> : "Save homepage"}
        </button>
      </div>
    </form>
  );
}

function ButtonFields({
  legend, labelName, hrefName, label, href, options, hrefError, labelError, hint,
}: {
  legend: string; labelName: string; hrefName: string; label: string; href: string;
  options: Destination[]; hrefError?: string; labelError?: string; hint: string;
}) {
  return (
    <fieldset className="flex flex-col gap-3">
      <legend className="text-sm font-medium">{legend}</legend>
      <Field label="Words on the button" name={labelName} error={labelError} hint={hint}>
        <input id={labelName} name={labelName} maxLength={30} defaultValue={label} className={`${inputClass} max-w-xs`} {...describedBy(labelName, labelError, "x")} />
      </Field>
      <Field label="Where it goes" name={hrefName} error={hrefError}>
        <select id={hrefName} name={hrefName} defaultValue={href || options[0]?.href} className={`${inputClass} max-w-xs`} {...describedBy(hrefName, hrefError)}>
          {options.map((o) => (
            <option key={o.href} value={o.href}>{o.label}</option>
          ))}
        </select>
      </Field>
    </fieldset>
  );
}
