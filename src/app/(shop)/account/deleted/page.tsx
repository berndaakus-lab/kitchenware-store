import type { Metadata } from "next";
import Link from "next/link";
import { PageTransition } from "@/components/shop/page-transition";
import { buttonClass } from "@/components/ui";

export const metadata: Metadata = { title: "Account deleted", robots: { index: false } };

export default function AccountDeletedPage() {
  return (
    <PageTransition>
      <div className="mx-auto w-full max-w-3xl px-5 pb-8 pt-10 sm:px-8">
        <h1 className="text-title">Your account is deleted</h1>
        <p className="mt-3 max-w-[56ch] text-ink-muted">
          Your sign-in and saved details are gone and you are signed out. You can still shop as a guest, or create a new account
          at any time.
        </p>
        <Link href="/shop" className={buttonClass("primary", "mt-6")}>
          Continue shopping
        </Link>
      </div>
    </PageTransition>
  );
}
