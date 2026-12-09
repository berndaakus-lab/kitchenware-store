import Link from "next/link";
import { Chip, FilterPills } from "./admin-ui";
import { Card } from "./dashboard-parts";
import { activityText, barPercent, changeLabel, trendPaths, type Change } from "@/lib/admin/dashboard-figures";
import type { Activity, BestSeller, SalesDay, StockChange } from "@/lib/admin/dashboard-charts";
import { formatDateTime } from "@/lib/admin/format";
import { formatMoney } from "@/lib/money";

const dayFormat = new Intl.DateTimeFormat("en-GH", { weekday: "short", day: "numeric", month: "short", timeZone: "UTC" });
/** "2026-12-09" as "Wed, 9 Dec". The date is already a Ghana day, so it is shown as it is, with no timezone shift. */
const shortDay = (day: string) => dayFormat.format(new Date(`${day}T00:00:00Z`));

/** A small chip saying how a figure compares with the period before it. Words carry the meaning; colour only backs them up. */
export function ChangeChip({ change, against }: { change: Change; against: string }) {
  const tone = change.kind === "up" ? "good" : change.kind === "down" ? "warn" : "neutral";
  return <Chip tone={tone}>{changeLabel(change, against)}</Chip>;
}

const RANGES = [7, 30] as const;
export type Range = (typeof RANGES)[number];
export const parseRange = (v: string | undefined): Range => (v === "7" ? 7 : 30);

/**
 * Daily sales as an area chart. It is a picture of numbers that are also written out: a sentence above says
 * the total and the best day, and "View as table" lists every day.
 */
