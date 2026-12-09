import "server-only";
import { LOW_STOCK_THRESHOLD } from "@/lib/admin/types";
import { createClient } from "@/lib/supabase/server";

/** The small numbers shown in the admin sidebar and top bar. */
export type ShellCounts = {
  /** Paid orders waiting to be prepared. */
  toPrepare: number;
  /** Orders that need the owner's attention (the bell). */
  needsAttention: number;
  /** Tracked, live products that are low or out of stock. */
  stockAlerts: number;
};

type Dashboard = { to_fulfil: number; needs_attention: number };

/**
 * Read-only. Uses the existing admin_dashboard() function and one product count, under the signed-in
 * admin's own session (RLS applies). It never throws: if anything fails the shell simply shows no
 * numbers, and the page itself is unaffected.
 */
export async function getShellCounts(): Promise<ShellCounts | null> {
  try {
    const supabase = await createClient();
    const [figures, stock] = await Promise.all([
      supabase.rpc("admin_dashboard"),
      supabase
        .from("products")
        .select("id", { count: "exact", head: true })
        .eq("status", "active")
        .eq("track_inventory", true)
        .lte("stock_quantity", LOW_STOCK_THRESHOLD),
    ]);
    const d = (figures.data as Dashboard[] | null)?.[0];
    if (figures.error || !d) return null;
    return {
      toPrepare: Number(d.to_fulfil) || 0,
      needsAttention: Number(d.needs_attention) || 0,
      stockAlerts: stock.error ? 0 : (stock.count ?? 0),
    };
  } catch (error) {
    console.error("Admin shell counts failed", error);
    return null;
  }
}
