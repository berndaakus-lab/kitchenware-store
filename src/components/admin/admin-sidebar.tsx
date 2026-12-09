"use client";

import Image from "next/image";
import Link from "next/link";
import { AdminIcon } from "./admin-icon";
import { NavLinks, type CountsPromise } from "./admin-nav";
import { siteConfig } from "@/config/site";

type SidebarProps = {
  email: string | null;
  signOut: () => Promise<void>;
  counts: CountsPromise;
  /** True for the desktop/tablet sidebar (shrinks to a rail); false inside the phone drawer. */
  rail: boolean;
  onNavigate?: () => void;
};

const footLink =
  "relative flex min-h-11 w-full items-center gap-3 rounded-[0.625rem] px-3 text-sm font-medium text-on-navy-muted transition-colors duration-150 hover:bg-white/8 hover:text-white";

/**
 * Everything inside the navy panel: the logo on a white plate (the logo is dark green, which would
 * vanish on navy), the section links, and the shop, sign-out and who-is-signed-in block.
 */
export function SidebarBody({ email, signOut, counts, rail, onNavigate }: SidebarProps) {
  const { logo } = siteConfig;
  const initial = (email ?? "A").trim().charAt(0).toUpperCase();
  const hideLabel = rail ? "min-[760px]:max-[1099px]:sr-only" : "";

  return (
    <>
      <Link
        href="/admin"
        onClick={onNavigate}
        aria-label={`${logo.alt}, shop manager home`}
        className={`flex min-h-[4.75rem] items-center justify-center rounded-[0.875rem] bg-white px-2.5 py-2 ${rail ? "min-[760px]:max-[1099px]:min-h-14 min-[760px]:max-[1099px]:p-1.5" : ""}`}
      >
        <Image
          src={logo.src}
          alt=""
          width={logo.width}
          height={logo.height}
          priority
          className={`h-auto w-full max-w-[11.25rem] ${rail ? "min-[760px]:max-[1099px]:hidden" : ""}`}
        />
        {rail ? (
          <Image
            src="/brand/icon-192.png"
            alt=""
            width={40}
            height={40}
            className="hidden size-10 object-contain min-[760px]:max-[1099px]:block"
          />
        ) : null}
      </Link>
      <p className={`-mt-1.5 px-1 text-[0.6875rem] font-semibold uppercase tracking-[0.14em] text-on-navy-muted ${hideLabel}`}>
        Shop manager
      </p>

      <NavLinks counts={counts} rail={rail} onNavigate={onNavigate} />

      <div className="mt-auto flex flex-col gap-0.5 border-t border-white/15 pt-3">
        <Link
          href="/"
          target="_blank"
          rel="noopener"
          className={`${footLink} ${rail ? "min-[760px]:max-[1099px]:justify-center min-[760px]:max-[1099px]:px-0" : ""}`}
        >
          <AdminIcon name="shop" />
          <span className={hideLabel}>
            View shop<span className="sr-only"> (opens in a new tab)</span>
          </span>
        </Link>
        <form action={signOut}>
          <button
            type="submit"
            className={`${footLink} ${rail ? "min-[760px]:max-[1099px]:justify-center min-[760px]:max-[1099px]:px-0" : ""}`}
          >
            <AdminIcon name="out" />
            <span className={hideLabel}>Sign out</span>
          </button>
        </form>
        <div
          className={`flex min-w-0 items-center gap-2.5 px-3 py-2 text-[0.8125rem] text-on-navy-muted ${rail ? "min-[760px]:max-[1099px]:justify-center min-[760px]:max-[1099px]:px-0" : ""}`}
        >
          <span
            aria-hidden="true"
            className="flex size-8 shrink-0 items-center justify-center rounded-full bg-white/15 text-sm font-semibold text-white"
          >
            {initial}
          </span>
          <span className={`min-w-0 truncate ${hideLabel}`}>
            <span className="sr-only">Signed in as </span>
            {email}
          </span>
        </div>
      </div>
    </>
  );
}

/** The sidebar for tablet and desktop. Hidden on phones, where the drawer and tab bar take over. */
export function AdminSidebar(props: Omit<SidebarProps, "rail" | "onNavigate">) {
  return (
    <aside className="on-navy sticky top-0 hidden h-dvh flex-col gap-5 overflow-y-auto bg-gradient-to-b from-navy to-navy-deep px-2.5 py-3.5 text-white min-[760px]:flex min-[1100px]:px-3.5 min-[1100px]:py-4">
      <SidebarBody {...props} rail />
    </aside>
  );
}
