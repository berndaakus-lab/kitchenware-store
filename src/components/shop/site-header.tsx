import Link from "next/link";
import { siteConfig } from "@/config/site";
import { getCategories } from "@/lib/catalogue/queries";
import { CartLink } from "./cart-link";

export async function SiteHeader() {
  const categories = await getCategories();
  return (
    <header className="border-b border-line" style={{ viewTransitionName: "site-header" }}>
      <div className="mx-auto flex w-full max-w-6xl flex-wrap items-center gap-x-3 gap-y-2 px-5 pt-3 sm:gap-x-6 sm:px-8 sm:pt-4">
        {/* On a phone the name gives way (and may wrap) so Account and Cart stay on its row. */}
        <Link href="/" className="inline-flex min-h-11 min-w-0 flex-1 items-center font-display text-lg leading-tight sm:flex-none sm:text-heading sm:leading-none">
          {siteConfig.name}
        </Link>

        <form
          role="search"
          action="/shop"
          className="order-last flex w-full gap-2 sm:order-none sm:ml-auto sm:max-w-sm sm:flex-1"
        >
          <label htmlFor="site-search" className="sr-only">
            Search products
          </label>
          <input
            id="site-search"
            name="q"
            type="search"
            enterKeyHint="search"
            autoComplete="off"
            maxLength={80}
            placeholder="Search pans, knives, plates"
            className="min-h-11 w-full rounded-md border border-line-strong bg-surface px-3 text-base placeholder:text-ink-muted"
          />
          <button
            type="submit"
            className="min-h-11 btn-motion shrink-0 rounded-md border border-line-strong px-4 text-sm font-medium hover:bg-surface"
          >
            Search
          </button>
        </form>

        <div className="flex shrink-0 items-center sm:gap-1">
          {/* The same for everyone, so the header stays cached; /account sends visitors to sign in. */}
          <Link href="/account" prefetch={false} className="btn-motion inline-flex min-h-11 items-center rounded-md px-2 text-sm font-medium hover:bg-surface sm:px-3">
            Account
          </Link>
          <CartLink />
        </div>
      </div>

      <nav aria-label="Shop by category" className="mx-auto w-full max-w-6xl px-5 sm:px-8">
        <ul className="-mx-2 flex gap-1 overflow-x-auto py-1 text-sm [scrollbar-width:none]">
          <li>
            <Link href="/shop" className="inline-flex min-h-11 items-center whitespace-nowrap rounded-md px-3 hover:bg-surface">
              All products
            </Link>
          </li>
          {categories.map((c) => (
            <li key={c.id}>
              <Link
                href={`/categories/${c.slug}`}
                className="inline-flex min-h-11 items-center whitespace-nowrap rounded-md px-3 hover:bg-surface"
              >
                {c.name}
              </Link>
            </li>
          ))}
        </ul>
      </nav>
    </header>
  );
}
