"use client";

import { useSyncExternalStore } from "react";

/** Whether the cart slide-over is open. Tiny external store so any component can open it. */
let open = false;
const listeners = new Set<() => void>();

function set(next: boolean) {
  if (open === next) return;
  open = next;
  for (const l of listeners) l();
}

export const openCart = () => set(true);
export const closeCart = () => set(false);

export function useCartOpen(): boolean {
  return useSyncExternalStore(
    (cb) => {
      listeners.add(cb);
      return () => {
        listeners.delete(cb);
      };
    },
    () => open,
    () => false,
  );
}
