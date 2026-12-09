"use client";

import { useState } from "react";

/** Copies this page's address, so a guest can keep the private link to their order. */
export function CopyLink() {
  const [done, setDone] = useState(false);
  return (
    <button
      type="button"
      className="btn-motion inline-flex min-h-11 items-center rounded-button border border-line-strong px-4 text-sm font-medium hover:bg-surface"
      onClick={async () => {
        try {
          const url = new URL(window.location.href);
          url.searchParams.delete("placed");
          url.searchParams.delete("payment");
          url.searchParams.delete("reference");
          url.searchParams.delete("trxref");
          await navigator.clipboard.writeText(url.toString());
          setDone(true);
          setTimeout(() => setDone(false), 2000);
        } catch {
          // Clipboard blocked: the address bar still has the link.
        }
      }}
    >
      <span role="status">{done ? "Link copied" : "Copy order link"}</span>
    </button>
  );
}
