import { isDeliveryKind, isDeliveryWindow, normalizeDigitalAddress, type DeliveryKind, type DeliveryWindow } from "@/lib/delivery/kinds";
import { normalizePhone } from "@/lib/phone";

/** The delivery answers create_order keeps, by way of sending. Only what fits the way is filled in. */
export type DeliveryAnswers = {
  kind: DeliveryKind;
  town?: string;
  station?: string;
  digital_address?: string;
  lat?: number;
  lng?: number;
  window?: DeliveryWindow;
  recipient_name?: string;
  recipient_phone?: string;
  alt_phone?: string;
};

/** What a pick-up order keeps as its address, so the order list still reads sensibly. */
export const PICKUP_ADDRESS = "Pick up at the shop";

export type CheckoutInput = {
  items: { id: string; quantity: number }[];
  zoneId: string;
  name: string;
  /** International format, e.g. +2348012345678. */
  phone: string;
  email: string | null;
  address: string;
  instructions: string | null;
  delivery: DeliveryAnswers;
};

export type CheckoutParse =
  | { ok: true; data: CheckoutInput }
  | { ok: false; errors: Record<string, string> };

const ID = /^[\w-]{1,64}$/;
const EMAIL = /^[^@\s]+@[^@\s]+\.[^@\s]{2,}$/;

/**
 * Check the checkout form on the server. Prices are not part of the input at all: the form sends
 * product ids and quantities, and create_order looks the prices up itself.
 */
export function parseCheckout(values: Record<string, string>, callingCode: string): CheckoutParse {
  const errors: Record<string, string> = {};

  let items: CheckoutInput["items"] = [];
  try {
    const raw: unknown = JSON.parse(values.items || "[]");
    if (!Array.isArray(raw)) throw new Error("not an array");
    items = raw.map((r) => {
      const o = r as { id?: unknown; quantity?: unknown };
      if (typeof o.id !== "string" || !ID.test(o.id) || !Number.isInteger(o.quantity) || (o.quantity as number) < 1 || (o.quantity as number) > 99) {
        throw new Error("bad line");
      }
      return { id: o.id, quantity: o.quantity as number };
    });
  } catch {
    errors.items = "We couldn't read your cart. Please go back to the cart and try again.";
  }
  if (!errors.items && items.length === 0) errors.items = "Your cart is empty.";
  if (!errors.items && items.length > 50) errors.items = "That's more items than we can take in one order.";

  const name = (values.name ?? "").trim().replace(/\s+/g, " ");
  if (!name) errors.name = "Enter your name.";
  else if (name.length > 120) errors.name = "That name is too long.";

  const phone = normalizePhone(values.phone ?? "", callingCode);
  if (!phone) errors.phone = "Enter a phone number we can reach you on, like 024 123 4567.";

  const emailRaw = (values.email ?? "").trim();
  if (emailRaw && (emailRaw.length > 254 || !EMAIL.test(emailRaw))) errors.email = "Enter a valid email address, or leave this empty.";

  // The way of sending the customer saw. create_order checks it against the option, in case the shop changed it.
  const kind: DeliveryKind = isDeliveryKind(values.deliveryKind) ? values.deliveryKind : "rider";
  const delivery: DeliveryAnswers = { kind };
  const line = (key: string) => (values[key] ?? "").trim().replace(/\s+/g, " ");

  let address = "";
  if (kind === "rider") {
    address = (values.address ?? "").trim();
    if (!address) errors.address = "Enter the address or area, with a landmark if you can.";
    else if (address.length > 500) errors.address = "That address is too long. Keep it under 500 characters.";

    const gps = line("digitalAddress");
    if (gps) {
      const normal = normalizeDigitalAddress(gps);
      if (normal) delivery.digital_address = normal;
      else errors.digitalAddress = "Enter a digital address like GA-123-4567, or leave this empty.";
    }

    const lat = Number(values.lat);
    const lng = Number(values.lng);
    if (values.lat && values.lng && Number.isFinite(lat) && Number.isFinite(lng) && Math.abs(lat) <= 90 && Math.abs(lng) <= 180) {
      delivery.lat = Math.round(lat * 1e6) / 1e6;
      delivery.lng = Math.round(lng * 1e6) / 1e6;
    }

    if (isDeliveryWindow(values.window)) delivery.window = values.window;
  } else if (kind === "station") {
    const town = line("town");
    const station = line("station");
    if (!town) errors.town = "Enter the town we should send it to.";
    else if (town.length > 80) errors.town = "Keep the town under 80 characters.";
    if (!station) errors.station = "Enter the station or bus company, for example Kejetia, VIP.";
    else if (station.length > 80) errors.station = "Keep the station under 80 characters.";
    delivery.town = town;
    delivery.station = station;
    address = `${station}, ${town}`;
  } else {
    address = PICKUP_ADDRESS;
  }

  const recipientName = line("recipientName");
  const recipientRaw = line("recipientPhone");
  if (recipientName.length > 120) errors.recipientName = "That name is too long.";
  else if (recipientName) delivery.recipient_name = recipientName;
  if (recipientRaw) {
    const p = normalizePhone(recipientRaw, callingCode);
    if (p) delivery.recipient_phone = p;
    else errors.recipientPhone = "Enter their phone number, like 024 123 4567.";
  }
  if (recipientName && !recipientRaw) errors.recipientPhone = "Add their phone number so we can reach them.";

  const altRaw = line("altPhone");
  if (altRaw) {
    const p = normalizePhone(altRaw, callingCode);
    if (!p) errors.altPhone = "Enter another number like 024 123 4567, or leave this empty.";
    else if (p !== phone) delivery.alt_phone = p;
  }

  const instructions = (values.instructions ?? "").trim();
  if (instructions.length > 500) errors.instructions = "Keep delivery notes under 500 characters.";

  const zoneId = (values.zoneId ?? "").trim();
  if (!zoneId) errors.zoneId = "Choose how you'd like to receive your order.";

  if (Object.keys(errors).length > 0 || !phone) return { ok: false, errors };
  return {
    ok: true,
    data: { items, zoneId, name, phone, email: emailRaw || null, address, instructions: instructions || null, delivery },
  };
}

