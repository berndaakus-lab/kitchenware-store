import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { Suspense } from "react";
import { SignInForm } from "@/components/account/auth-forms";
import { Notice } from "@/components/ui";
import { AuthShell, FormSkeleton } from "@/components/account/auth-shell";
import { getCustomer } from "@/lib/account/auth";
import { safeAccountNext } from "@/lib/account/validation";

export const metadata: Metadata = { title: "Sign in", robots: { index: false } };

export default function LoginPage({ searchParams }: PageProps<"/login">) {
  return (
    <AuthShell title="Sign in" intro="See your orders and pick up where you left off.">
      <Suspense fallback={<FormSkeleton />}>
        <Body searchParams={searchParams} />
      </Suspense>
    </AuthShell>
  );
}

async function Body({ searchParams }: { searchParams: PageProps<"/login">["searchParams"] }) {
  const { next: raw, deleted } = await searchParams;
  const next = safeAccountNext(typeof raw === "string" ? raw : null);
  if (await getCustomer()) redirect(next);
  return (
    <>
      {deleted === "1" ? (
        <div className="mb-5">
          <Notice kind="success">Your account has been deleted.</Notice>
        </div>
      ) : null}
      <SignInForm next={next} />
    </>
  );
}
