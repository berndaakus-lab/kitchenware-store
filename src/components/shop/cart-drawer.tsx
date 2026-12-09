"use client";

import { useEffect, useRef } from "react";
import { closeCart, useCartOpen } from "@/lib/cart/ui";
import { CartContent } from "./cart-content";

/**
 * Cart slide-over built on the native <dialog>: focus is trapped while open, Escape closes it,
 * focus returns to the cart button, and the page behind can't scroll. Slide and fade are CSS
 * (see .drawer in globals.css); the exit is shorter than the entrance.
 */
export function CartDrawer() {
  const open = useCartOpen();
  const ref = useRef<HTMLDialogElement>(null);

  useEffect(() => {
    const dialog = ref.current;
    if (!dialog) return;
    if (open && !dialog.open) dialog.showModal();
    if (!open && dialog.open) dialog.close();
  }, [open]);

  return (
    <dialog
      ref={ref}
      className="drawer"
      aria-labelledby="cart-drawer-title"
      onClose={closeCart}
      onClick={(e) => {
        // A click on the backdrop lands on the dialog element itself.
        if (e.target === e.currentTarget) closeCart();
      }}
    >
      <div className="flex h-full flex-col">
        <div className="flex items-center justify-between border-b border-line px-5 py-3">
          <h2 id="cart-drawer-title" className="text-heading">
            Your cart
          </h2>
          <button
            type="button"
            onClick={closeCart}
            className="btn-motion inline-flex min-h-11 items-center rounded-button px-3 text-sm font-medium hover:bg-paper"
          >
            Close
          </button>
        </div>
        <div className="min-h-0 flex-1 overflow-y-auto px-5 py-4">
          <CartContent enabled={open} onNavigate={closeCart} />
        </div>
      </div>
    </dialog>
  );
}
