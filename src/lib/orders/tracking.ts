import type { OrderStatus } from "./status";

/** What the "Track your order" page knows about an order. Deliberately small: no address, items, money or name. */
export type TrackedOrder = {
  orderNumber: string;
  status: OrderStatus;
  placedAt: string;
  paidAt: string | null;
  preparedAt: string | null;
  dispatchedAt: string | null;
  deliveredAt: string | null;
  closedAt: string | null;
  zone: string;
  dispatchDetails: string | null;
};

/** Which picture the delivery scene draws. */
export type Scene = "waiting" | "packing" | "riding" | "delivered" | "closed";

export function sceneFor(status: OrderStatus): Scene {
  switch (status) {
    case "pending_payment":
      return "waiting";
    case "paid":
    case "processing":
      return "packing";
    case "dispatched":
      return "riding";
    case "delivered":
      return "delivered";
    default:
      return "closed";
  }
}

const STEPS = [
  { key: "placed", label: "Placed", at: (o: TrackedOrder) => o.placedAt },
  { key: "paid", label: "Paid", at: (o: TrackedOrder) => o.paidAt },
  { key: "prepared", label: "Being prepared", at: (o: TrackedOrder) => o.preparedAt },
  { key: "dispatched", label: "On its way", at: (o: TrackedOrder) => o.dispatchedAt },
  { key: "delivered", label: "Delivered", at: (o: TrackedOrder) => o.deliveredAt },
] as const;

const REACHED: Partial<Record<OrderStatus, number>> = { pending_payment: 0, paid: 1, processing: 2, dispatched: 3, delivered: 4 };

export type StepState = "done" | "now" | "next";

/**
 * The five steps with their times and where the order is now. Empty for cancelled and refunded orders,
 * which leave the happy path.
 */
export function trackingSteps(order: TrackedOrder): { key: string; label: string; at: string | null; state: StepState }[] {
  const reached = REACHED[order.status];
  if (reached === undefined) return [];
  return STEPS.map((s, i) => ({
    key: s.key,
    label: s.label,
    at: i <= reached ? s.at(order) : null,
    state: i < reached || order.status === "delivered" ? "done" : i === reached ? "now" : "next",
  }));
}

/** The big words at the top of the result. */
export function trackingHeadline(status: OrderStatus): { title: string; text: string } {
  switch (status) {
    case "pending_payment":
      return { title: "Waiting for payment", text: "We've saved your order. It will be prepared once it's paid." };
    case "paid":
      return { title: "Paid, thank you", text: "We'll start preparing your order soon." };
    case "processing":
      return { title: "Being prepared", text: "We're packing your order. We'll send it out soon." };
    case "dispatched":
      return { title: "On its way", text: "Your order has left our shop and is on its way to you." };
    case "delivered":
      return { title: "Delivered", text: "Your order has arrived. Enjoy, and thank you for shopping with us." };
    case "cancelled":
      return { title: "Cancelled", text: "This order was cancelled. If that's a surprise, get in touch." };
    case "refunded":
      return { title: "Refunded", text: "This order was refunded. Refunds can take a few days to reach you." };
  }
}

/** The first phone number in the delivery details, as a tel: link target, so the customer can call the rider. */
export function riderPhone(details: string | null): string | null {
  const match = details?.match(/\+?\d[\d\s-]{7,}\d/);
  if (!match) return null;
  const digits = match[0].replace(/[^\d+]/g, "");
  return digits.replace(/\D/g, "").length >= 9 ? digits : null;
}

/** Normalises what is typed in the order number box: "kw 1048", "KW-001048 " and "1048" all become "KW-001048". */
export function normalizeOrderNumber(raw: string): string | null {
  const digits = raw.toUpperCase().replace(/^\s*KW\s*-?\s*/, "").replace(/\s+/g, "");
  if (!/^\d{1,9}$/.test(digits)) return null;
  return `KW-${digits.padStart(6, "0")}`;
}
