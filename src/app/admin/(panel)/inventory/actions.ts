"use server";

import { updateTag } from "next/cache";
import { getAdmin, NOT_AUTHORISED } from "@/lib/admin/auth";
import { errorState, formValues, type FormState } from "@/lib/admin/form-state";
import { parseStockForm } from "@/lib/admin/validation";
import { createClient } from "@/lib/supabase/server";

/** Add or remove stock through the database function, which logs every change and refuses negative stock. */
export async function adjustStock(_prev: FormState, formData: FormData): Promise<FormState> {
  if (!(await getAdmin())) return NOT_AUTHORISED;

  const values = formValues(formData);
  const parsed = parseStockForm(values);
  if (!parsed.ok) return errorState("Check the highlighted fields.", parsed.errors, values);

  const supabase = await createClient();
  const { data, error } = await supabase.rpc("adjust_stock", {
    p_product_id: parsed.data.productId,
    p_delta: parsed.data.delta,
    p_reason: parsed.data.reason,
    p_note: parsed.data.note,
  });

  if (error) {
    if (error.code === "23514") {
      return errorState("That would take stock below zero. Check the quantity.", { quantity: "More than you have in stock." }, values);
    }
    if (error.code === "P0002") return errorState("That product no longer exists.", undefined, values);
    if (error.code === "42501") return NOT_AUTHORISED;
    console.error("Stock adjustment failed", error);
    return errorState("Couldn't update stock. Try again in a moment.", undefined, values);
  }

  updateTag("catalogue");
  return { status: "success", message: `Stock is now ${data}.` };
}
