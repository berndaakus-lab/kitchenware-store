"use server";

import { updateTag } from "next/cache";
import { redirect } from "next/navigation";
import { getAdmin, NOT_AUTHORISED } from "@/lib/admin/auth";
import { dbErrorState } from "@/lib/admin/db-errors";
import { errorState, formValues, type FormState } from "@/lib/admin/form-state";
import { parseProductForm, uuidSchema } from "@/lib/admin/validation";
import { PRODUCT_IMAGE_BUCKET } from "@/lib/images";
import { createClient } from "@/lib/supabase/server";

const UNIQUE = {
  products_slug_key: { field: "slug", message: "Another product already uses this web address." },
  products_sku_key: { field: "sku", message: "Another product already uses this product code." },
};

function refreshCatalogue() {
  updateTag("catalogue");
}

export async function saveProduct(id: string | null, _prev: FormState, formData: FormData): Promise<FormState> {
  if (!(await getAdmin())) return NOT_AUTHORISED;

  const values = formValues(formData);
  const parsed = parseProductForm(values);

  // Opening stock is only asked for when creating a product; later changes go through stock adjustments.
  let openingStock = 0;
  const errors: Record<string, string> = parsed.ok ? {} : { ...parsed.errors };
  if (id === null) {
    const raw = (values.initialStock ?? "").trim();
    if (raw !== "") {
      if (/^\d+$/.test(raw) && Number(raw) <= 1_000_000) openingStock = Number(raw);
      else errors.initialStock = "Enter a whole number, or leave this empty.";
    }
  }
  if (!parsed.ok || Object.keys(errors).length > 0) {
    return errorState("Check the highlighted fields.", errors, values);
  }
  if (id !== null && !uuidSchema.safeParse(id).success) {
    return errorState("That product no longer exists.", undefined, values);
  }

  const supabase = await createClient();
  const input = parsed.data;

  if (id === null) {
    const { data, error } = await supabase
      .from("products")
      .insert({ ...input, stock_quantity: 0, published_at: input.status === "active" ? new Date().toISOString() : null })
      .select("id")
      .single();
    if (error || !data) return dbErrorState(error, values, UNIQUE);

    if (openingStock > 0) {
      const { error: stockError } = await supabase.rpc("adjust_stock", {
        p_product_id: data.id,
        p_delta: openingStock,
        p_reason: "restock",
        p_note: "Opening stock",
      });
      if (stockError) {
        console.error("Opening stock failed", stockError);
        refreshCatalogue();
        redirect(`/admin/products/${data.id}?notice=stock-failed`);
      }
    }
    refreshCatalogue();
    redirect(`/admin/products/${data.id}?notice=created`);
  }

  // Keep the first publish date; only set it when a product goes live for the first time.
  const { data: existing } = await supabase.from("products").select("published_at").eq("id", id).maybeSingle();
  if (!existing) return errorState("That product no longer exists.", undefined, values);

  const { error } = await supabase
    .from("products")
    .update({
      ...input,
      published_at: input.status === "active" ? (existing.published_at ?? new Date().toISOString()) : existing.published_at,
    })
    .eq("id", id);
  if (error) return dbErrorState(error, values, UNIQUE);

  refreshCatalogue();
  return { status: "success", message: "Changes saved." };
}

/** Quick toggles on the product list: featured and available. */
export async function toggleProductFlag(formData: FormData): Promise<void> {
  if (!(await getAdmin())) redirect("/admin/login");
  const id = uuidSchema.safeParse(formData.get("id"));
  const flag = formData.get("flag");
  const value = formData.get("value") === "true";
  if (!id.success || (flag !== "is_featured" && flag !== "is_available")) return;

  const supabase = await createClient();
  const { error } = await supabase.from("products").update({ [flag]: value }).eq("id", id.data);
  if (error) console.error("Toggle failed", error);
  refreshCatalogue();
}

/** Archive hides a product from the shop but keeps it, and its order history, intact. */
export async function setProductStatus(formData: FormData): Promise<void> {
  if (!(await getAdmin())) redirect("/admin/login");
  const id = uuidSchema.safeParse(formData.get("id"));
  const status = formData.get("status");
  if (!id.success || (status !== "archived" && status !== "draft" && status !== "active")) return;

  const supabase = await createClient();
  const patch: { status: string; published_at?: string } = { status };
  if (status === "active") patch.published_at = new Date().toISOString();
  const { error } = await supabase.from("products").update(patch).eq("id", id.data);
  if (error) console.error("Status change failed", error);
  refreshCatalogue();
  redirect(status === "archived" ? "/admin/products?notice=archived" : `/admin/products/${id.data}`);
}

/** Permanent delete. Refused for any product that has been ordered; archive those instead. */
export async function deleteProduct(formData: FormData): Promise<void> {
  if (!(await getAdmin())) redirect("/admin/login");
  const id = uuidSchema.safeParse(formData.get("id"));
  if (!id.success) return;

  const supabase = await createClient();
  const { count } = await supabase.from("order_items").select("id", { count: "exact", head: true }).eq("product_id", id.data);
  if ((count ?? 0) > 0) redirect(`/admin/products/${id.data}?notice=has-orders`);

  const { data: images } = await supabase.from("product_images").select("storage_path").eq("product_id", id.data);
  const paths = (images ?? []).map((i) => i.storage_path);
  if (paths.length > 0) {
    const { error } = await supabase.storage.from(PRODUCT_IMAGE_BUCKET).remove(paths);
    if (error) console.error("Image cleanup failed", error);
  }

  const { error } = await supabase.from("products").delete().eq("id", id.data);
  if (error) {
    console.error("Delete product failed", error);
    redirect(`/admin/products/${id.data}?notice=delete-failed`);
  }
  refreshCatalogue();
  redirect("/admin/products?notice=deleted");
}
