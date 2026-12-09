"use client";

import Link from "next/link";
import { useCartAdds, useCartCount } from "@/lib/cart/store";
import { openCart } from "@/lib/cart/ui";

export function CartLink() {
  const count = useCartCount();
  // Pulses for adds made on this page, not when a saved cart loads or items are removed.
  const pulse = useCartAdds();

  return (
    <Link
      href="/cart"
      // With JavaScript the cart slides in; without it (or with a modified click) the link goes to /cart.
      onClick={(e) => {
        if (e.defaultPrevented || e.button !== 0 || e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) return;
        e.preventDefault();
        openCart();
      }}
      className="btn-motion inline-flex min-h-11 items-center gap-2 rounded-button px-3 text-sm font-medium hover:bg-surface"
    >
      Cart
      <span
        key={pulse}
        className={`${pulse > 0 ? "bump " : ""}inline-flex min-w-6 justify-center rounded-sm px-1.5 text-xs tabular-nums transition-colors duration-[var(--dur-quick)] ${
          count > 0 ? "bg-enamel text-on-enamel" : "border border-line-strong text-ink-muted"
        }`}
      >
        {count}
      </span>
      <span className="sr-only">{count === 1 ? "item" : "items"}</span>
    </Link>
  );
}
