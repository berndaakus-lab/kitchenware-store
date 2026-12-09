import type { ReactNode } from "react";

/**
 * The title block at the top of a shop listing: a soft panel with a gold tick, the title, a line of
 * description and, optionally, something on the right (a count, a link). One h1 per page.
 */
export function PageBanner({ title, description, children }: { title: string; description?: string | null; children?: ReactNode }) {
  return (
    <header className="mb-8 flex flex-wrap items-end justify-between gap-x-8 gap-y-4 rounded-3xl bg-surface px-6 py-8 sm:px-10 sm:py-10">
      <div className="min-w-0">
        <span aria-hidden="true" className="mb-4 block h-0.5 w-12 bg-brass" />
        <h1 className="text-title">{title}</h1>
        {description ? <p className="mt-3 max-w-[56ch] text-ink-muted">{description}</p> : null}
      </div>
      {children ? <div className="shrink-0">{children}</div> : null}
    </header>
  );
}
