/** Small, pure calculations behind the Overview charts. Everything here comes from numbers the shop already has. */

export type SalesFigures = { today: number; last7: number; last30: number };

/** Sales (in pesewas) as a daily pace, so "today" can be compared with a typical recent day. */
export function dailyPace({ today, last7, last30 }: SalesFigures) {
  return [
    { key: "today", label: "Today so far", value: today },
    { key: "avg7", label: "Average day, last 7 days", value: Math.round(last7 / 7) },
    { key: "avg30", label: "Average day, last 30 days", value: Math.round(last30 / 30) },
  ] as const;
}

/** Width of a bar as a percentage of the largest value. A non-zero value always shows a sliver. */
export function barPercent(value: number, max: number): number {
  if (max <= 0 || value <= 0) return 0;
  return Math.max(3, Math.min(100, Math.round((value / max) * 100)));
}

export type StockCounts = { live: number; low: number; out: number };

/**
 * Splits the live products into good supply, running low and out of stock. Products that don't track stock
 * count as good supply, because they can't run out.
 */
export function stockSegments({ live, low, out }: StockCounts) {
  const safeLow = Math.max(0, low);
  const safeOut = Math.max(0, out);
  const good = Math.max(0, live - safeLow - safeOut);
  const total = good + safeLow + safeOut;
  const pct = (n: number) => (total === 0 ? 0 : (n / total) * 100);
  return {
    total,
    segments: [
      { key: "good", label: "In good supply", count: good, percent: pct(good) },
      { key: "low", label: "Running low", count: safeLow, percent: pct(safeLow) },
      { key: "out", label: "Out of stock", count: safeOut, percent: pct(safeOut) },
    ] as const,
  };
}

export type Change = { kind: "none" } | { kind: "flat" } | { kind: "up" | "down"; percent: number };

/** How much `current` differs from `previous`, as a whole percent. With nothing earlier to compare, says so instead of inventing a figure. */
export function percentChange(current: number, previous: number): Change {
  if (!(previous > 0)) return { kind: "none" };
  const percent = Math.round(((current - previous) / previous) * 100);
  if (percent === 0) return { kind: "flat" };
  return { kind: percent > 0 ? "up" : "down", percent: Math.abs(percent) };
}

/** The words for a change chip, e.g. "Up 12% on last week". */
export function changeLabel(change: Change, against: string): string {
  if (change.kind === "none") return "No earlier figure to compare";
  if (change.kind === "flat") return `Same as ${against}`;
  return `${change.kind === "up" ? "Up" : "Down"} ${change.percent}% on ${against}`;
}

/**
 * Turns daily values into the outline and fill of an area chart drawn in a `width` by `height` box, oldest
 * value on the left. A flat line of zeros sits on the baseline.
 */
export function trendPaths(values: readonly number[], width: number, height: number, pad = 4) {
  const max = Math.max(...values, 0);
  const inner = height - pad * 2;
  const step = values.length > 1 ? width / (values.length - 1) : 0;
  const pts = values.map((v, i) => ({
    x: values.length > 1 ? i * step : width / 2,
    y: max > 0 ? pad + inner - (v / max) * inner : pad + inner,
  }));
  const f = (n: number) => Math.round(n * 10) / 10;
  const line = pts.map((p, i) => `${i === 0 ? "M" : "L"}${f(p.x)} ${f(p.y)}`).join(" ");
  const area = pts.length ? `${line} L${f(pts[pts.length - 1].x)} ${height} L${f(pts[0].x)} ${height} Z` : "";
  return { line, area, max };
}

const ACTIVITY_TEXT: Record<string, string> = {
  pending_payment: "Order placed",
  paid: "Payment received",
  processing: "Being prepared",
  dispatched: "Sent out",
  delivered: "Delivered",
  cancelled: "Cancelled",
  refunded: "Refunded",
};

/** What an order event reads as in the activity feed. */
export const activityText = (toStatus: string) => ACTIVITY_TEXT[toStatus] ?? toStatus;
