import Image from "next/image";
import Link from "next/link";
import { AdminIcon } from "./admin-icon";
import { MenuButton } from "./admin-mobile-nav";
import { CountPill, type CountsPromise } from "./admin-nav";

/**
 * The slim bar across the top of the workspace: the menu button (phones), the order search that already
 * exists (a plain GET form to the Orders page), the "needs your attention" bell and a link to the shop.
 */
export function AdminTopBar({ counts }: { counts: CountsPromise }) {
  return (
    <header className="scroll-shadow relative z-30 flex items-center gap-3 border-b border-line bg-paper px-3 py-2 sm:px-6 min-[760px]:sticky min-[760px]:top-0 min-[760px]:py-3">
      <MenuButton />
      <Link href="/admin" aria-label="Shop manager home" className="flex min-[760px]:hidden">
        <Image src="/brand/icon-192.png" alt="" width={34} height={34} className="size-[2.125rem] rounded-lg" />
      </Link>

      <form action="/admin/orders" role="search" className="relative hidden max-w-[28.75rem] flex-1 min-[760px]:block">
        <label htmlFor="admin-search" className="sr-only">
          Search orders by number, name or phone
        </label>
        <span className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-ink-muted">
          <AdminIcon name="search" className="size-[1.125rem]" />
        </span>
        <input
          id="admin-search"
          name="q"
          type="search"
          maxLength={60}
          placeholder="Search orders by number, name or phone"
          className="min-h-11 w-full rounded-[0.625rem] border border-line-strong bg-paper py-2 pl-10 pr-3 text-sm text-ink placeholder:text-ink-muted"
        />
      </form>

      <span className="flex-1" />

      <Link
        href="/admin/orders?view=attention"
        className="relative inline-flex size-11 items-center justify-center rounded-[0.625rem] border border-line bg-paper text-ink transition-colors hover:border-line-strong hover:bg-surface"
      >
        <AdminIcon name="bell" />
        <span className="sr-only">Orders needing your attention </span>
        <CountPill
          counts={counts}
          countKey="attention"
          className="absolute right-1 top-1 min-w-[1.125rem] rounded-full bg-pepper px-1 text-center text-[0.6875rem] font-bold leading-[1.125rem] text-white"
        />
      </Link>
      <Link
        href="/"
        target="_blank"
        rel="noopener"
        className="hidden min-h-11 items-center gap-2 rounded-[0.625rem] border border-line-strong bg-paper px-4 text-sm font-medium text-ink transition-colors hover:bg-surface min-[760px]:inline-flex"
      >
        <AdminIcon name="shop" className="size-[1.125rem]" />
        View shop<span className="sr-only"> (opens in a new tab)</span>
      </Link>
    </header>
  );
}
