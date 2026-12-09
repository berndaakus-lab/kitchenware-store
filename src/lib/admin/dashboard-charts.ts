import type { OrderStatus } from "@/lib/orders/status";
import type { createClient } from "@/lib/supabase/server";

type Supabase = Awaited<ReturnType<typeof createClient>>;

export type SalesDay = { day: string; paid_orders: number; sales_minor: number };
export type SalesChange = { prev_today_minor: number; prev_7d_minor: number; prev_30d_minor: number };
export type BestSeller = { product_name: string; units: number; revenue_minor: number };
export type Activity = {
  at: string;
  order_id: string;
  order_number: string;
  customer_name: string;
  to_status: OrderStatus;
  by_staff: boolean;
};
export type StockChange = { at: string; product_id: string; product_name: string; delta: number; reason: string; note: string | null };

/**
 * Runs one read-only database function and returns its rows, or null if it failed. These figures only
 * decorate the screens, so a missing function (migration not applied yet) leaves a card out and never breaks
 * the page. Database numbers arrive as strings for large integers, so callers convert with Number().
 */
async function rows<T>(supabase: Supabase, fn: string, args?: Record<string, number>): Promise<T[] | null> {
  const { data, error } = await supabase.rpc(fn, args);
  if (error) {
    console.error(`${fn} failed`, error);
    return null;
  }
  return (data ?? []) as T[];
}

export async function getSalesDaily(supabase: Supabase, days: 7 | 30): Promise<SalesDay[] | null> {
  const data = await rows<SalesDay>(supabase, "admin_sales_daily", { p_days: days });
  return data?.map((r) => ({ day: String(r.day).slice(0, 10), paid_orders: Number(r.paid_orders), sales_minor: Number(r.sales_minor) })) ?? null;
}

export async function getSalesChange(supabase: Supabase): Promise<SalesChange | null> {
  const data = await rows<SalesChange>(supabase, "admin_sales_change");
  const r = data?.[0];
  return r
    ? { prev_today_minor: Number(r.prev_today_minor), prev_7d_minor: Number(r.prev_7d_minor), prev_30d_minor: Number(r.prev_30d_minor) }
    : null;
}

export async function getBestSellers(supabase: Supabase, days: 7 | 30): Promise<BestSeller[] | null> {
  const data = await rows<BestSeller>(supabase, "admin_best_sellers", { p_days: days, p_limit: 5 });
  return data?.map((r) => ({ product_name: r.product_name, units: Number(r.units), revenue_minor: Number(r.revenue_minor) })) ?? null;
}

export const getRecentActivity = (supabase: Supabase, limit = 8) => rows<Activity>(supabase, "admin_recent_activity", { p_limit: limit });

export const getRecentStockChanges = async (supabase: Supabase, limit = 10): Promise<StockChange[] | null> =>
  (await rows<StockChange>(supabase, "admin_recent_stock_changes", { p_limit: limit }))?.map((r) => ({ ...r, delta: Number(r.delta) })) ?? null;
