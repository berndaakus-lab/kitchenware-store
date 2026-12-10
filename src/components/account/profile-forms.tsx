"use client";

import { useActionState } from "react";
import { deleteAccount, updateProfile } from "@/app/actions/profile";
import { buttonClass, describedBy, Field, inputClass, Notice, Busy } from "@/components/ui";
import { idleAccountState, type AccountState } from "@/lib/account/state";

function Message({ state }: { state: AccountState }) {
  if (!state.message) return null;
  return <Notice kind={state.status === "success" ? "success" : "error"}>{state.message}</Notice>;
}

/** Name and phone number, used to fill in checkout next time. */
export function ProfileForm({ name, phone }: { name: string; phone: string }) {
  const [state, action, pending] = useActionState(updateProfile, idleAccountState);
  const v = state.values ?? { name, phone };
  const err = state.errors ?? {};
  return (
    <form action={action} noValidate className="flex max-w-md flex-col gap-5">
      <Message state={state} />
      <Field label="Full name" name="name" error={err.name}>
        <input id="name" name="name" autoComplete="name" required defaultValue={v.name} className={inputClass} {...describedBy("name", err.name)} />
      </Field>
      <Field label="Phone number (optional)" name="phone" error={err.phone} hint="Filled in for you at checkout.">
        <input
          id="phone"
          name="phone"
          type="tel"
          inputMode="tel"
          autoComplete="tel"
          defaultValue={v.phone}
          className={inputClass}
          {...describedBy("phone", err.phone, "hint")}
        />
      </Field>
      <div>
        <button type="submit" disabled={pending} className={buttonClass("primary")}>
          {pending ? <Busy>Saving…</Busy> : "Save details"}
        </button>
      </div>
    </form>
  );
}

/** Deleting needs the word DELETE typed in, so it can't happen with one stray tap. */
export function DeleteAccountForm() {
  const [state, action, pending] = useActionState(deleteAccount, idleAccountState);
  const err = state.errors ?? {};
  return (
    <form action={action} noValidate className="flex max-w-md flex-col gap-4">
      <Message state={state} />
      <Field label="Type DELETE to confirm" name="confirm" error={err.confirm}>
        <input id="confirm" name="confirm" autoComplete="off" autoCapitalize="characters" spellCheck={false} className={inputClass} {...describedBy("confirm", err.confirm)} />
      </Field>
      <div>
        <button type="submit" disabled={pending} className={buttonClass("danger")}>
          {pending ? <Busy>Deleting…</Busy> : "Delete my account"}
        </button>
      </div>
    </form>
  );
}
