import type { ReactNode } from "react";

type ButtonVariant = "primary" | "secondary" | "danger" | "ghost";

const base =
  "btn-motion inline-flex min-h-11 items-center justify-center gap-2 rounded-button px-5 text-[0.9375rem] font-semibold hover:-translate-y-px disabled:cursor-not-allowed disabled:opacity-50 disabled:hover:translate-y-0";

const variants: Record<ButtonVariant, string> = {
  primary: "btn-face-primary bg-enamel text-on-enamel hover:bg-enamel-strong",
  secondary: "btn-face-quiet border border-line-strong bg-paper text-ink hover:border-ink hover:bg-surface",
  danger: "btn-face-quiet border border-pepper bg-paper text-pepper hover:bg-pepper hover:text-on-enamel",
  ghost: "text-ink hover:bg-surface",
};

/** Class names for a button or a link that should look like one. */
export function buttonClass(variant: ButtonVariant = "primary", extra = ""): string {
  return `${base} ${variants[variant]} ${extra}`.trim();
}

export const inputClass =
  "block min-h-11 w-full rounded-button border border-line-strong bg-paper px-3 py-2 text-base text-ink placeholder:text-ink-muted disabled:opacity-60";

export function Field({
  label,
  name,
  error,
  hint,
  children,
}: {
  label: string;
  name: string;
  error?: string;
  hint?: string;
  children: ReactNode;
}) {
  return (
    <div className="flex flex-col gap-1.5">
      <label htmlFor={name} className="text-sm font-medium">
        {label}
      </label>
      {children}
      {hint && !error ? (
        <p id={`${name}-hint`} className="text-sm text-ink-muted">
          {hint}
        </p>
      ) : null}
      {error ? (
        <p id={`${name}-error`} role="alert" className="text-sm text-pepper">
          {error}
        </p>
      ) : null}
    </div>
  );
}

/** aria props that tie an input to its hint and error text. */
export function describedBy(name: string, error?: string, hint?: string) {
  const id = error ? `${name}-error` : hint ? `${name}-hint` : undefined;
  return { "aria-describedby": id, "aria-invalid": error ? true : undefined } as const;
}

export function Notice({ kind, children }: { kind: "error" | "success" | "info"; children: ReactNode }) {
  const tone =
    kind === "error"
      ? "border-pepper text-pepper"
      : kind === "success"
        ? "border-enamel text-enamel"
        : "border-line-strong text-ink";
  return (
    <p role={kind === "error" ? "alert" : "status"} className={`fade-up rounded-xl border bg-surface px-4 py-3 text-sm ${tone}`}>
      {children}
    </p>
  );
}

export function Badge({ tone = "neutral", children }: { tone?: "neutral" | "good" | "warn"; children: ReactNode }) {
  const styles = {
    neutral: "border-line-strong text-ink-muted",
    good: "border-enamel text-enamel",
    warn: "border-pepper text-pepper",
  } as const;
  return (
    <span className={`inline-block whitespace-nowrap rounded-sm border px-2 py-0.5 text-xs font-medium ${styles[tone]}`}>
      {children}
    </span>
  );
}

/**
 * Title block at the top of every admin page: a brass tick, the title, an optional line of help, and
 * the page's main actions on the right. Reusable: pass `description` for a one-line explanation.
 */
export function PageHeader({
  title,
  description,
  media,
  children,
}: {
  title: string;
  description?: string;
  /** Something to show beside the title, such as an `Avatar`. */
  media?: ReactNode;
  children?: ReactNode;
}) {
  return (
    <header className="mb-8 flex flex-wrap items-end justify-between gap-x-6 gap-y-4 border-b border-line pb-6">
      <div className="flex min-w-0 items-center gap-4">
        {media}
        <div className="min-w-0 max-w-prose">
          <span aria-hidden="true" className="mb-3 block h-0.5 w-10 bg-brass" />
          <h1 className="text-title">{title}</h1>
          {description ? <p className="mt-2 text-ink-muted">{description}</p> : null}
        </div>
      </div>
      {children ? <div className="flex flex-wrap items-center gap-2">{children}</div> : null}
    </header>
  );
}

/**
 * Small loading mark built from the logo: a gold swoosh that orbits a leaf, around a tiny pot with a gold lid
 * knob and handles. From 24px up the pot shows; smaller (inside buttons) it is just the swoosh and leaf.
 * Pass `label` to announce it; otherwise it is decoration next to text.
 */
export function Spinner({ size = 20, label, className = "" }: { size?: number; label?: string; className?: string }) {
  const pot = size >= 24;
  return (
    <svg
      viewBox="0 0 48 48"
      width={size}
      height={size}
      role={label ? "img" : undefined}
      aria-label={label}
      aria-hidden={label ? undefined : true}
      className={`shrink-0 ${className}`}
    >
      <circle cx="24" cy="24" r="20" fill="none" stroke="currentColor" strokeOpacity="0.16" strokeWidth="3.5" />
      <g className="spinner-orbit">
        <circle cx="24" cy="24" r="20" fill="none" stroke="var(--brass)" strokeWidth="3.5" strokeLinecap="round" strokeDasharray="34 92" />
        <ellipse cx="21.4" cy="43.9" rx="3.6" ry="2" transform="rotate(-8 21.4 43.9)" fill="var(--leaf)" />
      </g>
      {pot ? (
        <g>
          <rect x="16" y="23" width="16" height="10" rx="2" fill="var(--leaf)" />
          <path d="M15 23 Q24 15.5 33 23 Z" fill="var(--leaf)" />
          <circle cx="24" cy="17.2" r="1.7" fill="var(--brass)" />
          <rect x="12.5" y="25" width="3.5" height="2.2" rx="1" fill="var(--brass)" />
          <rect x="32" y="25" width="3.5" height="2.2" rx="1" fill="var(--brass)" />
        </g>
      ) : null}
    </svg>
  );
}

/** Spinner plus words, for a button that is working: `{pending ? <Busy>Saving…</Busy> : "Save"}`. */
export function Busy({ children }: { children: ReactNode }) {
  return (
    <span className="inline-flex items-center gap-2">
      <Spinner size={18} />
      {children}
    </span>
  );
}

/** A centred loading mark with a short line, for a page or panel that is waiting for data. */
export function LoadingMark({ label = "Loading…", compact = false }: { label?: string; compact?: boolean }) {
  return (
    <div role="status" className={`flex flex-col items-center justify-center gap-3 text-ink-muted ${compact ? "pb-6 pt-2" : "py-10"}`}>
      <Spinner size={compact ? 32 : 40} />
      <span className="text-sm">{label}</span>
    </div>
  );
}
