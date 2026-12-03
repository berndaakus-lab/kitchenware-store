"use client";

import { useEffect } from "react";
import { clearCart } from "@/lib/cart/store";

/** Empties the saved cart once the order exists, then removes the flag from the address bar. */
export function PlacedCartClear() {
  useEffect(() => {
    clearCart();
    const url = new URL(window.location.href);
    url.searchParams.delete("placed");
    window.history.replaceState(null, "", url);
  }, []);
  return null;
}
