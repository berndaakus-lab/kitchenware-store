import { parseMoneyInput } from "@/lib/admin/validation";
import { toMajorString } from "@/lib/money";
import { SORTS, type ListParams, type Sort } from "./types";

export const PAGE_SIZE = 24;
const MAX_PAGE = 500;

type RawParams = Record<string, string | string[] | undefined>;

const first = (v: string | string[] | undefined) => (Array.isArray(v) ? v[0] : v) ?? "";

/** Read and sanitise shop URL parameters. Anything unrecognised falls back to a safe default. */
export function parseListParams(raw: RawParams, fixedCategory: string | null = null): ListParams {
  const q = first(raw.q).trim().replace(/\s+/g, " ").slice(0, 80);
  const sortRaw = first(raw.sort);
  const defaultSort: Sort = q ? "relevance" : "featured";
  const sort = (SORTS as readonly string[]).includes(sortRaw) ? (sortRaw as Sort) : defaultSort;

  const category = fixedCategory ?? (/^[a-z0-9]+(-[a-z0-9]+)*$/.test(first(raw.category)) ? first(raw.category) : null);

  let min = first(raw.min).trim() === "" ? null : parseMoneyInput(first(raw.min));
  let max = first(raw.max).trim() === "" ? null : parseMoneyInput(first(raw.max));
  if (min !== null && max !== null && min > max) [min, max] = [max, min];

  const page = Math.min(MAX_PAGE, Math.max(1, Number.parseInt(first(raw.page), 10) || 1));

  return {
    q,
    category,
    inStockOnly: first(raw.stock) === "in",
    minMinor: min,
    maxMinor: max,
    sort,
    page,
    pageSize: PAGE_SIZE,
  };
}

/** Unfiltered first page, for homepage sections and related products. */
export function baseParams(overrides: Partial<ListParams> = {}): ListParams {
  return {
    q: "", category: null, inStockOnly: false, minMinor: null, maxMinor: null,
    sort: "featured", page: 1, pageSize: PAGE_SIZE, ...overrides,
  };
}

/** Query string for a listing link. Defaults are left out so URLs stay short and shareable. */
export function listQuery(params: ListParams, overrides: Partial<ListParams> = {}, fixedCategory = false): string {
  const p = { ...params, ...overrides };
  const qs = new URLSearchParams();
  if (p.q) qs.set("q", p.q);
  if (!fixedCategory && p.category) qs.set("category", p.category);
  if (p.inStockOnly) qs.set("stock", "in");
  if (p.minMinor !== null) qs.set("min", toMajorString(p.minMinor));
  if (p.maxMinor !== null) qs.set("max", toMajorString(p.maxMinor));
  const defaultSort: Sort = p.q ? "relevance" : "featured";
  if (p.sort !== defaultSort) qs.set("sort", p.sort);
  if (p.page > 1) qs.set("page", String(p.page));
  const s = qs.toString();
  return s ? `?${s}` : "";
}

export function hasActiveFilters(p: ListParams, fixedCategory = false): boolean {
  return Boolean(p.q) || (!fixedCategory && p.category !== null) || p.inStockOnly || p.minMinor !== null || p.maxMinor !== null;
}
