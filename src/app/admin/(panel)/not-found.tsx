import Link from "next/link";
import { buttonClass } from "@/components/ui";

export default function AdminNotFound() {
  return (
    <>
      <h1 className="text-title">That record doesn’t exist.</h1>
      <p className="mt-3 max-w-[48ch] text-ink-muted">It may have been deleted, or the address may be mistyped.</p>
      <Link href="/admin" className={`mt-6 inline-flex ${buttonClass("primary")}`}>
        Go to the dashboard
      </Link>
    </>
  );
}
