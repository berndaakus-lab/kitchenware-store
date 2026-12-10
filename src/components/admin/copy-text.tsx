"use client";

import { useState } from "react";
import { buttonClass } from "@/components/ui";

/** Copies a block of text, for pasting into WhatsApp. Says so when it worked. */
export function CopyText({ text, label }: { text: string; label: string }) {
  const [done, setDone] = useState<"copied" | "failed" | null>(null);
  return (
    <button
      type="button"
      className={buttonClass("primary")}
      onClick={async () => {
        try {
          await navigator.clipboard.writeText(text);
          setDone("copied");
        } catch {
          setDone("failed");
        }
        setTimeout(() => setDone(null), 2500);
      }}
    >
      <span role="status">{done === "copied" ? "Copied. Paste it in WhatsApp" : done === "failed" ? "Couldn't copy" : label}</span>
    </button>
  );
}
