import type { Metadata } from "next";
import Link from "next/link";
import { buttonClass } from "@/components/ui";

export const metadata: Metadata = { title: "Page not found" };

/** For addresses that match no page at all. Missing products and orders use the shop's own version. */
export default function NotFound() {
  return (
    <main className="mx-auto w-full max-w-6xl px-5 py-20 sm:px-8">
      <h1 className="text-title">We couldn’t find that page.</h1>
      <p className="mt-3 max-w-[48ch] text-ink-muted">The address may be mistyped, or the page may have moved.</p>
      <div className="mt-6 flex flex-wrap gap-3">
        <Link href="/shop" className={buttonClass("primary")}>Browse all products</Link>
        <Link href="/" className={buttonClass("secondary")}>Go to the homepage</Link>
      </div>
    </main>
  );
}
