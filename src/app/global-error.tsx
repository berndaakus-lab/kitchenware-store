"use client";

import "./globals.css";

/** Replaces the whole page when the root layout itself fails, so it carries its own document. */
export default function GlobalError({ retry }: { error: unknown; retry: () => void }) {
  return (
    <html lang="en">
      <body className="px-5 py-20">
        <title>Something went wrong</title>
        <main className="mx-auto max-w-xl">
          <h1 className="text-title">Something went wrong on our side.</h1>
          <p className="mt-3 text-ink-muted">Please try again in a moment.</p>
          <button type="button" onClick={retry} className="mt-6 rounded-button bg-enamel px-5 py-3 font-semibold text-on-enamel">
            Try again
          </button>
        </main>
      </body>
    </html>
  );
}
