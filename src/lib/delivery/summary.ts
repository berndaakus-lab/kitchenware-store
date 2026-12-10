import { DELIVERY_WINDOW_LABEL, isDeliveryKind, isDeliveryWindow, mapsLink, type DeliveryKind } from "./kinds";

/** An order's delivery answers, as the admin order page reads them. */
export type OrderDelivery = {
  orderNumber: string;
  customerName: string;
  customerPhone: string;
  kind: DeliveryKind;
  zoneName: string;
  address: string;
  instructions: string | null;
  town: string | null;
  station: string | null;
  digitalAddress: string | null;
  lat: number | null;
  lng: number | null;
  recipientName: string | null;
  recipientPhone: string | null;
  altPhone: string | null;
  window: string | null;
};

/** From an orders row; anything missing (an order from before delivery details) reads as a rider order. */
export function orderDelivery(row: Record<string, unknown>): OrderDelivery {
  const s = (k: string) => (typeof row[k] === "string" && row[k] !== "" ? (row[k] as string) : null);
  const n = (k: string) => (typeof row[k] === "number" ? (row[k] as number) : null);
  return {
    orderNumber: s("order_number") ?? "",
    customerName: s("customer_name") ?? "",
    customerPhone: s("customer_phone") ?? "",
    kind: isDeliveryKind(row.delivery_kind) ? row.delivery_kind : "rider",
    zoneName: s("delivery_zone_name") ?? "",
    address: s("delivery_address") ?? "",
    instructions: s("delivery_instructions"),
    town: s("delivery_town"),
    station: s("delivery_station"),
    digitalAddress: s("delivery_digital_address"),
    lat: n("delivery_lat"),
    lng: n("delivery_lng"),
    recipientName: s("recipient_name"),
    recipientPhone: s("recipient_phone"),
    altPhone: s("alt_phone"),
    window: s("delivery_window"),
  };
}

export function windowLabel(w: string | null): string | null {
  return isDeliveryWindow(w) ? DELIVERY_WINDOW_LABEL[w] : null;
}

/** Who to hand the order to: the named receiver if there is one, otherwise the customer. */
export function receiver(d: OrderDelivery): { name: string; phone: string } {
  return d.recipientName && d.recipientPhone ? { name: d.recipientName, phone: d.recipientPhone } : { name: d.customerName, phone: d.customerPhone };
}

/** Plain text to paste into WhatsApp for the rider or the bus driver: everything they need, nothing they don't. */
export function riderText(d: OrderDelivery): string {
  const to = receiver(d);
  const lines = [`Order ${d.orderNumber}`];
  if (d.kind === "station") {
    lines.push(`Send by: ${d.station ?? ""} to ${d.town ?? ""}`);
    lines.push(`Receiver: ${to.name}, ${to.phone}`);
  } else if (d.kind === "pickup") {
    lines.push("Customer collects at the shop");
    lines.push(`Name: ${to.name}, ${to.phone}`);
  } else {
    lines.push(`Deliver to: ${d.address}`);
    if (d.digitalAddress) lines.push(`Digital address: ${d.digitalAddress}`);
    const map = mapsLink(d);
    if (map) lines.push(`Map: ${map}`);
    lines.push(`Receiver: ${to.name}, ${to.phone}`);
    const w = windowLabel(d.window);
    if (w) lines.push(`Best time: ${w}`);
  }
  if (d.altPhone) lines.push(`Other number: ${d.altPhone}`);
  if (d.instructions) lines.push(`Notes: ${d.instructions}`);
  return lines.join("\n");
}

/** What the send-out box asks for, by way of sending. */
export const SEND_OUT_HINT: Record<DeliveryKind, { label: string; hint: string; placeholder: string }> = {
  rider: {
    label: "Delivery details (optional)",
    hint: "The customer sees this: the rider's name and number, and any fee to pay on arrival.",
    placeholder: "Rider: Kwesi, 024 555 0101. Pay GH₵30 on arrival.",
  },
  station: {
    label: "Bus details (optional)",
    hint: "The customer sees this: vehicle number or driver's phone, when it should arrive, and the fare to pay on collection.",
    placeholder: "VIP bus GT 1234-20, driver 024 555 0101. Arrives about 4pm. Fare GH₵40 on collection.",
  },
  pickup: {
    label: "Collection details (optional)",
    hint: "The customer sees this: when to come and who to ask for.",
    placeholder: "Ready from 10am. Ask for Efua at the counter.",
  },
};
