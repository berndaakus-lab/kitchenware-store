"use server";

import { updateTag } from "next/cache";
import { redirect } from "next/navigation";
import { getAdmin, NOT_AUTHORISED } from "@/lib/admin/auth";
import { dbErrorState } from "@/lib/admin/db-errors";
import { errorState, formValues, type FormState } from "@/lib/admin/form-state";
import { parseCategoryForm, uuidSchema } from "@/lib/admin/validation";
import { createClient } from "@/lib/supabase/server";

export async function saveCategory(id: string | null, _prev: FormState, formData: FormData): Promise<FormState> {
  if (!(await getAdmin())) return NOT_AUTHORISED;

  const values = formValues(formData);
  const parsed = parseCategoryForm(values);
  if (!parsed.ok) return errorState("Check the highlighted fields.", parsed.errors, values);
  if (id !== null && !uuidSchema.safeParse(id).success) return errorState("That category no longer exists.", undefined, values);

  const supabase = await createClient();
  const { error } = id
    ? await supabase.from("categories").update(parsed.data).eq("id", id)
    : await supabase.from("categories").insert(parsed.data);

  if (error) {
    return dbErrorState(error, values, {
      categories_slug_key: { field: "slug", message: "Another category already uses this web address." },
    });
  }

  updateTag("catalogue");
  redirect("/admin/categories");
}

export async function deleteCategory(formData: FormData): Promise<void> {
  if (!(await getAdmin())) redirect("/admin/login");
  const id = uuidSchema.safeParse(formData.get("id"));
  if (!id.success) return;

  const supabase = await createClient();
  // Products in this category are kept; the database sets their category to empty.
  const { error } = await supabase.from("categories").delete().eq("id", id.data);
  if (error) console.error("Delete category failed", error);

  updateTag("catalogue");
  redirect("/admin/categories");
}
