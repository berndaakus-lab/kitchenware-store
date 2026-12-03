"use client";

import Link from "next/link";
import { buttonClass } from "@/components/admin/ui";
import { removeFromCart, useCartLines } from "@/lib/cart/store";
import { formatMoney } from "@/lib/money";

/**
 * Read-only stand-in so the header's cart link and "View cart" have somewhere to go.
 * The real cart (editing, shipping, checkout) is Phase 4 and replaces this component.
 */
export function CartPreview() {
  const lines = useCartLines();
  if (lines.length === 0) {
    return (
      <div className="max-w-[48ch]">
        <p className="font-display text-heading">Your cart is empty.</p>
        <Link href="/shop" className={buttonClass("primary", "mt-5")}>Browse products</Link>
      </div>
    );
  }
  return (
    <div className="max-w-2xl">
      <ul className="border-t border-line">
        {lines.map((l) => (
          <li key={l.productId} className="flex items-baseline justify-between gap-4 border-b border-line py-4">
            <div>
              <Link href={`/products/${l.slug}`} className="font-medium underline-offset-4 hover:underline">{l.name}</Link>
              <p className="text-sm text-ink-muted tabular-nums">Quantity {l.quantity}</p>
            </div>
            <div className="text-right">
              <p className="tabular-nums">{formatMoney(l.priceMinor * l.quantity)}</p>
              <button type="button" onClick={() => removeFromCart(l.productId)} className="inline-flex min-h-11 items-center text-sm text-ink-muted underline underline-offset-4">
                Remove
              </button>
            </div>
          </li>
        ))}
      </ul>
      <p className="mt-6 text-sm text-ink-muted">Delivery options and checkout arrive in the next release.</p>
    </div>
  );
}
