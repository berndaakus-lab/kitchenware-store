"use server";

import { createHash, randomBytes } from "node:crypto";
import { redirect } from "next/navigation";
import { errorState, formValues } from "@/lib/admin/form-state";
import { siteConfig } from "@/config/site";
import { getUserId } from "@/lib/account/auth";
import type { OrderFormState } from "@/lib/checkout/state";
import { describeOrderError, parseCheckout } from "@/lib/checkout/validation";
import { hasPublicSupabaseEnv } from "@/lib/env";
import { allow } from "@/lib/rate-limit";
import { createAdminClient } from "@/lib/supabase/admin";

/**
 * Checkout, for guests and signed-in customers alike. The browser sends contact details, a delivery zone and product ids with
 * quantities. It never sends a price: create_order (database function, service role only)
 * looks up prices, works out the delivery fee and writes the order and its snapshots in one
 * transaction. The customer is then sent to a private order link; only a hash of its token is
 * stored, so an order can't be opened from its number alone.
 *
 * Orders are rate limited, and the honeypot field below stops simple form-filling bots.
 */
export async function placeOrder(_prev: OrderFormState, formData: FormData): Promise<OrderFormState> {
  const values = formValues(formData);

  if (values.website) {
    // A bot filled the hidden field. Say nothing useful.
    return errorState("We couldn't place your order just now. Please try again.", undefined, values);
  }

  const parsed = parseCheckout(values, siteConfig.phoneCallingCode);
  if (!parsed.ok) {
    return errorState("Please check the details marked below.", parsed.errors, values);
  }
  if (!hasPublicSupabaseEnv()) {
    return errorState("Checkout isn't available right now. Please try again later.", undefined, values);
  }

  if (!(await allow("order"))) {
    return errorState("That's a lot of orders in a short time. Please wait a few minutes, then try again.", undefined, values);
  }

  const token = randomBytes(32).toString("base64url");
  const tokenHash = createHash("sha256").update(token).digest("hex");
  const { data: order } = parsed;
  // Taken from the verified session, never from the form. If it can't be read, check out as a guest.
  const userId = await getUserId().catch(() => null);

  let number: string;
  try {
    const { data, error } = await createAdminClient().rpc("create_order", {
      p_items: order.items.map((i) => ({ product_id: i.id, quantity: i.quantity })),
      p_zone_id: order.zoneId,
      p_customer_name: order.name,
      p_customer_phone: order.phone,
      p_customer_email: order.email,
      p_address: order.address,
      p_instructions: order.instructions,
      p_access_token_hash: tokenHash,
      p_currency: siteConfig.currency,
      p_user_id: userId,
      // An unticked box sends nothing at all, so absence means "no messages".
      p_notify: values.notify === "on",
      p_delivery: order.delivery,
    });

    if (error) {
      const known = describeOrderError(error.message, error.details, error.hint);
      if (known.issue || /^[A-Z_]+$/.test(error.message)) {
        return { ...errorState(known.message, undefined, values), issues: known.issue ? [known.issue] : undefined };
      }
      console.error("create_order failed", error.message);
      return errorState(describeOrderError("UNKNOWN").message, undefined, values);
    }

    const row = (data as { out_order_number: string }[] | null)?.[0];
    if (!row) throw new Error("create_order returned no row");
    number = row.out_order_number;
  } catch (e) {
    console.error("placeOrder failed", e instanceof Error ? e.message : e);
    return errorState(describeOrderError("UNKNOWN").message, undefined, values);
  }

  // redirect() works by throwing, so it must stay outside the try block.
  redirect(`/orders/${number}?t=${token}&placed=1`);
}
