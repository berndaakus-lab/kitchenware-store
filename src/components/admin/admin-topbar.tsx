import Image from "next/image";
import Link from "next/link";
import { buttonClass } from "@/components/ui";
import { siteConfig } from "@/config/site";
import { AdminNav } from "./admin-nav";

/**
 * The bar across the top of every admin page: logo, who is signed in, the way back to the shop, sign out,
 * and the section tabs. `signOut` is a Server Action passed in so this stays a plain, reusable component.
 */
export function AdminTopBar({ email, signOut }: { email: string | null; signOut: () => Promise<void> }) {
  const { logo } = siteConfig;
  const initial = (email ?? "A").trim().charAt(0).toUpperCase();

  return (
    <header className="scroll-shadow relative z-30 border-t-4 border-enamel border-b border-line bg-paper md:sticky md:top-0">
      <div className="mx-auto flex w-full max-w-6xl flex-wrap items-center justify-between gap-x-6 gap-y-3 px-5 pb-1 pt-3 sm:px-8">
        <Link href="/admin" aria-label={`${logo.alt}, admin home`} className="flex items-center gap-4">
          <Image src={logo.src} alt="" width={logo.width} height={logo.height} priority className="h-10 w-auto" />
          <span className="hidden border-l border-line pl-4 text-xs font-semibold uppercase tracking-[0.14em] text-ink-muted sm:block">
            Shop manager
          </span>
        </Link>

        <div className="flex items-center gap-2 text-sm">
          <span className="mr-1 hidden items-center gap-2 sm:flex">
            <span aria-hidden="true" className="flex size-8 items-center justify-center bg-enamel text-sm font-semibold text-on-enamel">
              {initial}
            </span>
            <span className="max-w-48 truncate text-ink-muted">{email}</span>
          </span>
          <Link href="/" className={buttonClass("ghost")}>
            View shop
          </Link>
          <form action={signOut}>
            <button type="submit" className={buttonClass("secondary")}>
              Sign out
            </button>
          </form>
        </div>
      </div>
      <div className="mx-auto w-full max-w-6xl px-5 sm:px-8">
        <AdminNav />
      </div>
    </header>
  );
}
