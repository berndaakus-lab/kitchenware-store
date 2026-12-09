"use client";

const button =
  "btn-motion inline-flex size-11 items-center justify-center text-lg hover:bg-surface disabled:opacity-40";

/** Minus, number, plus. Capped at `max` (null = no stock cap). */
export function QuantityStepper({
  value,
  max,
  onChange,
  label,
}: {
  value: number;
  max: number | null;
  onChange: (next: number) => void;
  label: string;
}) {
  const top = Math.min(max ?? 99, 99);
  return (
    <div role="group" aria-label={label} className="inline-flex items-center overflow-hidden rounded-button border border-line-strong">
      <button type="button" className={button} aria-label="Decrease quantity" disabled={value <= 1} onClick={() => onChange(value - 1)}>
        <span aria-hidden="true">−</span>
      </button>
      <span className="min-w-8 text-center text-base tabular-nums" aria-live="polite">
        {value}
      </span>
      <button type="button" className={button} aria-label="Increase quantity" disabled={value >= top} onClick={() => onChange(value + 1)}>
        <span aria-hidden="true">+</span>
      </button>
    </div>
  );
}
