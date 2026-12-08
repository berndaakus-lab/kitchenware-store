import type { Metadata } from "next";
import Link from "next/link";
import { Suspense } from "react";
import { ConfirmLinkForm } from "@/components/account/auth-forms";
import { AuthShell, FormSkeleton } from "@/components/account/auth-shell";
import { buttonClass, Notice } from "@/components/ui";
import { emailLinkSchema } from "@/lib/account/validation";

export const metadata: Metadata = { title: "Confirm", robots: { index: false, follow: false } };

export default function ConfirmPage({ searchParams }: PageProps<"/auth/confirm">) {
  return (
    <AuthShell title="One more step">
      <Suspense fallback={<FormSkeleton />}>
        <Body searchParams={searchParams} />
      </Suspense>
    </AuthShell>
  );
}

async function Body({ searchParams }: { searchParams: PageProps<"/auth/confirm">["searchParams"] }) {
  const parsed = emailLinkSchema.safeParse(await searchParams);
  if (!parsed.success) {
    return (
      <div className="flex flex-col gap-5">
        <Notice kind="error">This link is incomplete. Open it again from your email.</Notice>
        <Link href="/login" className={buttonClass("secondary")}>
          Go to sign in
        </Link>
      </div>
    );
  }
  return <ConfirmLinkForm tokenHash={parsed.data.token_hash} type={parsed.data.type} />;
}
