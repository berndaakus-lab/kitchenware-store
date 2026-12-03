"use client";

import Link from "next/link";
import { useCartCount } from "@/lib/cart/store";

export function CartLink() {
  const count = useCartCount();
  return (
    <Link
      href="/cart"
      className="inline-flex min-h-11 items-center gap-2 rounded-md px-3 text-sm font-medium hover:bg-surface"
      aria-label={count > 0 ? `Cart, ${count} ${count === 1 ? "item" : "items"}` : "Cart, empty"}
    >
      Cart
      <span
        aria-hidden="true"
        className={`inline-flex min-w-6 justify-center rounded-sm px-1.5 text-xs tabular-nums ${
          count > 0 ? "bg-enamel text-on-enamel" : "border border-line-strong text-ink-muted"
        }`}
      >
        {count}
      </span>
    </Link>
  );
}
