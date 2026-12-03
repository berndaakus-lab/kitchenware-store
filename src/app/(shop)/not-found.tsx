import Link from "next/link";
import { buttonClass } from "@/components/admin/ui";

export default function NotFound() {
  return (
    <div className="mx-auto w-full max-w-6xl px-5 py-20 sm:px-8">
      <h1 className="text-title">We couldn’t find that page.</h1>
      <p className="mt-3 max-w-[48ch] text-ink-muted">
        The product may have been removed, or the address may be mistyped.
      </p>
      <div className="mt-6 flex gap-3">
        <Link href="/shop" className={buttonClass("primary")}>Browse all products</Link>
        <Link href="/" className={buttonClass("secondary")}>Go to the homepage</Link>
      </div>
    </div>
  );
}
