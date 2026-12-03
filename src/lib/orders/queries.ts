import "server-only";
import { createHash } from "node:crypto";
import { hasPublicSupabaseEnv } from "@/lib/env";
import { createAdminClient } from "@/lib/supabase/admin";
import type { OrderStatus } from "./status";

export type OrderView = {
  orderNumber: string;
  status: OrderStatus;
  paymentStatus: string;
  customerName: string;
  customerPhone: string;
  customerEmail: string | null;
  zoneName: string;
  address: string;
  instructions: string | null;
  subtotalMinor: number;
  deliveryFeeMinor: number;
  totalMinor: number;
  createdAt: string;
  items: { name: string; unitMinor: number; quantity: number; lineMinor: number }[];
};

const NUMBER = /^KW-\d{6,}$/;
const TOKEN = /^[\w-]{43}$/;

/**
 * Find an order from its number and secret token. The database stores only a hash of the token,
 * so both must match; the number alone reveals nothing. Uses the service role, so it returns
 * exactly the fields the order page shows and nothing else.
 */
export async function getOrderByToken(number: string, token: string): Promise<OrderView | null> {
  if (!NUMBER.test(number) || !TOKEN.test(token) || !hasPublicSupabaseEnv()) return null;
  const hash = createHash("sha256").update(token).digest("hex");

  const { data, error } = await createAdminClient()
    .from("orders")
    .select(
      `order_number, status, payment_status, customer_name, customer_phone, customer_email,
       delivery_zone_name, delivery_address, delivery_instructions,
       subtotal_minor, delivery_fee_minor, total_minor, created_at,
       items:order_items(product_name, unit_price_minor, quantity, line_total_minor, created_at)`,
    )
    .eq("order_number", number)
    .eq("access_token_hash", hash)
    .maybeSingle();

  if (error) throw new Error(`order lookup failed: ${error.message}`);
  if (!data) return null;

  const items = [...((data.items ?? []) as { product_name: string; unit_price_minor: number; quantity: number; line_total_minor: number; created_at: string }[])]
    .sort((a, b) => a.created_at.localeCompare(b.created_at))
    .map((i) => ({ name: i.product_name, unitMinor: i.unit_price_minor, quantity: i.quantity, lineMinor: i.line_total_minor }));

  return {
    orderNumber: data.order_number,
    status: data.status,
    paymentStatus: data.payment_status,
    customerName: data.customer_name,
    customerPhone: data.customer_phone,
    customerEmail: data.customer_email,
    zoneName: data.delivery_zone_name,
    address: data.delivery_address,
    instructions: data.delivery_instructions,
    subtotalMinor: data.subtotal_minor,
    deliveryFeeMinor: data.delivery_fee_minor,
    totalMinor: data.total_minor,
    createdAt: data.created_at,
    items,
  };
}