export type OrderIssue = { productId: string; kind: "unavailable" | "stock"; available?: number };

/** Turn a create_order error code into words a customer can act on. */
export function describeOrderError(
  code: string,
  detail?: string | null,
  hint?: string | null,
): { message: string; issue?: OrderIssue } {
  switch (code) {
    case "ITEM_UNAVAILABLE":
      return {
        message: "One of the items in your cart is no longer available. We've updated your cart, so please check it and try again.",
        issue: detail ? { productId: detail, kind: "unavailable" } : undefined,
      };
    case "INSUFFICIENT_STOCK":
      return {
        message: "We don't have enough of one item for your order. We've updated your cart, so please check it and try again.",
        issue: detail ? { productId: detail, kind: "stock", available: Number(hint ?? 0) || 0 } : undefined,
      };
    case "BAD_ZONE":
      return { message: "That delivery option isn't available any more. Please choose another." };
    case "DELIVERY_CHANGED":
      return { message: "We've just changed how that delivery option works. Please reload the page and check your delivery details." };
    case "BAD_DELIVERY":
      return { message: "Please enter the town and station we should send your order to." };
    case "EMPTY_CART":
      return { message: "Your cart is empty." };
    case "BAD_QUANTITY":
    case "BAD_ITEM":
    case "TOO_MANY_LINES":
    case "ORDER_TOO_LARGE":
      return { message: "We couldn't accept the quantities in your cart. Please review your cart and try again." };
    default:
      return { message: "We couldn't place your order just now. Nothing has been charged. Please try again." };
  }
}
