"use client";

import Link from "next/link";
import { useActionState, useState } from "react";
import { confirmEmailLink, deleteAccount, requestPasswordReset, resendConfirmation, signIn, signUp, updatePassword, updateProfile } from "@/app/actions/account";
import { buttonClass, describedBy, Field, inputClass, Notice, Busy } from "@/components/ui";
import { idleAccountState, type AccountState } from "@/lib/account/state";

const linkClass = "inline-flex min-h-11 items-center underline underline-offset-4";

function Message({ state }: { state: AccountState }) {
  if (!state.message) return null;
  return <Notice kind={state.status === "success" ? "success" : "error"}>{state.message}</Notice>;
}

function EmailField({ state }: { state: AccountState }) {
  const error = state.errors?.email;
  return (
    <Field label="Email" name="email" error={error}>
      <input id="email" name="email" type="email" inputMode="email" autoComplete="email" required defaultValue={state.values?.email ?? ""} className={inputClass} {...describedBy("email", error)} />
    </Field>
  );
}

function PasswordField({ label, isNew, error }: { label: string; isNew?: boolean; error?: string }) {
  const [shown, setShown] = useState(false);
  const hint = isNew ? "At least 8 characters." : undefined;
  return (
    <Field label={label} name="password" error={error} hint={hint}>
      <div className="flex gap-2">
        <input
          id="password"
          name="password"
          type={shown ? "text" : "password"}
          autoComplete={isNew ? "new-password" : "current-password"}
          required
          className={inputClass}
          {...describedBy("password", error, hint)}
        />
        <button type="button" onClick={() => setShown((s) => !s)} aria-pressed={shown} aria-label="Show password" className={buttonClass("secondary", "shrink-0 min-w-20")}>
          {shown ? "Hide" : "Show"}
        </button>
      </div>
    </Field>
  );
}

export function SignInForm({ next }: { next: string }) {
  const [state, action, pending] = useActionState(signIn, idleAccountState);
  const [resent, resend, resending] = useActionState(resendConfirmation, idleAccountState);

  return (
    <>
      <form action={action} noValidate className="flex flex-col gap-5">
        <input type="hidden" name="next" value={next} />
        <Message state={state} />
        <EmailField state={state} />
        <PasswordField label="Password" error={state.errors?.password} />
        <button type="submit" disabled={pending} className={buttonClass("primary")}>
          {pending ? <Busy>Signing in…</Busy> : "Sign in"}
        </button>
      </form>

      {state.unconfirmedEmail ? (
        <form action={resend} className="mt-4 flex flex-col gap-3">
          <input type="hidden" name="email" value={state.unconfirmedEmail} />
          <Message state={resent} />
          <button type="submit" disabled={resending} className={buttonClass("secondary")}>
            {resending ? "Sending…" : "Send the confirmation link again"}
          </button>
        </form>
      ) : null}

      <p className="mt-4">
        <Link href="/forgot-password" className={linkClass}>
          Forgot your password?
        </Link>
      </p>
      <p className="mt-6 border-t border-line pt-4 text-ink-muted">
        New here?{" "}
        <Link href="/signup" className={`${linkClass} text-ink`}>
          Create an account
        </Link>
      </p>
    </>
  );
}

export function SignUpForm() {
  const [state, action, pending] = useActionState(signUp, idleAccountState);
  const errors = state.errors ?? {};

  if (state.status === "success") return <Message state={state} />;

  return (
    <>
      <form action={action} noValidate className="flex flex-col gap-5">
        <Message state={state} />
        <Field label="Full name" name="name" error={errors.name}>
          <input id="name" name="name" autoComplete="name" required defaultValue={state.values?.name ?? ""} className={inputClass} {...describedBy("name", errors.name)} />
        </Field>
        <EmailField state={state} />
        <PasswordField label="Password" isNew error={errors.password} />
        <button type="submit" disabled={pending} className={buttonClass("primary")}>
          {pending ? <Busy>Creating your account…</Busy> : "Create account"}
        </button>
      </form>
      <p className="mt-6 border-t border-line pt-4 text-ink-muted">
        Already have an account?{" "}
        <Link href="/login" className={`${linkClass} text-ink`}>
          Sign in
        </Link>
      </p>
    </>
  );
}

