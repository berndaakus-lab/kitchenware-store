import { formatMoney } from "@/lib/money";
import type { CartLine } from "./store";

/** What the server reports about a product right now. */
export type PricedProduct = {
  id: string;
  slug: string;
  name: string;
  priceMinor: number;
  compareAtMinor: number | null;
  stockQuantity: number;
  trackInventory: boolean;
  isAvailable: boolean;
  image: string | null;
};

export type CartViewLine = CartLine & {
  /** Unit price to charge now (the server's price once known). */
  unitMinor: number;
  compareAtMinor: number | null;
  state: "ok" | "unavailable";
  /** Why the line changed or cannot be bought, in plain words. */
  note?: string;
};

const HARD_MAX = 99;

/**
 * Compare what the browser remembers with what the server says now.
 * - Prices follow the server; a change is explained, never silent.
 * - Quantities are lowered to stock.
 * - Products that are gone, switched off or sold out are flagged and excluded from the total.
 * Display only: the server prices the real order again at checkout.
 */
export function reconcile(lines: CartLine[], priced: PricedProduct[]) {
  const byId = new Map(priced.map((p) => [p.id, p]));
  const updates: Record<string, Partial<Pick<CartLine, "priceMinor" | "max" | "name" | "image" | "quantity" | "slug">>> = {};

  const view: CartViewLine[] = lines.map((line) => {
    const p = byId.get(line.productId);
    if (!p) {
      return { ...line, unitMinor: line.priceMinor, compareAtMinor: null, state: "unavailable", note: "No longer available" };
    }
    if (!p.isAvailable) {
      return { ...line, unitMinor: p.priceMinor, compareAtMinor: p.compareAtMinor, state: "unavailable", note: "Currently unavailable" };
    }
    const max = p.trackInventory ? Math.max(p.stockQuantity, 0) : null;
    if (max === 0) {
      return { ...line, max, unitMinor: p.priceMinor, compareAtMinor: p.compareAtMinor, state: "unavailable", note: "Out of stock" };
    }

    const cap = Math.min(max ?? HARD_MAX, HARD_MAX);
    const quantity = Math.min(line.quantity, cap);
    const notes: string[] = [];
    if (p.priceMinor !== line.priceMinor) notes.push(`Price changed from ${formatMoney(line.priceMinor)} to ${formatMoney(p.priceMinor)}`);
    if (quantity < line.quantity) notes.push(`Only ${cap} available, quantity lowered`);

    updates[line.productId] = { priceMinor: p.priceMinor, max, name: p.name, image: p.image, slug: p.slug, quantity };
    return {
      ...line,
      name: p.name,
      slug: p.slug,
      image: p.image,
      max,
      quantity,
      unitMinor: p.priceMinor,
      compareAtMinor: p.compareAtMinor,
      state: "ok",
      note: notes.length ? notes.join(". ") : undefined,
    };
  });

  return { lines: view, updates, subtotalMinor: subtotalOf(view) };
}

/** Sum of lines that can be bought. */
export function subtotalOf(lines: Pick<CartViewLine, "unitMinor" | "quantity" | "state">[]): number {
  return lines.reduce((sum, l) => (l.state === "ok" ? sum + l.unitMinor * l.quantity : sum), 0);
}
