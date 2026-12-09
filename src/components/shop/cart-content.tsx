"use client";

import Link from "next/link";
import { buttonClass } from "@/components/ui";
import { removeFromCart, setQuantity } from "@/lib/cart/store";
import { useHydrated } from "@/lib/use-hydrated";
import { useCartPricing } from "@/lib/cart/use-cart-pricing";
import { formatMoney } from "@/lib/money";
import { ProductImage } from "./product-image";
import { QuantityStepper } from "./quantity-stepper";

/**
 * Cart lines and summary, shared by the slide-over and the cart page.
 * `onNavigate` lets the slide-over close itself when a link is followed.
 */
export function CartContent({ enabled = true, onNavigate, showBrowseLink = true }: { enabled?: boolean; onNavigate?: () => void; showBrowseLink?: boolean }) {
  const { lines, status, subtotalMinor, itemCount, hasUnavailable } = useCartPricing(enabled);
  const hydrated = useHydrated();

  // The saved cart is read after hydration; until then show a placeholder rather than "empty".
  if (!hydrated) {
    return (
      <div aria-busy="true" className="border-t border-line pt-4">
        <div className="skeleton h-20 rounded-xl" />
      </div>
    );
  }

  if (lines.length === 0) {
    return (
      <div className="max-w-[44ch]">
        <p className="font-display text-heading">Your cart is empty.</p>
        <p className="mt-2 text-ink-muted">Add something from the shop and it will wait for you here.</p>
        {showBrowseLink ? (
          <Link href="/shop" onClick={onNavigate} className={buttonClass("primary", "mt-5")}>
            Browse products
          </Link>
        ) : null}
      </div>
    );
  }

  const canCheckout = itemCount > 0 && !hasUnavailable;

  return (
    <div className="flex min-h-0 flex-col">
      <ul className="space-y-3">
        {lines.map((l) => {
          const unavailable = l.state === "unavailable";
          return (
            <li key={l.productId} className="fade-up grid grid-cols-[4.5rem_1fr] gap-x-4 rounded-2xl border border-line bg-paper p-3 shadow-sm">
              <ProductImage src={l.image} alt="" sizes="72px" ratio="aspect-square" className={unavailable ? "opacity-60" : ""} />
              <div className="min-w-0">
                <div className="flex items-baseline justify-between gap-3">
                  <Link href={`/products/${l.slug}`} onClick={onNavigate} className="font-medium leading-snug underline-offset-4 hover:underline">
                    {l.name}
                  </Link>
                  <p className={`shrink-0 tabular-nums ${unavailable ? "text-ink-muted line-through" : ""}`}>
                    {formatMoney(l.unitMinor * l.quantity)}
                  </p>
                </div>
                <p className="text-sm tabular-nums text-ink-muted">{formatMoney(l.unitMinor)} each</p>
                {l.note ? (
                  <p className={`mt-1 text-sm ${unavailable ? "text-pepper" : "text-ink-muted"}`} role={unavailable ? "alert" : undefined}>
                    {l.note}
                  </p>
                ) : null}
                <div className="mt-2 flex items-center justify-between gap-3">
                  {unavailable ? (
                    <span />
                  ) : (
                    <QuantityStepper
                      value={l.quantity}
                      max={l.max}
                      label={`Quantity for ${l.name}`}
                      onChange={(n) => setQuantity(l.productId, n)}
                    />
                  )}
                  <button
                    type="button"
                    onClick={() => removeFromCart(l.productId)}
                    aria-label={`Remove ${l.name}`}
                    className="inline-flex min-h-11 items-center text-sm text-ink-muted underline underline-offset-4 hover:text-ink"
                  >
                    Remove
                  </button>
                </div>
              </div>
            </li>
          );
        })}
      </ul>

      <div className="mt-6">
        <div className="flex items-baseline justify-between">
          <p className="text-base">Subtotal</p>
          <p className="font-semibold text-heading tabular-nums">{formatMoney(subtotalMinor)}</p>
        </div>
        <p className="mt-1 text-sm text-ink-muted" role="status">
          {status === "loading"
            ? "Checking current prices…"
            : status === "error"
              ? "Couldn’t refresh prices. We’ll check again at checkout."
              : "Delivery is paid separately, when your order is ready to be sent out."}
        </p>

        {canCheckout ? (
          <Link href="/checkout" onClick={onNavigate} className={buttonClass("primary", "mt-5 w-full")}>
            Checkout
          </Link>
        ) : (
          <>
            <button type="button" disabled className={buttonClass("primary", "mt-5 w-full")}>
              Checkout
            </button>
            {hasUnavailable ? <p className="mt-2 text-sm text-pepper">Remove the unavailable items above to continue.</p> : null}
          </>
        )}
      </div>
    </div>
  );
}
