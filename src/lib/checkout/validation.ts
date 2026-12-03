import { normalizePhone } from "@/lib/phone";

export type CheckoutInput = {
  items: { id: string; quantity: number }[];
  zoneId: string;
  name: string;
  /** International format, e.g. +2348012345678. */
  phone: string;
  email: string | null;
  address: string;
  instructions: string | null;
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
  if (!phone) errors.phone = "Enter a phone number we can reach you on, like 0801 234 5678.";

  const emailRaw = (values.email ?? "").trim();
  if (emailRaw && (emailRaw.length > 254 || !EMAIL.test(emailRaw))) errors.email = "Enter a valid email address, or leave this empty.";

  const address = (values.address ?? "").trim();
  if (!address) errors.address = "Enter the address we should deliver to.";
  else if (address.length > 500) errors.address = "That address is too long. Keep it under 500 characters.";

  const instructions = (values.instructions ?? "").trim();
  if (instructions.length > 500) errors.instructions = "Keep delivery notes under 500 characters.";

  const zoneId = (values.zoneId ?? "").trim();
  if (!zoneId) errors.zoneId = "Choose how you'd like to receive your order.";

  if (Object.keys(errors).length > 0 || !phone) return { ok: false, errors };
  return {
    ok: true,
    data: { items, zoneId, name, phone, email: emailRaw || null, address, instructions: instructions || null },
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
