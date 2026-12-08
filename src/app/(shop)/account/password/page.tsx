import type { Metadata } from "next";
import Link from "next/link";
import { Suspense } from "react";
import { NewPasswordForm } from "@/components/account/auth-forms";
import { AuthShell, FormSkeleton } from "@/components/account/auth-shell";
import { requireCustomer } from "@/lib/account/auth";

export const metadata: Metadata = { title: "New password", robots: { index: false } };

export default function NewPasswordPage() {
  return (
    <AuthShell title="Choose a new password">
      <Suspense fallback={<FormSkeleton />}>
        <Body />
      </Suspense>
    </AuthShell>
  );
}

async function Body() {
  const customer = await requireCustomer("/account/password");
  return (
    <>
      {customer.email ? <p className="mb-5 break-words text-sm text-ink-muted">For {customer.email}</p> : null}
      <NewPasswordForm />
      <Link href="/account" className="mt-4 inline-flex min-h-11 items-center underline underline-offset-4">
        Back to your account
      </Link>
    </>
  );
}