export function SalesTrend({ rows, range }: { rows: readonly SalesDay[]; range: Range }) {
  const total = rows.reduce((s, r) => s + r.sales_minor, 0);
  const orders = rows.reduce((s, r) => s + r.paid_orders, 0);
  const best = rows.reduce<SalesDay | null>((b, r) => (r.sales_minor > (b?.sales_minor ?? 0) ? r : b), null);
  const { line, area } = trendPaths(rows.map((r) => r.sales_minor), 600, 160);
  const summary =
    total === 0
      ? `No sales in the last ${range} days yet.`
      : `${formatMoney(total)} from ${orders} paid ${orders === 1 ? "order" : "orders"} in the last ${range} days. Best day: ${shortDay(best!.day)}, ${formatMoney(best!.sales_minor)}.`;

  return (
    <Card index={1} title="Sales trend" sub="Money received each day, by Ghana date">
      <FilterPills
        label="Time range"
        items={RANGES.map((r) => ({ href: r === 30 ? "/admin" : `/admin?range=${r}`, label: `Last ${r} days`, current: r === range }))}
      />
      <p className="mt-3 text-sm text-ink">{summary}</p>
      <svg viewBox="0 0 600 160" preserveAspectRatio="none" role="img" aria-label={summary} className="mt-3 h-40 w-full text-enamel">
        {[4, 80, 156].map((y) => (
          <line key={y} x1="0" x2="600" y1={y} y2={y} className="stroke-line" strokeWidth="1" vectorEffect="non-scaling-stroke" />
        ))}
        <path d={area} fill="currentColor" fillOpacity="0.1" />
        <path d={line} fill="none" stroke="currentColor" strokeWidth="2" strokeLinejoin="round" vectorEffect="non-scaling-stroke" />
      </svg>
      <div className="mt-1 flex justify-between text-xs text-ink-muted" aria-hidden="true">
        <span>{rows[0] ? shortDay(rows[0].day) : ""}</span>
        <span>Today</span>
      </div>
      <details className="mt-4">
        <summary className="inline-flex min-h-11 cursor-pointer items-center text-sm font-medium text-enamel underline-offset-4 hover:underline">
          View as table
        </summary>
        <div tabIndex={0} role="region" aria-label="Daily sales table" className="mt-2 max-h-72 overflow-auto rounded-xl border border-line">
          <table className="w-full text-left text-sm">
            <thead className="sticky top-0 bg-surface text-ink-muted">
              <tr>
                <th scope="col" className="px-3 py-2 font-medium">Day</th>
                <th scope="col" className="px-3 py-2 text-right font-medium">Orders</th>
                <th scope="col" className="px-3 py-2 text-right font-medium">Sales</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-line">
              {[...rows].reverse().map((r) => (
                <tr key={r.day}>
                  <th scope="row" className="px-3 py-2 font-normal">{shortDay(r.day)}</th>
                  <td className="px-3 py-2 text-right tabular-nums">{r.paid_orders}</td>
                  <td className="px-3 py-2 text-right tabular-nums">{formatMoney(r.sales_minor)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </details>
    </Card>
  );
}

/** The five products that sold the most units, each with a bar on a shared scale. */
export function BestSellers({ rows, range }: { rows: readonly BestSeller[]; range: Range }) {
  const max = Math.max(0, ...rows.map((r) => r.units));
  return (
    <Card index={3} title="Best sellers" sub={`Most units sold in the last ${range} days`}>
      {rows.length === 0 ? (
        <p className="text-sm text-ink-muted">No sales in this period yet.</p>
      ) : (
        <ol className="grid gap-4">
          {rows.map((r, i) => (
            <li key={r.product_name}>
              <div className="flex items-baseline justify-between gap-3 text-sm">
                <span className="min-w-0 truncate font-medium">
                  <span className="text-ink-muted tabular-nums">{i + 1}. </span>
                  {r.product_name}
                </span>
                <span className="shrink-0 tabular-nums text-ink-muted">
                  {r.units} sold · {formatMoney(r.revenue_minor)}
                </span>
              </div>
              <div className="mt-1.5 h-2.5 overflow-hidden rounded-full bg-surface" aria-hidden="true">
                <div className="bar-grow h-full rounded-full bg-enamel" style={{ width: `${barPercent(r.units, max)}%` }} />
              </div>
            </li>
          ))}
        </ol>
      )}
    </Card>
  );
}

/** The newest things that happened to orders, with who made the change. */
export function ActivityFeed({ rows }: { rows: readonly Activity[] }) {
  return (
    <Card index={3} title="Recent activity" sub="The latest changes to orders">
      {rows.length === 0 ? (
        <p className="text-sm text-ink-muted">Nothing has happened yet.</p>
      ) : (
        <ul className="-mx-2 divide-y divide-line">
          {rows.map((a, i) => (
            <li key={`${a.order_id}-${a.at}-${i}`}>
              <Link
                href={`/admin/orders/${a.order_id}`}
                className="block rounded-xl px-2 py-3 transition-colors hover:bg-surface"
              >
                <span className="block font-medium">{activityText(a.to_status)}</span>
                <span className="block truncate text-sm text-ink-muted">
                  {a.customer_name} · <span className="tabular-nums">{a.order_number}</span>
                </span>
                <span className="block text-xs text-ink-muted">
                  {formatDateTime(a.at)} · {a.by_staff ? "You or your staff" : "Automatic"}
                </span>
              </Link>
            </li>
          ))}
        </ul>
      )}
    </Card>
  );
}

const REASON: Record<string, string> = {
  sale: "Sold",
  restock: "Restocked",
  adjustment: "Adjusted",
  return: "Returned",
  correction: "Corrected",
};

/** The latest stock changes across every product, for the Inventory screen. */
export function RecentStockChanges({ rows }: { rows: readonly StockChange[] }) {
  return (
    <Card index={2} title="Recent stock changes" sub="The latest movements across all products">
      {rows.length === 0 ? (
        <p className="text-sm text-ink-muted">No stock changes yet.</p>
      ) : (
        <ul className="-mx-2 divide-y divide-line">
          {rows.map((r, i) => (
            <li key={`${r.product_id}-${r.at}-${i}`}>
              <Link
                href={`/admin/products/${r.product_id}`}
                className="flex items-center justify-between gap-3 rounded-xl px-2 py-3 transition-colors hover:bg-surface"
              >
                <span className="min-w-0">
                  <span className="block truncate font-medium">{r.product_name}</span>
                  <span className="block text-sm text-ink-muted">
                    {REASON[r.reason] ?? r.reason} · {formatDateTime(r.at)}
                    {r.note ? ` · ${r.note}` : ""}
                  </span>
                </span>
                <Chip tone={r.delta > 0 ? "good" : "neutral"}>{r.delta > 0 ? `+${r.delta}` : String(r.delta)}</Chip>
              </Link>
            </li>
          ))}
        </ul>
      )}
    </Card>
  );
}
