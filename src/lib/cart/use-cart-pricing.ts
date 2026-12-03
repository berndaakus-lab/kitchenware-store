"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { priceCart } from "@/app/actions/cart";
import { reconcile, subtotalOf, type CartViewLine, type PricedProduct } from "./reconcile";
import { syncLines, useCartLines, type CartLine } from "./store";

type Fresh = { key: string; data: PricedProduct[]; notes: Record<string, string> };

/**
 * The cart as the customer should see it: stored lines checked against the server's current
 * prices and stock. While the check runs (or if it fails) the stored values are shown, so the cart
 * never looks empty or broken. Changes are explained in a note on the line and written back to
 * the stored cart. Display only: create_order prices the real order again.
 */
export function useCartPricing(enabled = true) {
  const stored = useCartLines();
  const [fresh, setFresh] = useState<Fresh | null>(null);
  const [failed, setFailed] = useState(false);
  const [nonce, setNonce] = useState(0);
  const latest = useRef<CartLine[]>(stored);
  useEffect(() => {
    latest.current = stored;
  });

  const idsKey = useMemo(() => [...new Set(stored.map((l) => l.productId))].sort().join(","), [stored]);

  useEffect(() => {
    if (!enabled || !idsKey) return;
    let cancelled = false;
    priceCart(idsKey.split(","))
      .then((data) => {
        if (cancelled) return;
        const result = reconcile(latest.current, data);
        const notes: Record<string, string> = {};
        for (const l of result.lines) if (l.note) notes[l.productId] = l.note;
        syncLines(result.updates);
        setFailed(false);
        setFresh({ key: idsKey, data, notes });
      })
      .catch(() => {
        if (!cancelled) setFailed(true);
      });
    return () => {
      cancelled = true;
    };
  }, [enabled, idsKey, nonce]);

  const refresh = useCallback(() => setNonce((n) => n + 1), []);

  return useMemo(() => {
    const current = enabled && fresh && fresh.key === idsKey ? fresh : null;
    let lines: CartViewLine[];
    if (current) {
      lines = reconcile(stored, current.data).lines.map((l) => ({
        ...l,
        note: l.state === "unavailable" ? l.note : (current.notes[l.productId] ?? l.note),
      }));
    } else {
      lines = stored.map((l) => ({ ...l, unitMinor: l.priceMinor, compareAtMinor: null, state: "ok" as const }));
    }
    const status: "loading" | "ready" | "error" = stored.length === 0 || current ? "ready" : failed ? "error" : "loading";
    return {
      lines,
      status,
      subtotalMinor: subtotalOf(lines),
      itemCount: lines.reduce((n, l) => (l.state === "ok" ? n + l.quantity : n), 0),
      hasUnavailable: lines.some((l) => l.state === "unavailable"),
      refresh,
    };
  }, [enabled, fresh, failed, idsKey, stored, refresh]);
}
