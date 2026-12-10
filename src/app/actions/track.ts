"use server";

import { siteConfig } from "@/config/site";
import { isDeliveryKind } from "@/lib/delivery/kinds";
import { hasPublicSupabaseEnv } from "@/lib/env";
import type { OrderStatus } from "@/lib/orders/status";
import { normalizeOrderNumber, type TrackedOrder } from "@/lib/orders/tracking";
import { normalizePhone } from "@/lib/phone";
import { allow } from "@/lib/rate-limit";
import { createAdminClient } from "@/lib/supabase/admin";

export type TrackState = {
  status: "idle" | "found" | "error";
  message?: string;
  errors?: Record<string, string>;
  values?: { orderNumber: string; phone: string };
  order?: TrackedOrder;
};

type Row = {
  order_number: string;
  status: OrderStatus;
  placed_at: string;
  paid_at: string | null;
  prepared_at: string | null;
  dispatched_at: string | null;
  delivered_at: string | null;
  closed_at: string | null;
  delivery_zone_name: string;
  // Present once the delivery-details migration is applied.
  delivery_kind?: string | null;
  delivery_town?: string | null;
  dispatch_details: string | null;
};

const NOT_FOUND =
  "We couldn't find an order with those details. Check the order number on your receipt or message, and use the phone number you gave at checkout.";

/**
 * Looks an order up by its number and the phone number used at checkout. Both must match, a wrong number and
 * a wrong phone get the same answer, and lookups are rate limited, so the page can't be used to find out
 * which orders exist. Only what the tracking page shows comes back.
 */
export async function trackOrder(_prev: TrackState, formData: FormData): Promise<TrackState> {
  const values = { orderNumber: String(formData.get("orderNumber") ?? "").slice(0, 40), phone: String(formData.get("phone") ?? "").slice(0, 40) };

  const errors: Record<string, string> = {};
  const orderNumber = normalizeOrderNumber(values.orderNumber);
  if (!orderNumber) errors.orderNumber = "Enter your order number, like KW-001048.";
  const phone = normalizePhone(values.phone, siteConfig.phoneCallingCode);
  if (!phone) errors.phone = "Enter the phone number you used at checkout, like 024 123 4567.";
  if (!orderNumber || !phone) return { status: "error", message: "Check the details marked below.", errors, values };

  if (!hasPublicSupabaseEnv()) return { status: "error", message: "Tracking isn't available right now. Please try again later.", values };
  if (!(await allow("track"))) {
    return { status: "error", message: "That's a lot of lookups in a short time. Please wait a few minutes and try again.", values };
  }

  const { data, error } = await createAdminClient().rpc("track_order", { p_order_number: orderNumber, p_phone: phone });
  if (error) {
    console.error("track_order failed", error.code, error.message);
    return { status: "error", message: "Something went wrong. Please try again.", values };
  }
  const row = (data as Row[] | null)?.[0];
  if (!row) return { status: "error", message: NOT_FOUND, values };

  return {
    status: "found",
    values,
    order: {
      orderNumber: row.order_number,
      status: row.status,
      placedAt: row.placed_at,
      paidAt: row.paid_at,
      preparedAt: row.prepared_at,
      dispatchedAt: row.dispatched_at,
      deliveredAt: row.delivered_at,
      closedAt: row.closed_at,
      zone: row.delivery_zone_name,
      deliveryKind: isDeliveryKind(row.delivery_kind) ? row.delivery_kind : "rider",
      town: row.delivery_town ?? null,
      dispatchDetails: row.dispatch_details,
    },
  };
}
