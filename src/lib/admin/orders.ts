import type { OrderStatus } from "@/lib/orders/status";

/** The next steps the owner can take. Mirrors admin_set_order_status, which enforces them (a test keeps the two in step). */
export function nextStatuses(status: OrderStatus, paymentStatus: string): OrderStatus[] {
  switch (status) {
    case "pending_payment":
      return ["cancelled"];
    case "paid":
      return ["processing", "dispatched", "cancelled", "refunded"];
    case "processing":
      return ["dispatched", "cancelled", "refunded"];
    case "dispatched":
      return ["delivered", "refunded"];
    case "delivered":
      return ["refunded"];
    case "cancelled":
      return paymentStatus === "paid" ? ["refunded"] : [];
    default:
      return [];
  }
}

export const ACTION_LABEL: Partial<Record<OrderStatus, string>> = {
  processing: "Start preparing",
  dispatched: "Mark as sent out",
  delivered: "Mark as delivered",
  cancelled: "Cancel order",
  refunded: "Record a refund",
};

/** Cancelling and refunding are kept apart from the everyday steps and ask for confirmation. */
export const isDestructive = (to: OrderStatus) => to === "cancelled" || to === "refunded";

export const ORDER_VIEWS = {
  fulfil: { label: "To prepare", statuses: ["paid", "processing"] },
  unpaid: { label: "Awaiting payment", statuses: ["pending_payment"] },
  sent: { label: "Sent out", statuses: ["dispatched"] },
  done: { label: "Delivered", statuses: ["delivered"] },
  closed: { label: "Cancelled", statuses: ["cancelled", "refunded"] },
  attention: { label: "Needs attention", statuses: null },
  all: { label: "All", statuses: null },
} as const satisfies Record<string, { label: string; statuses: readonly OrderStatus[] | null }>;

export type OrderView = keyof typeof ORDER_VIEWS;

/** The happy path an order follows, in order. Cancelled and refunded orders are off this path. */
export const ORDER_STEPS = [
  { status: "pending_payment", label: "Placed" },
  { status: "paid", label: "Paid" },
  { status: "processing", label: "Preparing" },
  { status: "dispatched", label: "On its way" },
  { status: "delivered", label: "Delivered" },
] as const satisfies readonly { status: OrderStatus; label: string }[];

/** Where an order is on the happy path (0 to 4), or -1 if it was cancelled or refunded. */
export function orderStepIndex(status: OrderStatus): number {
  return ORDER_STEPS.findIndex((s) => s.status === status);
}

export function parseOrderView(raw: string): OrderView {
  return Object.hasOwn(ORDER_VIEWS, raw) ? (raw as OrderView) : "fulfil";
}

/**
 * The PostgREST `or` filter for the order search box (number, name or phone), or null for no search.
 * Characters that have a meaning inside that filter are removed. A typed local phone number
 * ("024 123 4567") also matches the stored international form (+233241234567).
 */
export function orderSearchFilter(raw: string): string | null {
  const q = raw.replace(/[,()*%_\\"':]/g, " ").replace(/\s+/g, " ").trim().slice(0, 60);
  if (!q) return null;
  const parts = [`order_number.ilike.*${q}*`, `customer_name.ilike.*${q}*`];
  const digits = q.replace(/\D/g, "").replace(/^0+/, "");
  if (digits.length >= 4 && /^[\d\s+.-]+$/.test(q)) parts.push(`customer_phone.ilike.*${digits}*`);
  return parts.join(",");
}
