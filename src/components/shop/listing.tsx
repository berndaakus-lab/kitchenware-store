import Link from "next/link";
import { buttonClass, LoadingMark } from "@/components/ui";
import { hasActiveFilters, listQuery, parseListParams } from "@/lib/catalogue/params";
import { browseProducts, getCategories } from "@/lib/catalogue/queries";
import type { CategorySummary, ListParams } from "@/lib/catalogue/types";
import { toMajorString } from "@/lib/money";
import { ProductGrid } from "./product-tile";

type Raw = Record<string, string | string[] | undefined>;

const SORT_LABELS: Record<string, string> = {
  relevance: "Best match",
  featured: "Featured",
  newest: "Newest",
  price_asc: "Price, low to high",
  price_desc: "Price, high to low",
  name: "Name, A to Z",
};

const control =
  "block min-h-11 w-full rounded-button border border-line-strong bg-paper px-3 text-base text-ink";

function FilterForm({
  idPrefix,
  params,
  categories,
  action,
  fixedCategory,
}: {
  idPrefix: string;
  params: ListParams;
  categories: CategorySummary[];
  action: string;
  fixedCategory: boolean;
}) {
  const id = (n: string) => `${idPrefix}-${n}`;
  const sorts = params.q ? ["relevance", "newest", "price_asc", "price_desc", "name"] : ["featured", "newest", "price_asc", "price_desc", "name"];
  return (
    <form action={action} method="get" className="grid gap-4">
      <div>
        <label htmlFor={id("q")} className="mb-1.5 block text-sm font-medium">Search</label>
        <input id={id("q")} name="q" type="search" defaultValue={params.q} maxLength={80} autoComplete="off" className={control} />
      </div>

      {!fixedCategory ? (
        <div>
          <label htmlFor={id("category")} className="mb-1.5 block text-sm font-medium">Category</label>
          <select id={id("category")} name="category" defaultValue={params.category ?? ""} className={control}>
            <option value="">All categories</option>
            {categories.map((c) => (
              <option key={c.id} value={c.slug}>{c.name}</option>
            ))}
          </select>
        </div>
      ) : null}

      <fieldset>
        <legend className="mb-1.5 text-sm font-medium">Price</legend>
        <div className="grid grid-cols-2 gap-2">
          <div>
            <label htmlFor={id("min")} className="sr-only">Lowest price</label>
            <input id={id("min")} name="min" inputMode="decimal" placeholder="From" defaultValue={params.minMinor !== null ? toMajorString(params.minMinor) : ""} className={control} />
          </div>
          <div>
            <label htmlFor={id("max")} className="sr-only">Highest price</label>
            <input id={id("max")} name="max" inputMode="decimal" placeholder="To" defaultValue={params.maxMinor !== null ? toMajorString(params.maxMinor) : ""} className={control} />
          </div>
        </div>
      </fieldset>

      <div>
        <label htmlFor={id("sort")} className="mb-1.5 block text-sm font-medium">Sort by</label>
        <select id={id("sort")} name="sort" defaultValue={params.sort} className={control}>
          {sorts.map((s) => (
            <option key={s} value={s}>{SORT_LABELS[s]}</option>
          ))}
        </select>
      </div>

      <label htmlFor={id("stock")} className="flex min-h-11 items-center gap-3 text-sm">
        <input id={id("stock")} type="checkbox" name="stock" value="in" defaultChecked={params.inStockOnly} className="size-5 accent-enamel" />
        In stock only
      </label>

      <div className="flex gap-3">
        <button type="submit" className={buttonClass("primary", "flex-1")}>Apply</button>
        {hasActiveFilters(params, fixedCategory) ? (
          <Link href={action} className={buttonClass("secondary")}>Clear</Link>
        ) : null}
      </div>
    </form>
  );
}

function Pagination({ params, pages, action, fixedCategory }: { params: ListParams; pages: number; action: string; fixedCategory: boolean }) {
  if (pages <= 1) return null;
  const href = (page: number) => `${action}${listQuery(params, { page }, fixedCategory)}`;
  const link = "inline-flex min-h-11 min-w-11 items-center justify-center rounded-button px-4 text-sm font-medium";
  return (
    <nav aria-label="Pages" className="mt-12 flex items-center justify-between gap-4 border-t border-line pt-6">
      {params.page > 1 ? (
        <Link href={href(params.page - 1)} rel="prev" className={`${link} border border-line-strong hover:bg-surface`}>
          Previous
        </Link>
      ) : (
        <span />
      )}
      <p className="text-sm text-ink-muted tabular-nums" aria-live="polite">
        Page {params.page} of {pages}
      </p>
      {params.page < pages ? (
        <Link href={href(params.page + 1)} rel="next" className={`${link} border border-line-strong hover:bg-surface`}>
          Next
        </Link>
      ) : (
        <span />
      )}
    </nav>
  );
}

