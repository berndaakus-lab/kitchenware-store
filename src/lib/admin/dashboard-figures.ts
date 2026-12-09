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
