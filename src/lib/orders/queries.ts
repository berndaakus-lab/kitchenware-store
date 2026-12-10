import "server-only";
import { orderDelivery, type OrderDelivery } from "@/lib/delivery/summary";
import { hasPublicSupabaseEnv } from "@/lib/env";
import { createAdminClient } from "@/lib/supabase/admin";
import { hashToken, looksLikeOrderAccess, looksLikeOrderNumber } from "./access";
import type { OrderStatus } from "./status";

export type OrderView = {
  orderNumber: string;
  status: OrderStatus;
  paymentStatus: string;
  /** True when the owner has to look at this order (e.g. a payment that needs checking). Never shown as-is. */
  needsAttention: boolean;
  customerName: string;
  customerPhone: string;
  customerEmail: string | null;
  zoneName: string;
  address: string;
  instructions: string | null;
  /** How and where it goes: rider, station or pick-up, with the extra answers from checkout. */
  delivery: OrderDelivery;
  /** Rider or courier and any delivery fee to pay, written by the owner when sending the order. */
  dispatchDetails: string | null;
  /** Whether order messages go to this phone: yes, declined at checkout, or stopped since. */
  messages: "on" | "declined" | "stopped";
  subtotalMinor: number;
  deliveryFeeMinor: number;
  totalMinor: number;
  createdAt: string;
  items: { name: string; unitMinor: number; quantity: number; lineMinor: number }[];
};

/**
 * Find an order from its number and secret token. The database stores only a hash of the token,
 * so both must match; the number alone reveals nothing.
 */
export async function getOrderByToken(number: string, token: string): Promise<OrderView | null> {
  if (!looksLikeOrderAccess(number, token) || !hasPublicSupabaseEnv()) return null;
  return findOrder(number, "access_token_hash", hashToken(token));
}

/** An order belonging to a signed-in customer. Pass only an id taken from their verified session. */
export async function getOwnOrder(number: string, userId: string): Promise<OrderView | null> {
  if (!looksLikeOrderNumber(number) || !userId || !hasPublicSupabaseEnv()) return null;
  return findOrder(number, "user_id", userId);
}

// Uses the service role, so it returns exactly the fields the order page shows and nothing else.
async function findOrder(number: string, column: "access_token_hash" | "user_id", value: string): Promise<OrderView | null> {
  const db = createAdminClient();
  const { data, error } = await db
    .from("orders")
    .select(
      `order_number, status, payment_status, needs_attention, customer_name, customer_phone, customer_email,
       delivery_zone_name, delivery_address, delivery_instructions, dispatch_details, notify,
       delivery_kind, delivery_town, delivery_station, delivery_digital_address, delivery_lat, delivery_lng,
       recipient_name, recipient_phone, alt_phone, delivery_window,
       subtotal_minor, delivery_fee_minor, total_minor, created_at,
       items:order_items(product_name, unit_price_minor, quantity, line_total_minor, created_at)`,
    )
    .eq("order_number", number)
    .eq(column, value)
    .maybeSingle();

  if (error) throw new Error(`order lookup failed: ${error.message}`);
  if (!data) return null;

  const items = [...((data.items ?? []) as { product_name: string; unit_price_minor: number; quantity: number; line_total_minor: number; created_at: string }[])]
    .sort((a, b) => a.created_at.localeCompare(b.created_at))
    .map((i) => ({ name: i.product_name, unitMinor: i.unit_price_minor, quantity: i.quantity, lineMinor: i.line_total_minor }));

  const optOut = await db.from("notification_opt_outs").select("phone").eq("phone", data.customer_phone).maybeSingle();
  if (optOut.error) throw new Error(`opt-out lookup failed: ${optOut.error.message}`);

  return {
    orderNumber: data.order_number,
    messages: !data.notify ? "declined" : optOut.data ? "stopped" : "on",
    status: data.status,
    paymentStatus: data.payment_status,
    needsAttention: data.needs_attention,
    customerName: data.customer_name,
    customerPhone: data.customer_phone,
    customerEmail: data.customer_email,
    zoneName: data.delivery_zone_name,
    address: data.delivery_address,
    instructions: data.delivery_instructions,
    delivery: orderDelivery(data as unknown as Record<string, unknown>),
    dispatchDetails: data.dispatch_details,
    subtotalMinor: data.subtotal_minor,
    deliveryFeeMinor: data.delivery_fee_minor,
    totalMinor: data.total_minor,
    createdAt: data.created_at,
    items,
  };
}
