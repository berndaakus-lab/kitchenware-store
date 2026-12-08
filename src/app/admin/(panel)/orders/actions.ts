"use server";

import { refresh, updateTag } from "next/cache";
import { getAdmin, NOT_AUTHORISED } from "@/lib/admin/auth";
import { errorState, formValues, type FormState } from "@/lib/admin/form-state";
import { createClient } from "@/lib/supabase/server";
import { ORDER_STATUS_LABEL, type OrderStatus } from "@/lib/orders/status";

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

/** Move an order to its next status. The database decides whether the move is allowed and logs it. */
export async function changeOrderStatus(_prev: FormState, formData: FormData): Promise<FormState> {
  if (!(await getAdmin())) return NOT_AUTHORISED;

  const values = formValues(formData);
  const id = values.id ?? "";
  const to = values.to ?? "";
  if (!UUID.test(id) || !Object.hasOwn(ORDER_STATUS_LABEL, to)) return errorState("That didn't look right. Reload the page.");

  const supabase = await createClient();
  const { data: restocked, error } = await supabase.rpc("admin_set_order_status", {
    p_order_id: id,
    p_to: to,
    p_note: values.note ?? null,
    p_dispatch_details: values.dispatch_details ?? null,
    p_restock: values.restock === "on",
  });

  if (error) {
    if (error.message === "NOTE_REQUIRED") {
      return errorState("Say why, so there's a record of it.", { note: "A reason is needed for a paid order." }, values);
    }
    if (error.message === "BAD_TRANSITION") {
      refresh(); // someone else (or another tab) already moved it
      return errorState("This order has already moved on. The page now shows where it is.");
    }
    if (error.code === "42501") return NOT_AUTHORISED;
    console.error("Order status change failed", error);
    return errorState("Couldn't update the order. Try again in a moment.", undefined, values);
  }

  if (restocked) updateTag("catalogue");
  refresh();
  const label = ORDER_STATUS_LABEL[to as OrderStatus].toLowerCase();
  return { status: "success", message: `Order is now ${label}.${restocked ? " Items are back in stock." : ""}` };
}

/** The owner's private note, the delivery details the customer sees, and clearing "needs attention". */
export async function saveOrderNotes(_prev: FormState, formData: FormData): Promise<FormState> {
  if (!(await getAdmin())) return NOT_AUTHORISED;

  const values = formValues(formData);
  const id = values.id ?? "";
  if (!UUID.test(id)) return errorState("That didn't look right. Reload the page.");

  const supabase = await createClient();
  const { error } = await supabase.rpc("admin_update_order", {
    p_order_id: id,
    p_admin_note: values.admin_note ?? "",
    p_dispatch_details: values.dispatch_details ?? "",
    p_resolve: values.resolve === "on",
  });

  if (error) {
    if (error.code === "42501") return NOT_AUTHORISED;
    console.error("Order note save failed", error);
    return errorState("Couldn't save. Try again in a moment.", undefined, values);
  }
  refresh();
  return { status: "success", message: "Saved." };
}
