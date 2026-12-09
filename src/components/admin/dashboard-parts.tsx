import Link from "next/link";
import type { ReactNode } from "react";
import { AdminIcon } from "./admin-icon";
import type { IconName } from "./nav-config";
import { barPercent, stockSegments, type StockCounts } from "@/lib/admin/dashboard-figures";
import { formatMoney } from "@/lib/money";

/** The staggered rise used on the Overview: 60ms apart, never more than three steps. */
export const rise = (i: number) => ({ animationDelay: `${Math.min(i, 3) * 60}ms` });

const cardClass = "rounded-[1rem] border border-line bg-paper shadow-[0_1px_2px_rgb(14_29_56/0.04),0_4px_14px_rgb(14_29_56/0.04)]";

/** A white card with a title, a quiet line under it and an optional link on the right. */
export function Card({
  title,
  sub,
  href,
  hrefLabel,
  index = 0,
  children,
}: {
  title: string;
  sub?: string;
  href?: string;
  hrefLabel?: string;
  index?: number;
  children: ReactNode;
}) {
  return (
    <section aria-label={title} style={rise(index)} className={`fade-up ${cardClass}`}>
      <div className="flex items-start justify-between gap-4 px-5 pt-5">
        <div className="min-w-0">
          <h2 className="text-base font-semibold text-ink">{title}</h2>
          {sub ? <p className="mt-0.5 text-sm text-ink-muted">{sub}</p> : null}
        </div>
        {href ? (
          <Link
            href={href}
            className="inline-flex min-h-11 shrink-0 items-center gap-1 text-sm font-medium text-enamel underline-offset-4 hover:underline"
          >
            {hrefLabel ?? "See all"}
            <AdminIcon name="right" className="size-4" />
          </Link>
        ) : null}
      </div>
      <div className="px-5 pb-5 pt-4">{children}</div>
    </section>
  );
}

/** A big number with a label and one line of context. */
export function StatCard({
  label,
  value,
  note,
  icon,
  index,
}: {
  label: string;
  value: string;
  note: string;
  icon: IconName;
  index: number;
}) {
  return (
    <article style={rise(index)} className={`fade-up ${cardClass} p-5`}>
      <div className="flex items-center gap-2.5 text-sm font-medium text-ink-muted">
        <span className="flex size-8 items-center justify-center rounded-[0.625rem] bg-enamel-tint text-enamel">
          <AdminIcon name={icon} className="size-[1.125rem]" />
        </span>
        {label}
      </div>
      <p className="mt-3 text-[clamp(1.5rem,1.2rem+1vw,2rem)] font-bold leading-none tracking-tight text-ink tabular-nums">{value}</p>
      <p className="mt-2 text-[0.8125rem] text-ink-muted">{note}</p>
    </article>
  );
}

const tileTone = {
  blue: { chip: "bg-enamel-tint text-enamel", number: "text-ink" },
  brass: { chip: "bg-brass-tint text-brass-deep", number: "text-ink" },
  red: { chip: "bg-pepper-tint text-pepper", number: "text-pepper" },
} as const;

/** One step of the order pipeline: a count that links to the orders waiting at that step. */
export function PipelineTile({
  label,
  value,
  href,
  icon,
  tone,
  index,
}: {
  label: string;
  value: number;
  href: string;
  icon: IconName;
  tone: keyof typeof tileTone;
  index: number;
}) {
  const t = tileTone[tone];
  return (
    <Link
      href={href}
      style={rise(index)}
      className={`fade-up group flex min-h-[4.5rem] items-center gap-3 px-4 py-3.5 transition-[transform,border-color] duration-150 hover:-translate-y-0.5 hover:border-line-strong ${cardClass}`}
    >
      <span className={`flex size-10 shrink-0 items-center justify-center rounded-xl ${t.chip}`}>
        <AdminIcon name={icon} />
      </span>
      <span className="min-w-0">
        <span className={`block text-[1.75rem] font-bold leading-none tracking-tight tabular-nums ${t.number}`}>{value}</span>
        <span className="mt-1 block text-[0.8125rem] leading-snug text-ink-muted">{label}</span>
      </span>
    </Link>
  );
}

/**
 * Horizontal bars comparing today with a typical day. Each bar's text is also in the page, so the picture
 * adds to the numbers and never replaces them.
 */
export function PaceBars({ rows }: { rows: readonly { key: string; label: string; value: number }[] }) {
  const max = Math.max(...rows.map((r) => r.value), 0);
  return (
    <ul className="grid gap-4">
      {rows.map((r, i) => (
        <li key={r.key}>
          <div className="mb-1.5 flex items-baseline justify-between gap-3 text-sm">
            <span className="text-ink-muted">{r.label}</span>
            <span className="font-semibold tabular-nums text-ink">{formatMoney(r.value)}</span>
          </div>
          <div className="h-3 overflow-hidden rounded-full bg-surface" aria-hidden="true">
            <div
              className={`bar-grow h-full rounded-full ${i === 0 ? "bg-brass" : "bg-enamel"}`}
              style={{ width: `${barPercent(r.value, max)}%`, animationDelay: `${i * 60}ms` }}
            />
          </div>
        </li>
      ))}
    </ul>
  );
}

const segTone = {
  good: { bar: "bg-leaf", dot: "bg-leaf" },
  low: { bar: "bg-brass", dot: "bg-brass" },
  out: { bar: "bg-pepper", dot: "bg-pepper" },
} as const;

/** A single stacked bar showing how the live products split by stock, with the numbers underneath. */
export function StockHealth({ counts }: { counts: StockCounts }) {
  const { total, segments } = stockSegments(counts);
  if (total === 0) return <p className="text-sm text-ink-muted">No live products yet.</p>;
  return (
    <div>
      <div className="flex h-3.5 gap-[3px] overflow-hidden rounded-full" aria-hidden="true">
        {segments
          .filter((s) => s.count > 0)
          .map((s) => (
            <div
              key={s.key}
              className={`bar-grow h-full rounded-full ${segTone[s.key].bar}`}
              style={{ width: `${s.percent}%` }}
            />
          ))}
      </div>
      <dl className="mt-4 grid grid-cols-3 gap-2">
        {segments.map((s) => (
          <div key={s.key} className="min-w-0">
            <dt className="flex items-center gap-1.5 text-[0.8125rem] text-ink-muted">
              <span aria-hidden="true" className={`size-2 shrink-0 rounded-full ${segTone[s.key].dot}`} />
              <span className="truncate">{s.label}</span>
            </dt>
            <dd className="text-xl font-bold tracking-tight tabular-nums text-ink">{s.count}</dd>
          </div>
        ))}
      </dl>
    </div>
  );
}

/** Colour is never the only signal: every chip carries its words. */
export function Chip({ tone, children }: { tone: "good" | "warn" | "neutral"; children: ReactNode }) {
  const styles = {
    good: "bg-leaf-tint text-leaf",
    warn: "bg-pepper-tint text-pepper",
    neutral: "bg-surface text-ink-muted",
  } as const;
  return (
    <span className={`inline-flex items-center whitespace-nowrap rounded-full px-2.5 py-0.5 text-xs font-semibold ${styles[tone]}`}>
      {children}
    </span>
  );
}
