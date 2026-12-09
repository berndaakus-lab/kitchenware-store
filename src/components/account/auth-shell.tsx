import type { ReactNode } from "react";
import { PageTransition } from "@/components/shop/page-transition";
import { LoadingMark } from "@/components/ui";

/** One narrow column for the sign-in, sign-up and password pages. */
export function AuthShell({ title, intro, children }: { title: string; intro?: string; children: ReactNode }) {
  return (
    <PageTransition>
      <div className="mx-auto w-full max-w-md px-5 pb-8 pt-10 sm:pt-16">
        <h1 className="text-title">{title}</h1>
        {intro ? <p className="mt-2 text-ink-muted">{intro}</p> : null}
        <div className="mt-8">{children}</div>
      </div>
    </PageTransition>
  );
}

export function FormSkeleton() {
  return (
    <div aria-busy="true">
      <LoadingMark compact />
      <div className="skeleton h-56 rounded-xl" />
    </div>
  );
}
