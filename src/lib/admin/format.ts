import type { OrderStatus } from "@/lib/orders/status";

const dateTime = new Intl.DateTimeFormat("en-GB", {
  day: "numeric",
  month: "short",
  year: "numeric",
  hour: "2-digit",
  minute: "2-digit",
  timeZone: "Africa/Accra",
});

/** "7 Dec 2026, 14:05" in Ghana time, whatever the server's own time zone is. */
export const formatDateTime = (iso: string) => dateTime.format(new Date(iso));

export function statusTone(status: OrderStatus): "neutral" | "good" | "warn" {
  if (status === "paid") return "warn"; // paid and waiting on the owner
  if (status === "processing" || status === "dispatched" || status === "delivered") return "good";
  return "neutral";
}
