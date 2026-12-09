"use client";

import { useEffect, useRef, useState } from "react";
import { addToCart, useQuantityInCart } from "@/lib/cart/store";
import { openCart } from "@/lib/cart/ui";
import { formatMoney } from "@/lib/money";

type Props = {
  product: { id: string; slug: string; name: string; priceMinor: number; image: string | null };
  purchasable: boolean;
  /** Most that can be bought in total, or null when stock isn't tracked. */
  maxQuantity: number | null;
  unavailableLabel: string;
};

const HARD_MAX = 99;

export function AddToCart({ product, purchasable, maxQuantity, unavailableLabel }: Props) {
  const inCart = useQuantityInCart(product.id);
  const cap = Math.min(maxQuantity ?? HARD_MAX, HARD_MAX);
  const remaining = Math.max(0, cap - inCart);

  const [quantity, setQuantity] = useState(1);
  const [message, setMessage] = useState<string | null>(null);
  const [justAdded, setJustAdded] = useState(false);
  const [tick, setTick] = useState(0);
  const [barVisible, setBarVisible] = useState(false);
  const buttonRef = useRef<HTMLButtonElement>(null);

  // Show the sticky bar on phones only while the real button is off screen.
  useEffect(() => {
    const el = buttonRef.current;
    if (!el) return;
    const io = new IntersectionObserver(([entry]) => setBarVisible(!entry.isIntersecting), { threshold: 0 });
    io.observe(el);
    return () => io.disconnect();
  }, [purchasable]);

  // The button confirms for a moment, then returns to its normal label.
  useEffect(() => {
    if (!justAdded) return;
    const t = setTimeout(() => setJustAdded(false), 1400);
    return () => clearTimeout(t);
  }, [justAdded, tick]);

  if (!purchasable) {
    return (
      <p className="rounded-2xl border border-line-strong px-4 py-3 text-ink-muted" role="status">
        {unavailableLabel}
      </p>
    );
  }

  const clamp = (n: number) => Math.min(Math.max(1, Math.floor(n) || 1), Math.max(1, remaining));
  const q = remaining === 0 ? 1 : clamp(quantity);

  function add() {
    if (remaining === 0) return;
    const added = addToCart(
      { productId: product.id, slug: product.slug, name: product.name, priceMinor: product.priceMinor, image: product.image, max: maxQuantity },
      q,
    );
    setQuantity(1);
    setJustAdded(true);
    setTick((n) => n + 1);
    setMessage(
      added < q
        ? `Added ${added}. That's all we have in stock.`
        : `Added ${added} to your cart.`,
    );
  }

  const stepper = "btn-motion inline-flex size-11 items-center justify-center text-lg hover:bg-surface disabled:opacity-40";

  return (
    <div>
      <div className="flex flex-wrap items-end gap-3">
        <div>
          <label htmlFor="quantity" className="mb-1.5 block text-sm font-medium">
            Quantity
          </label>
          <div className="inline-flex items-center overflow-hidden rounded-button border border-line-strong">
            <button type="button" aria-label="Decrease quantity" className={stepper} disabled={remaining === 0 || q <= 1} onClick={() => setQuantity(q - 1)}>
              <span aria-hidden="true">−</span>
            </button>
            <input
              id="quantity"
              inputMode="numeric"
              pattern="[0-9]*"
              value={q}
              disabled={remaining === 0}
              onChange={(e) => setQuantity(Number(e.target.value.replace(/\D/g, "")) || 1)}
              onBlur={() => setQuantity(q)}
              className="h-11 w-12 bg-transparent text-center text-base tabular-nums"
            />
            <button type="button" aria-label="Increase quantity" className={stepper} disabled={remaining === 0 || q >= remaining} onClick={() => setQuantity(q + 1)}>
              <span aria-hidden="true">+</span>
            </button>
          </div>
        </div>

        <button
          ref={buttonRef}
          type="button"
          onClick={add}
          disabled={remaining === 0}
          className="btn-motion inline-flex min-h-12 flex-1 items-center justify-center btn-face-primary rounded-button bg-enamel px-6 text-base font-semibold text-on-enamel hover:bg-enamel-strong disabled:cursor-not-allowed disabled:opacity-50 sm:min-w-48"
        >
          <span key={justAdded ? "added" : "add"} className={justAdded ? "fade-up" : undefined}>
            {justAdded ? "Added" : "Add to cart"}
          </span>
        </button>
      </div>

      <p key={tick} role="status" className={`mt-3 min-h-6 text-sm ${tick > 0 ? "fade-up" : ""}`}>
        {remaining === 0 ? (
          <>You have all {inCart} we have in your cart. </>
        ) : message ? (
          <>{message} </>
        ) : inCart > 0 ? (
          <>{inCart} already in your cart. </>
        ) : null}
        {(message || inCart > 0) ? (
          <button type="button" onClick={openCart} className="inline-flex min-h-11 items-center font-medium text-enamel underline underline-offset-4">
            View cart
          </button>
        ) : null}
      </p>

      {/* Phones: the button stays within reach after scrolling past it. */}
      <div
        aria-hidden={!barVisible}
        className={`fixed inset-x-0 bottom-0 z-40 rounded-t-3xl border-t border-line bg-paper px-5 py-3 shadow-[0_-8px_24px_rgb(22_24_29/0.08)] transition-transform duration-[var(--dur-base)] ease-[var(--ease-out)] sm:hidden ${barVisible ? "translate-y-0" : "translate-y-full"}`}
      >
        <div className="flex items-center justify-between gap-4">
          <div className="min-w-0">
            <p className="truncate text-sm">{product.name}</p>
            <p className="text-sm tabular-nums text-ink-muted">{formatMoney(product.priceMinor)}</p>
          </div>
          <button
            type="button"
            tabIndex={barVisible ? 0 : -1}
            onClick={add}
            disabled={remaining === 0}
            className="btn-motion min-h-11 shrink-0 btn-face-primary rounded-button bg-enamel px-5 text-base font-semibold text-on-enamel hover:bg-enamel-strong disabled:opacity-50"
          >
            {justAdded ? "Added" : "Add to cart"}
          </button>
        </div>
      </div>
    </div>
  );
}
