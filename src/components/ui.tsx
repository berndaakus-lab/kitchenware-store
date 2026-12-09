import type { ReactNode } from "react";

type ButtonVariant = "primary" | "secondary" | "danger" | "ghost";

const base =
  "btn-motion inline-flex min-h-11 items-center justify-center gap-2 rounded-md px-5 text-[0.9375rem] font-semibold disabled:cursor-not-allowed disabled:opacity-50";

const variants: Record<ButtonVariant, string> = {
  primary: "bg-enamel text-on-enamel hover:bg-enamel-strong",
  secondary: "border border-ink bg-transparent text-ink hover:bg-surface",
  danger: "border border-pepper bg-transparent text-pepper hover:bg-pepper hover:text-on-enamel",
  ghost: "text-ink hover:bg-surface",
};

/** Class names for a button or a link that should look like one. */
export function buttonClass(variant: ButtonVariant = "primary", extra = ""): string {
  return `${base} ${variants[variant]} ${extra}`.trim();
}

export const inputClass =
  "block min-h-11 w-full rounded-md border border-line-strong bg-paper px-3 py-2 text-base text-ink placeholder:text-ink-muted disabled:opacity-60";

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
    <p role={kind === "error" ? "alert" : "status"} className={`fade-up rounded-md border bg-surface px-4 py-3 text-sm ${tone}`}>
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

export function PageHeader({ title, children }: { title: string; children?: ReactNode }) {
  return (
    <div className="mb-6 flex flex-wrap items-center justify-between gap-3">
      <h1 className="text-title">{title}</h1>
      {children ? <div className="flex flex-wrap items-center gap-2">{children}</div> : null}
    </div>
  );
}
