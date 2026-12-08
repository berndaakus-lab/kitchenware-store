"use client";

import { useEffect } from "react";
import Link from "next/link";
import { buttonClass } from "@/components/ui";

/** What people see when a page breaks. Error details stay in the server logs, found by the reference. */
export function ErrorView({ error, retry, home, homeLabel }: { error: unknown; retry: () => void; home: string; homeLabel: string }) {
  useEffect(() => {
    console.error(error);
  }, [error]);
  const digest = error instanceof Error ? (error as Error & { digest?: string }).digest : undefined;

  return (
    <div role="alert" className="mx-auto w-full max-w-6xl px-5 py-20 sm:px-8">
      <h1 className="text-title">Something went wrong on our side.</h1>
      <p className="mt-3 max-w-[48ch] text-ink-muted">
        Nothing you did caused this. Try again, and if it keeps happening, come back in a few minutes.
      </p>
      <div className="mt-6 flex flex-wrap gap-3">
        <button type="button" onClick={retry} className={buttonClass("primary")}>Try again</button>
        <Link href={home} className={buttonClass("secondary")}>{homeLabel}</Link>
      </div>
      {digest && <p className="mt-6 text-sm text-ink-muted">Reference: {digest}</p>}
    </div>
  );
}
