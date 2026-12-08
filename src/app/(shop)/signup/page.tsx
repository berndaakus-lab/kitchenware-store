import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { Suspense } from "react";
import { SignUpForm } from "@/components/account/auth-forms";
import { AuthShell, FormSkeleton } from "@/components/account/auth-shell";
import { getCustomer } from "@/lib/account/auth";

export const metadata: Metadata = { title: "Create account", robots: { index: false } };

export default function SignUpPage() {
  return (
    <AuthShell
      title="Create an account"
      intro="Orders you placed as a guest with the same email appear once you've confirmed it."
    >
      <Suspense fallback={<FormSkeleton />}>
        <Body />
      </Suspense>
    </AuthShell>
  );
}

async function Body() {
  if (await getCustomer()) redirect("/account");
  return <SignUpForm />;
}
