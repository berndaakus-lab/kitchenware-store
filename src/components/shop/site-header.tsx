import Image from "next/image";
import Link from "next/link";
import { siteConfig } from "@/config/site";
import { getCategories } from "@/lib/catalogue/queries";
import { CartLink } from "./cart-link";

const navLink =
  "inline-flex min-h-11 items-center whitespace-nowrap border-b-2 border-transparent px-1 text-sm font-medium hover:border-enamel";

export async function SiteHeader() {
  const categories = await getCategories();
  const { logo } = siteConfig;
  return (
    <header className="scroll-shadow relative border-b border-line bg-paper lg:sticky lg:top-0 lg:z-30" style={{ viewTransitionName: "site-header" }}>
      {/*
        One row on a large screen (logo, categories, search, account and cart). On a phone: logo with Account and Cart,
        then search, then the categories as a scrolling row.
      */}
      <div className="mx-auto grid w-full max-w-7xl grid-cols-[1fr_auto] items-center gap-x-4 gap-y-1 px-5 py-2 sm:px-8 lg:grid-cols-[auto_minmax(0,1fr)_auto_auto] lg:gap-x-5">
        <Link
          href="/"
          aria-label={`${logo.alt}, home`}
          className="col-start-1 row-start-1 inline-flex min-h-11 items-center lg:col-auto lg:row-auto"
        >
          <Image
            src={logo.src}
            alt=""
            width={logo.width}
            height={logo.height}
            sizes="(min-width: 640px) 124px, 100px"
            loading="eager"
            className="h-11 w-auto sm:h-14"
          />
        </Link>

        <nav aria-label="Shop by category" className="col-span-2 row-start-3 min-w-0 lg:col-auto lg:row-auto">
          <ul className="-mx-1 flex gap-4 overflow-x-auto [scrollbar-width:none] lg:gap-3 lg:[&>li:first-child]:ml-auto lg:[&>li:last-child]:mr-auto">
            <li>
              <Link href="/shop" className={navLink}>
                All products
              </Link>
            </li>
            {categories.map((c) => (
              <li key={c.id}>
                <Link href={`/categories/${c.slug}`} className={navLink}>
                  {c.name}
                </Link>
              </li>
            ))}
          </ul>
        </nav>

        <form role="search" action="/shop" className="col-span-2 row-start-2 flex w-full gap-2 lg:col-auto lg:row-auto lg:w-44">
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
            className="min-h-11 w-full min-w-0 rounded-button border border-line-strong bg-paper px-3 text-base placeholder:text-ink-muted"
          />
          <button
            type="submit"
            className="btn-motion inline-flex min-h-11 shrink-0 items-center justify-center btn-face-quiet rounded-button border border-line-strong bg-paper px-4 text-sm font-semibold hover:border-ink hover:bg-surface lg:w-11 lg:px-0"
          >
            <span className="lg:sr-only">Search</span>
            <svg aria-hidden="true" viewBox="0 0 24 24" className="hidden size-5 lg:block" fill="none" stroke="currentColor" strokeWidth="1.75" strokeLinecap="round">
              <circle cx="11" cy="11" r="7" />
              <path d="M20 20l-4-4" />
            </svg>
          </button>
        </form>

        <div className="col-start-2 row-start-1 flex shrink-0 items-center sm:gap-1 lg:col-auto lg:row-auto">
          {/* The same for everyone, so the header stays cached; /account sends visitors to sign in. */}
          <Link href="/account" prefetch={false} className="btn-motion inline-flex min-h-11 items-center rounded-button px-2 text-sm font-medium hover:bg-surface sm:px-3">
            Account
          </Link>
          <CartLink />
        </div>
      </div>
    </header>
  );
}
