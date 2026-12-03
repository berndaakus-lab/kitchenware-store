"use client";

import { useSyncExternalStore } from "react";

/**
 * Minimal browser cart. Phase 3 only needs "add" and a count in the header; Phase 4 adds
 * editing, price re-validation against the server and checkout. Prices stored here are for
 * display only. The server re-prices everything at checkout.
 */
export type CartLine = {
  productId: string;
  slug: string;
  name: string;
  priceMinor: number;
  quantity: number;
  image: string | null;
  /** Stock cap at the time of adding, or null when stock isn't tracked. */
  max: number | null;
};

const KEY = "kw-cart-v1";
const MAX_PER_LINE = 99;
const EMPTY: CartLine[] = [];

let lines: CartLine[] = EMPTY;
/** Counts successful adds in this page view, so the header can pulse for real adds only. */
let adds = 0;
let loaded = false;
const listeners = new Set<() => void>();

function isLine(x: unknown): x is CartLine {
  if (typeof x !== "object" || x === null) return false;
  const l = x as Record<string, unknown>;
  return (
    typeof l.productId === "string" &&
    typeof l.slug === "string" &&
    typeof l.name === "string" &&
    Number.isInteger(l.priceMinor) &&
    Number.isInteger(l.quantity) &&
    (l.quantity as number) > 0
  );
}

function load() {
  if (loaded || typeof window === "undefined") return;
  loaded = true;
  try {
    const parsed: unknown = JSON.parse(window.localStorage.getItem(KEY) ?? "[]");
    lines = Array.isArray(parsed) ? parsed.filter(isLine) : EMPTY;
  } catch {
    lines = EMPTY;
  }
}

function emit() {
  for (const l of listeners) l();
}

function save(next: CartLine[]) {
  lines = next.length ? next : EMPTY;
  try {
    window.localStorage.setItem(KEY, JSON.stringify(lines));
  } catch {
    // Private mode or full storage: the cart still works for this page view.
  }
  emit();
}

function subscribe(cb: () => void) {
  load();
  listeners.add(cb);
  const onStorage = (e: StorageEvent) => {
    if (e.key !== KEY) return;
    loaded = false;
    load();
    emit();
  };
  window.addEventListener("storage", onStorage);
  return () => {
    listeners.delete(cb);
    window.removeEventListener("storage", onStorage);
  };
}

/** Add quantity to a line, capped by stock. Returns how many were actually added. */
export function addToCart(line: Omit<CartLine, "quantity">, quantity: number): number {
  load();
  const cap = Math.min(line.max ?? MAX_PER_LINE, MAX_PER_LINE);
  const existing = lines.find((l) => l.productId === line.productId);
  const have = existing?.quantity ?? 0;
  const next = Math.min(have + Math.max(1, Math.floor(quantity)), cap);
  const added = next - have;
  if (added <= 0) return 0;
  adds += 1;
  save(
    existing
      ? lines.map((l) => (l.productId === line.productId ? { ...l, ...line, quantity: next } : l))
      : [...lines, { ...line, quantity: next }],
  );
  return added;
}

/** Set a line to an exact quantity (clamped to its stock cap). Removes the line at zero. */
export function setQuantity(productId: string, quantity: number) {
  load();
  const line = lines.find((l) => l.productId === productId);
  if (!line) return;
  const cap = Math.min(line.max ?? MAX_PER_LINE, MAX_PER_LINE);
  const next = Math.min(Math.floor(quantity) || 0, cap);
  if (next <= 0) return removeFromCart(productId);
  if (next === line.quantity) return;
  save(lines.map((l) => (l.productId === productId ? { ...l, quantity: next } : l)));
}

/** Replace stored display data with what the server just reported. Only writes when something changed. */
export function syncLines(updates: Record<string, Partial<Pick<CartLine, "priceMinor" | "max" | "name" | "image" | "quantity" | "slug">>>) {
  load();
  let changed = false;
  const next = lines.map((l) => {
    const u = updates[l.productId];
    if (!u) return l;
    const merged = { ...l, ...u };
    if ((Object.keys(u) as (keyof typeof u)[]).some((k) => merged[k] !== l[k])) changed = true;
    return merged;
  });
  if (changed) save(next);
}

export function clearCart() {
  load();
  if (lines.length) save([]);
}

export function removeFromCart(productId: string) {
  load();
  save(lines.filter((l) => l.productId !== productId));
}

export function useCartLines(): CartLine[] {
  return useSyncExternalStore(subscribe, () => lines, () => EMPTY);
}

export function useCartAdds(): number {
  return useSyncExternalStore(subscribe, () => adds, () => 0);
}

export function useCartCount(): number {
  const l = useCartLines();
  return l.reduce((n, x) => n + x.quantity, 0);
}

/** Quantity of one product already in the cart (0 on the server and before hydration). */
export function useQuantityInCart(productId: string): number {
  return useCartLines().find((l) => l.productId === productId)?.quantity ?? 0;
}