export function ForgotPasswordForm() {
  const [state, action, pending] = useActionState(requestPasswordReset, idleAccountState);

  return (
    <>
      {state.status === "success" ? (
        <Message state={state} />
      ) : (
        <form action={action} noValidate className="flex flex-col gap-5">
          <Message state={state} />
          <EmailField state={state} />
          <button type="submit" disabled={pending} className={buttonClass("primary")}>
            {pending ? <Busy>Sending…</Busy> : "Send reset link"}
          </button>
        </form>
      )}
      <p className="mt-4">
        <Link href="/login" className={linkClass}>
          Back to sign in
        </Link>
      </p>
    </>
  );
}

export function ConfirmLinkForm({ tokenHash, type }: { tokenHash: string; type: string }) {
  const [state, action, pending] = useActionState(confirmEmailLink, idleAccountState);
  const recovery = type === "recovery";

  return (
    <form action={action} className="flex flex-col gap-5">
      <input type="hidden" name="token_hash" value={tokenHash} />
      <input type="hidden" name="type" value={type} />
      <Message state={state} />
      {state.status === "error" ? (
        <Link href={recovery ? "/forgot-password" : "/login"} className={buttonClass("secondary")}>
          {recovery ? "Ask for a new link" : "Go to sign in"}
        </Link>
      ) : (
        <button type="submit" disabled={pending} className={buttonClass("primary")}>
          {pending ? <Busy>One moment…</Busy> : recovery ? "Choose a new password" : "Confirm my email"}
        </button>
      )}
    </form>
  );
}

export function NewPasswordForm() {
  const [state, action, pending] = useActionState(updatePassword, idleAccountState);

  return (
    <form action={action} noValidate className="flex flex-col gap-5">
      <Message state={state} />
      <PasswordField label="New password" isNew error={state.errors?.password} />
      <button type="submit" disabled={pending} className={buttonClass("primary")}>
        {pending ? <Busy>Saving…</Busy> : "Save new password"}
      </button>
    </form>
  );
}

export function ProfileForm({ name, phone }: { name: string; phone: string }) {
  const [state, action, pending] = useActionState(updateProfile, idleAccountState);
  const errors = state.errors ?? {};
  return (
    <form action={action} noValidate className="flex flex-col gap-5">
      <div aria-live="polite" className="empty:hidden">
        <Message state={state} />
      </div>
      <Field label="Full name" name="name" error={errors.name}>
        <input id="name" name="name" autoComplete="name" required defaultValue={state.values?.name ?? name} className={inputClass} {...describedBy("name", errors.name)} />
      </Field>
      <Field label="Phone number (optional)" name="phone" error={errors.phone} hint="Fills in checkout for you. Orders you have already placed keep the number they were placed with.">
        <input id="phone" name="phone" type="tel" inputMode="tel" autoComplete="tel" defaultValue={state.values?.phone ?? phone} className={inputClass} {...describedBy("phone", errors.phone, "hint")} />
      </Field>
      <button type="submit" disabled={pending} className={buttonClass("primary", "self-start")}>
        {pending ? <Busy>Saving…</Busy> : "Save changes"}
      </button>
    </form>
  );
}

export function DeleteAccountForm() {
  const [state, action, pending] = useActionState(deleteAccount, idleAccountState);
  const error = state.errors?.password;
  return (
    <form action={action} noValidate className="flex flex-col gap-5">
      <Message state={state} />
      <p className="max-w-[52ch]">
        This removes your sign-in and the name and phone number saved on your account, and it can&apos;t be undone. Orders you have
        placed are kept by the shop for its records and for delivery and refunds, but they are no longer linked to an account.
      </p>
      <Field label="Your password" name="password" error={error}>
        <input id="password" name="password" type="password" autoComplete="current-password" required className={inputClass} {...describedBy("password", error)} />
      </Field>
      <button type="submit" disabled={pending} className={buttonClass("danger", "self-start")}>
        {pending ? <Busy>Deleting…</Busy> : "Delete my account"}
      </button>
    </form>
  );
}
