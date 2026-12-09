import type { ReactNode } from "react";
import { MobileNav } from "./admin-mobile-nav";
import type { CountsPromise } from "./admin-nav";
import { AdminSidebar } from "./admin-sidebar";
import { AdminTopBar } from "./admin-topbar";

export type AdminShellProps = {
  email: string | null;
  signOut: () => Promise<void>;
  /** Not awaited here: the numbers stream into the sidebar after the page, and may be null. */
  counts: CountsPromise;
  children: ReactNode;
};

/**
 * The frame around every admin page: navy sidebar (desktop), icon rail (tablet), top bar, and on phones a
 * bottom tab bar with a slide-in menu. It only lays things out; the sign-in check stays in the layout that
 * renders it. The three columns switch at 760px and 1100px.
 */
export function AdminShell({ email, signOut, counts, children }: AdminShellProps) {
  return (
    <div className="min-h-dvh flex-1 bg-porcelain min-[760px]:grid min-[760px]:grid-cols-[4.75rem_minmax(0,1fr)] min-[1100px]:grid-cols-[16.5rem_minmax(0,1fr)]">
      <a
        href="#main"
        className="sr-only focus:not-sr-only focus:fixed focus:left-3 focus:top-3 focus:z-50 focus:rounded-[0.625rem] focus:bg-enamel focus:px-4 focus:py-2.5 focus:text-on-enamel"
      >
        Skip to content
      </a>
      <AdminSidebar email={email} signOut={signOut} counts={counts} />
      <div className="flex min-w-0 flex-col">
        <AdminTopBar counts={counts} />
        <main id="main" className="mx-auto w-full max-w-[97.5rem] flex-1 px-4 pb-28 pt-6 sm:px-8 sm:pt-8 min-[760px]:pb-12">
          {children}
        </main>
      </div>
      <MobileNav email={email} signOut={signOut} counts={counts} />
    </div>
  );
}
