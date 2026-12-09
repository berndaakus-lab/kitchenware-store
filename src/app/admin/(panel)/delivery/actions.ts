"use server";

import { updateTag } from "next/cache";
import { redirect } from "next/navigation";
import { getAdmin, NOT_AUTHORISED } from "@/lib/admin/auth";
import { dbErrorState } from "@/lib/admin/db-errors";
import { errorState, formValues, type FormState } from "@/lib/admin/form-state";
import { parseDeliveryZoneForm, uuidSchema } from "@/lib/admin/validation";
import { createClient } from "@/lib/supabase/server";

type Supabase = Awaited<ReturnType<typeof createClient>>;

/** How many other options customers can pick at checkout. Checkout cannot work with none. */
async function otherActiveCount(supabase: Supabase, exceptId: string | null): Promise<number | null> {
  let query = supabase.from("delivery_zones").select("id", { count: "exact", head: true }).eq("is_active", true);
  if (exceptId) query = query.neq("id", exceptId);
  const { count, error } = await query;
  return error ? null : (count ?? 0);
}

export async function saveDeliveryZone(id: string | null, _prev: FormState, formData: FormData): Promise<FormState> {
  if (!(await getAdmin())) return NOT_AUTHORISED;

  const values = formValues(formData);
  const parsed = parseDeliveryZoneForm(values);
  if (!parsed.ok) return errorState("Check the highlighted fields.", parsed.errors, values);
  if (id !== null && !uuidSchema.safeParse(id).success) return errorState("That delivery option no longer exists.", undefined, values);

  const supabase = await createClient();

  // Hiding the only option customers can pick would stop every order at checkout.
  if (!parsed.data.is_active) {
    const others = await otherActiveCount(supabase, id);
    if (others === 0) {
      return errorState(
        "Customers need at least one delivery option to check out. Add or show another one first.",
        { isActive: "Keep at least one delivery option shown." },
        values,
      );
    }
  }

  const { error } = id
    ? await supabase.from("delivery_zones").update(parsed.data).eq("id", id)
    : await supabase.from("delivery_zones").insert(parsed.data);

  if (error) {
    return dbErrorState(error, values, {
      delivery_zones_name_key: { field: "name", message: "Another delivery option already uses this name." },
    });
  }

  updateTag("catalogue");
  redirect("/admin/delivery");
}

export async function deleteDeliveryZone(formData: FormData): Promise<void> {
  if (!(await getAdmin())) redirect("/admin/login");
  const id = uuidSchema.safeParse(formData.get("id"));
  if (!id.success) return;

  const supabase = await createClient();
  const { data: zone } = await supabase.from("delivery_zones").select("is_active").eq("id", id.data).maybeSingle();
  if (!zone) redirect("/admin/delivery");

  if (zone.is_active && (await otherActiveCount(supabase, id.data)) === 0) redirect("/admin/delivery?notice=last");

  // Past orders keep the option's name and fee as they were; only the link to this option is cleared.
  const { error } = await supabase.from("delivery_zones").delete().eq("id", id.data);
  if (error) console.error("Delete delivery option failed", error);

  updateTag("catalogue");
  redirect("/admin/delivery?notice=deleted");
}
