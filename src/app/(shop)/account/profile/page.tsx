import type { Metadata } from "next";
import Link from "next/link";
import { Suspense } from "react";
import { ProfileForm } from "@/components/account/auth-forms";
import { AuthShell, FormSkeleton } from "@/components/account/auth-shell";
import { requireCustomer } from "@/lib/account/auth";
import { createClient } from "@/lib/supabase/server";

export const metadata: Metadata = { title: "Your details", robots: { index: false } };

export default function ProfilePage() {
  return (
    <AuthShell title="Your details">
      <Suspense fallback={<FormSkeleton />}>
        <Body />
      </Suspense>
    </AuthShell>
  );
}

async function Body() {
  const customer = await requireCustomer("/account/profile");
  const supabase = await createClient();
  const { data } = await supabase.from("profiles").select("phone").eq("id", customer.id).maybeSingle();
  return (
    <>
      {customer.email ? <p className="mb-5 break-words text-sm text-ink-muted">Signed in as {customer.email}</p> : null}
      <ProfileForm name={customer.name ?? ""} phone={data?.phone ?? ""} />
      <Link href="/account" className="mt-4 inline-flex min-h-11 items-center underline underline-offset-4">
        Back to your account
      </Link>
    </>
  );
}
