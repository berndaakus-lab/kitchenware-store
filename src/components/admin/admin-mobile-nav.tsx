"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useRef } from "react";
import { AdminIcon } from "./admin-icon";
import { CountPill, type CountsPromise } from "./admin-nav";
import { SidebarBody } from "./admin-sidebar";
import { TAB_ITEMS, isCurrent } from "./nav-config";

const MENU_ID = "admin-menu";

function openMenu() {
  const dialog = document.getElementById(MENU_ID);
  if (dialog instanceof HTMLDialogElement && !dialog.open) dialog.showModal();
}

/** The menu button in the top bar (phones only). The dialog hands focus back to it when it closes. */
export function MenuButton() {
  return (
    <button
      type="button"
      onClick={openMenu}
      aria-haspopup="dialog"
      aria-controls={MENU_ID}
      className="inline-flex size-11 items-center justify-center rounded-[0.625rem] border border-line bg-paper text-ink transition-colors hover:border-line-strong hover:bg-surface min-[760px]:hidden"
    >
      <AdminIcon name="menu" />
      <span className="sr-only">Open menu</span>
    </button>
  );
}

/**
 * Phones only: the bottom tab bar (the four sections used most, plus More) and the slide-in menu.
 * The menu is a native modal dialog, so it traps focus, closes on Esc and returns focus for free.
 */
export function MobileNav({
  email,
  signOut,
  counts,
}: {
  email: string | null;
  signOut: () => Promise<void>;
  counts: CountsPromise;
}) {
  const pathname = usePathname();
  const dialogRef = useRef<HTMLDialogElement>(null);
  const close = () => dialogRef.current?.close();

  return (
    <>
      <nav
        aria-label="Quick links"
        className="fixed inset-x-0 bottom-0 z-40 grid grid-cols-5 border-t border-line bg-paper pb-[env(safe-area-inset-bottom)] shadow-[0_-4px_16px_rgb(14_29_56/0.06)] min-[760px]:hidden"
      >
        {TAB_ITEMS.map((item) => {
          const current = isCurrent(pathname, item.href);
          return (
            <Link
              key={item.href}
              href={item.href}
              aria-current={current ? "page" : undefined}
              className={`relative flex min-h-14 flex-col items-center justify-center gap-0.5 text-[0.6875rem] font-semibold ${
                current
                  ? "text-enamel after:absolute after:top-0 after:h-[3px] after:w-7 after:rounded-b-[3px] after:bg-brass"
                  : "text-ink-muted"
              }`}
            >
              <AdminIcon name={item.icon} />
              {item.short}
              {item.count ? (
                <CountPill
                  counts={counts}
                  countKey={item.count}
                  className="absolute left-[calc(50%+0.375rem)] top-1.5 min-w-[1.125rem] rounded-full bg-pepper px-1 text-center text-[0.6875rem] font-bold leading-[1.125rem] text-white"
                />
              ) : null}
            </Link>
          );
        })}
        <button
          type="button"
          onClick={openMenu}
          aria-haspopup="dialog"
          aria-controls={MENU_ID}
          className="flex min-h-14 flex-col items-center justify-center gap-0.5 text-[0.6875rem] font-semibold text-ink-muted"
        >
          <AdminIcon name="menu" />
          More
        </button>
      </nav>

      <dialog
        ref={dialogRef}
        id={MENU_ID}
        aria-label="Menu"
        className="drawer-left"
        onClick={(e) => {
          // A click on the backdrop lands on the dialog element itself.
          if (e.target === e.currentTarget) close();
        }}
      >
        <div className="flex h-full flex-col gap-5 overflow-y-auto px-3.5 py-4">
          <button
            type="button"
            onClick={close}
            autoFocus
            className="-mb-2 ml-auto inline-flex size-11 items-center justify-center rounded-[0.625rem] text-on-navy-muted transition-colors hover:bg-white/8 hover:text-white"
          >
            <AdminIcon name="x" />
            <span className="sr-only">Close menu</span>
          </button>
          <SidebarBody email={email} signOut={signOut} counts={counts} rail={false} onNavigate={close} />
        </div>
      </dialog>
    </>
  );
}
