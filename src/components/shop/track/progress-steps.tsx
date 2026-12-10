import { formatDateTime } from "@/lib/admin/format";
import type { trackingSteps } from "@/lib/orders/tracking";

type Step = ReturnType<typeof trackingSteps>[number];

/** Five steps in a row on wide screens, a column on phones. The current step is announced, not only coloured. */
export function ProgressSteps({ steps }: { steps: Step[] }) {
  return (
    <ol aria-label="Order progress" className="grid gap-0 sm:grid-cols-5 sm:gap-2">
      {steps.map((s, i) => {
        const last = i === steps.length - 1;
        return (
          <li
            key={s.key}
            aria-current={s.state === "now" ? "step" : undefined}
            className="relative pb-4 pl-9 text-sm sm:pb-0 sm:pl-0 sm:pt-8"
          >
            {last ? null : (
              <span
                aria-hidden="true"
                className={`absolute left-[9px] top-6 bottom-0 w-[3px] rounded-full sm:left-0 sm:right-[-8px] sm:top-[9px] sm:bottom-auto sm:h-[3px] sm:w-auto ${
                  s.state === "done" ? "bg-enamel" : s.state === "now" ? "bg-linear-to-b from-enamel from-50% to-line to-50% sm:bg-linear-to-r" : "bg-line"
                }`}
              />
            )}
            <span
              aria-hidden="true"
              className={`absolute left-0 top-0 grid size-[21px] place-items-center rounded-full border-2 ${
                s.state === "done"
                  ? "border-enamel bg-enamel text-on-enamel"
                  : s.state === "now"
                    ? "border-enamel bg-paper shadow-[0_0_0_5px_var(--enamel-tint)]"
                    : "border-line bg-paper"
              }`}
            >
              {s.state === "done" ? (
                <svg viewBox="0 0 12 12" className="size-3" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                  <path d="M2.5 6.5 5 9l4.5-6" />
                </svg>
              ) : s.state === "now" ? (
                <span className="size-[9px] rounded-full bg-enamel" />
              ) : null}
            </span>
            <strong className="block font-semibold">{s.label}</strong>
            <span className="text-ink-muted">
              {s.at ? formatDateTime(s.at) : s.state === "next" && steps[i - 1]?.state === "now" ? "Next" : ""}
              {s.state === "now" ? <span className="sr-only"> (current step)</span> : null}
            </span>
          </li>
        );
      })}
    </ol>
  );
}
