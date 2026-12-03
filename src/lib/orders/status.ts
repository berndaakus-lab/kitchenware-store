export type OrderStatus = "pending_payment" | "paid" | "processing" | "dispatched" | "delivered" | "cancelled" | "refunded";

/** Customer-facing wording for each order status. */
export const ORDER_STATUS_LABEL: Record<OrderStatus, string> = {
  pending_payment: "Awaiting payment",
  paid: "Paid",
  processing: "Being prepared",
  dispatched: "On its way",
  delivered: "Delivered",
  cancelled: "Cancelled",
  refunded: "Refunded",
};
