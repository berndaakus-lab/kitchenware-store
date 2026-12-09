import Link from "next/link";
import type { ReactNode } from "react";
import { AdminIcon } from "./admin-icon";
import { ORDER_STEPS, orderStepIndex } from "@/lib/admin/orders";
import type { OrderStatus } from "@/lib/orders/status";

/** Shared look for the admin pages: rounded white cards, tint chips, pill filters, empty states. */

export const cardClass =
  "rounded-[1rem] border border-line bg-paper shadow-[0_1px_2px_rgb(14_29_56/0.04),0_4px_14px_rgb(14_29_56/0.04)]";

/** A white card with an optional heading and an optional action on the right. */
export function Panel({
  title,
  sub,
  action,
  id,
  className = "",
  children,
}: {
  title?: string;
  sub?: string;
  action?: ReactNode;
  id?: string;
  className?: string;
  children: ReactNode;
}) {
  const headingId = id ? `${id}-heading` : undefined;
  return (
    <section aria-labelledby={title ? headingId : undefined} className={`${cardClass} ${className}`}>
      {title ? (
        <div className="flex items-start justify-between gap-4 px-5 pt-5">
          <div className="min-w-0">
            <h2 id={headingId} className="text-base font-semibold text-ink">
              {title}
            </h2>
            {sub ? <p className="mt-0.5 text-sm text-ink-muted">{sub}</p> : null}
          </div>
          {action}
        </div>
      ) : null}
      <div className={`px-5 pb-5 ${title ? "pt-4" : "pt-5"}`}>{children}</div>
    </section>
  );
}

/** Colour is never the only signal: every chip carries its words. */
export function Chip({ tone, children }: { tone: "good" | "warn" | "neutral" | "info"; children: ReactNode }) {
  const styles = {
    good: "bg-leaf-tint text-leaf",
    warn: "bg-pepper-tint text-pepper",
    neutral: "bg-surface text-ink-muted",
    info: "bg-enamel-tint text-enamel",
  } as const;
  return (
    <span className={`inline-flex items-center whitespace-nowrap rounded-full px-2.5 py-0.5 text-xs font-semibold ${styles[tone]}`}>
      {children}
    </span>
  );
}

/** A row of pill links used as filters. The current one is filled. Scrolls sideways on a phone. */
export function FilterPills({
  label,
  items,
}: {
  label: string;
  items: { href: string; label: string; current: boolean }[];
}) {
  return (
    <nav aria-label={label} className="-mx-1 flex gap-1.5 overflow-x-auto px-1 pb-1">
      {items.map((item) => (
        <Link
          key={item.href + item.label}
          href={item.href}
          aria-current={item.current ? "page" : undefined}
          className={`inline-flex min-h-11 shrink-0 items-center whitespace-nowrap rounded-full border px-4 text-sm font-medium transition-colors duration-150 ${
            item.current
              ? "border-enamel bg-enamel text-on-enamel"
              : "border-line bg-paper text-ink-muted hover:border-line-strong hover:text-ink"
          }`}
        >
          {item.label}
        </Link>
      ))}
    </nav>
  );
}

/** Shown where a list has nothing in it. Says what to do next instead of leaving a blank. */
export function EmptyState({ title, children, action }: { title: string; children?: ReactNode; action?: ReactNode }) {
  return (
    <div className="flex flex-col items-center gap-2 px-4 py-10 text-center">
      <span className="flex size-12 items-center justify-center rounded-2xl bg-enamel-tint text-enamel">
        <AdminIcon name="box" className="size-6" />
      </span>
      <p className="mt-1 font-semibold text-ink">{title}</p>
      {children ? <p className="max-w-prose text-sm text-ink-muted">{children}</p> : null}
      {action ? <div className="mt-2">{action}</div> : null}
    </div>
  );
}

/**
 * Where an order is on its way, as a row of steps. A numbered list for assistive tech, with the current
 * step marked, so the picture is never the only source of the information.
 */
export function OrderStepper({ status }: { status: OrderStatus }) {
  const at = orderStepIndex(status);
  if (at < 0) return null;
  return (
    <ol aria-label="Order progress" className="grid grid-cols-5 gap-1">
      {ORDER_STEPS.map((step, i) => {
        const done = i < at;
        const current = i === at;
        return (
          <li key={step.status} aria-current={current ? "step" : undefined} className="flex min-w-0 flex-col items-center gap-2 text-center">
            <span className="flex w-full items-center">
              <span className={`h-0.5 flex-1 ${i === 0 ? "bg-transparent" : i <= at ? "bg-enamel" : "bg-line"}`} />
              <span
                aria-hidden="true"
                className={`flex size-7 shrink-0 items-center justify-center rounded-full border-2 text-xs font-bold ${
                  done
                    ? "border-enamel bg-enamel text-on-enamel"
                    : current
                      ? "border-brass bg-brass-tint text-brass-deep"
                      : "border-line bg-paper text-ink-muted"
                }`}
              >
                {done ? <AdminIcon name="check" className="size-3.5" /> : i + 1}
              </span>
              <span className={`h-0.5 flex-1 ${i === ORDER_STEPS.length - 1 ? "bg-transparent" : i < at ? "bg-enamel" : "bg-line"}`} />
            </span>
            <span className={`text-xs leading-tight sm:text-[0.8125rem] ${current ? "font-semibold text-ink" : "text-ink-muted"}`}>
              {step.label}
              {done ? <span className="sr-only"> (done)</span> : null}
              {current ? <span className="sr-only"> (current step)</span> : null}
            </span>
          </li>
        );
      })}
    </ol>
  );
}

/** A small label and value pair for facts such as "Deliver to". */
export function Fact({ label, children }: { label: string; children: ReactNode }) {
  return (
    <div className="grid gap-0.5 sm:grid-cols-[8rem_1fr] sm:gap-4">
      <dt className="text-sm text-ink-muted">{label}</dt>
      <dd className="whitespace-pre-line text-sm">{children}</dd>
    </div>
  );
}