/**
 * Filters, sorting, results and pagination, driven entirely by the URL. It is a plain GET form,
 * so it works without JavaScript and every view is linkable. Reads searchParams, so callers wrap
 * it in <Suspense>.
 */
export async function Listing({
  searchParams,
  basePath,
  fixedCategory = null,
}: {
  searchParams: Promise<Raw>;
  basePath: string;
  fixedCategory?: string | null;
}) {
  const params = parseListParams(await searchParams, fixedCategory);
  const isFixed = fixedCategory !== null;
  const [categories, result] = await Promise.all([getCategories(), browseProducts(params)]);
  const pages = Math.max(1, Math.ceil(result.total / params.pageSize));
  const filtered = hasActiveFilters(params, isFixed);

  const summary = params.q
    ? `${result.total} ${result.total === 1 ? "result" : "results"} for “${params.q}”`
    : `${result.total} ${result.total === 1 ? "product" : "products"}`;

  return (
    <div className="grid gap-8 lg:grid-cols-[15rem_1fr] lg:gap-12">
      <aside aria-label="Filters" className="lg:self-start">
        <details className="rounded-2xl border border-line bg-paper shadow-sm lg:hidden">
          <summary className="flex min-h-12 cursor-pointer items-center px-5 text-sm font-semibold">
            Search, filter and sort{filtered ? " (active)" : ""}
          </summary>
          <div className="border-t border-line p-4">
            <FilterForm idPrefix="m" params={params} categories={categories} action={basePath} fixedCategory={isFixed} />
          </div>
        </details>
        <div className="hidden rounded-3xl border border-line bg-paper p-5 shadow-sm lg:sticky lg:top-24 lg:block">
          <h2 className="mb-4 font-sans text-base font-semibold">Filter and sort</h2>
          <FilterForm idPrefix="d" params={params} categories={categories} action={basePath} fixedCategory={isFixed} />
        </div>
      </aside>

      <section aria-labelledby="results-heading">
        <h2 id="results-heading" className="sr-only">Results</h2>
        <p className="mb-6 inline-flex rounded-full bg-surface px-4 py-1.5 text-sm font-medium text-ink-muted tabular-nums" role="status">{summary}</p>

        {result.items.length > 0 ? (
          <>
            <ProductGrid products={result.items} priorityCount={4} />
            <Pagination params={params} pages={pages} action={basePath} fixedCategory={isFixed} />
          </>
        ) : params.page > 1 && result.total > 0 ? (
          <div>
            <p className="font-display text-heading">That page doesn’t exist.</p>
            <Link href={basePath + listQuery(params, { page: 1 }, isFixed)} className={buttonClass("secondary", "mt-4")}>
              Back to the first page
            </Link>
          </div>
        ) : (
          <div className="max-w-[48ch]">
            <p className="font-display text-heading">
              {params.q ? `Nothing found for “${params.q}”.` : filtered ? "No products match those filters." : "No products here yet."}
            </p>
            <p className="mt-2 text-ink-muted">
              {filtered
                ? "Check the spelling, loosen the price range, or clear the filters."
                : "New products are added regularly. Please check back soon."}
            </p>
            <div className="mt-5 flex flex-wrap gap-3">
              {filtered ? <Link href={basePath} className={buttonClass("primary")}>Clear filters</Link> : null}
              {!isFixed ? null : <Link href="/shop" className={buttonClass("secondary")}>Browse everything</Link>}
            </div>
            {filtered && !isFixed && categories.length > 0 ? (
              <ul className="mt-6 flex flex-wrap gap-x-4 text-sm">
                {categories.map((c) => (
                  <li key={c.id}>
                    <Link href={`/categories/${c.slug}`} className="inline-flex min-h-11 items-center underline underline-offset-4">
                      {c.name}
                    </Link>
                  </li>
                ))}
              </ul>
            ) : null}
          </div>
        )}
      </section>
    </div>
  );
}

export function ListingFallback() {
  return (
    <div className="grid gap-8 lg:grid-cols-[15rem_1fr] lg:gap-12" aria-busy="true">
      <div className="lg:col-span-2"><LoadingMark compact label="Loading products…" /></div>
      <div className="skeleton h-11 rounded-xl lg:h-64" />
      <ul className="grid grid-cols-2 gap-x-4 gap-y-9 sm:grid-cols-3 sm:gap-x-6 lg:grid-cols-4">
        {Array.from({ length: 8 }, (_, i) => (
          <li key={i}>
            <div className="skeleton aspect-[4/5] rounded-xl" />
            <div className="skeleton mt-3 h-4 w-3/4 rounded-sm" />
            <div className="skeleton mt-2 h-4 w-1/3 rounded-sm" />
          </li>
        ))}
      </ul>
    </div>
  );
}
