"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { Suspense, use } from "react";
import { AdminIcon } from "./admin-icon";
import { NAV_GROUPS, isCurrent, type CountKey } from "./nav-config";
import type { ShellCounts } from "@/lib/admin/shell-counts";

export type CountsPromise = Promise<ShellCounts | null>;

const COUNT_LABEL: Record<CountKey, string> = {
  orders: "to prepare",
  stock: "low or out of stock",
  attention: "", // the bell's own label already says what the number is
};

function pick(counts: ShellCounts | null, key: CountKey): number {
  if (!counts) return 0;
  if (key === "orders") return counts.toPrepare;
  if (key === "stock") return counts.stockAlerts;
  return counts.needsAttention;
}

function Pill({ counts, countKey, className }: { counts: CountsPromise; countKey: CountKey; className: string }) {
  const n = pick(use(counts), countKey);
  if (n <= 0) return null;
  return (
    <span className={className}>
      {n > 99 ? "99+" : n}
      <span className="sr-only"> {COUNT_LABEL[countKey]}</span>
    </span>
  );
}

/** A count that streams in after the page: nothing shows while it loads or if it could not be read. */
export function CountPill(props: { counts: CountsPromise; countKey: CountKey; className: string }) {
  return (
    <Suspense fallback={null}>
      <Pill {...props} />
    </Suspense>
  );
}

/**
 * The grouped section links. `rail` is the sidebar, which shrinks to icons between 760px and 1099px;
 * the labels stay in the page for screen readers. In the phone drawer `rail` is false.
 */
export function NavLinks({ counts, rail, onNavigate }: { counts: CountsPromise; rail: boolean; onNavigate?: () => void }) {
  const pathname = usePathname();
  return (
    <nav aria-label="Admin sections" className="flex flex-col gap-4">
      {NAV_GROUPS.map((group) => (
        <div
          key={group.label}
          className={`flex flex-col gap-0.5 ${rail ? "min-[760px]:max-[1099px]:border-t min-[760px]:max-[1099px]:border-white/15 min-[760px]:max-[1099px]:pt-3 min-[760px]:max-[1099px]:first:border-0 min-[760px]:max-[1099px]:first:pt-0" : ""}`}
        >
          <p
            className={`mx-3 mb-1.5 text-[0.6875rem] font-semibold uppercase tracking-[0.14em] text-on-navy-muted ${rail ? "min-[760px]:max-[1099px]:sr-only" : ""}`}
          >
            {group.label}
          </p>
          {group.items.map((item) => {
            const current = isCurrent(pathname, item.href);
            return (
              <Link
                key={item.href}
                href={item.href}
                onClick={onNavigate}
                aria-current={current ? "page" : undefined}
                className={`relative flex min-h-11 items-center gap-3 rounded-[0.625rem] px-3 text-sm font-medium transition-colors duration-150 ${
                  rail ? "min-[760px]:max-[1099px]:justify-center min-[760px]:max-[1099px]:px-0" : ""
                } ${
                  current
                    ? "bg-white/12 font-semibold text-white before:absolute before:inset-y-2.5 before:-left-3.5 before:w-1 before:rounded-r before:bg-brass"
                    : "text-on-navy-muted hover:bg-white/8 hover:text-white"
                } ${current && rail ? "min-[760px]:max-[1099px]:before:-left-2.5" : ""}`}
              >
                <AdminIcon name={item.icon} />
                <span className={rail ? "min-[760px]:max-[1099px]:sr-only" : ""}>{item.label}</span>
                {item.count ? (
                  <CountPill
                    counts={counts}
                    countKey={item.count}
                    className={`ml-auto min-w-6 rounded-full bg-brass px-2 py-px text-center text-xs font-bold text-ink ${
                      rail
                        ? "min-[760px]:max-[1099px]:absolute min-[760px]:max-[1099px]:right-0.5 min-[760px]:max-[1099px]:top-0.5 min-[760px]:max-[1099px]:ml-0 min-[760px]:max-[1099px]:min-w-[1.125rem] min-[760px]:max-[1099px]:px-1 min-[760px]:max-[1099px]:text-[0.6875rem] min-[760px]:max-[1099px]:leading-[1.125rem]"
                        : ""
                    }`}
                  />
                ) : null}
              </Link>
            );
          })}
        </div>
      ))}
    </nav>
  );
}
