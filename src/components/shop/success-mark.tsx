/** A checkmark that draws itself. Decorative: the message beside it carries the meaning. */
export function SuccessMark({ className = "" }: { className?: string }) {
  return (
    <svg aria-hidden="true" viewBox="0 0 24 24" className={`size-6 shrink-0 text-enamel ${className}`} fill="none">
      <circle cx="12" cy="12" r="10.5" stroke="currentColor" strokeWidth="1.5" opacity="0.35" />
      <path d="M7 12.5l3.2 3.2L17 8.8" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" className="draw-check" />
    </svg>
  );
}
