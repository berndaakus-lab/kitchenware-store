import type { Metadata } from "next";
import Link from "next/link";
import { Suspense } from "react";
import { DeleteAccountForm } from "@/components/account/auth-forms";
import { AuthShell, FormSkeleton } from "@/components/account/auth-shell";
import { requireCustomer } from "@/lib/account/auth";

export const metadata: Metadata = { title: "Delete your account", robots: { index: false } };

export default function DeleteAccountPage() {
  return (
    <AuthShell title="Delete your account">
      <Suspense fallback={<FormSkeleton />}>
        <Body />
      </Suspense>
    </AuthShell>
  );
}

async function Body() {
  await requireCustomer("/account/delete");
  return (
    <>
      <DeleteAccountForm />
      <Link href="/account" className="mt-4 inline-flex min-h-11 items-center underline underline-offset-4">
        Keep my account
      </Link>
    </>
  );
}
