"use server";

import { updateTag } from "next/cache";
import { redirect } from "next/navigation";
import { getAdmin, NOT_AUTHORISED } from "@/lib/admin/auth";
import { dbErrorState } from "@/lib/admin/db-errors";
import { errorState, formValues, type FormState } from "@/lib/admin/form-state";
import { MAX_COLLECTIONS, parseCollectionForm, parseHomepageForm, uuidSchema } from "@/lib/admin/validation";
import { PRODUCT_IMAGE_BUCKET } from "@/lib/images";
import { createClient } from "@/lib/supabase/server";

type Supabase = Awaited<ReturnType<typeof createClient>>;

/** Deletes a photo file that is no longer used. A failure only leaves an unused file behind. */
async function removeFile(supabase: Supabase, path: string | null | undefined) {
  if (!path) return;
  const { error } = await supabase.storage.from(PRODUCT_IMAGE_BUCKET).remove([path]);
  if (error) console.error("Photo cleanup failed", error);
}

export async function saveHomepage(_prev: FormState, formData: FormData): Promise<FormState> {
  if (!(await getAdmin())) return NOT_AUTHORISED;

  const values = formValues(formData);
  const parsed = parseHomepageForm(values);
  if (!parsed.ok) return errorState("Check the highlighted fields.", parsed.errors, values);

  const supabase = await createClient();
  const { data: before } = await supabase.from("homepage_content").select("hero_image_path").maybeSingle();

  const { error } = await supabase.from("homepage_content").upsert({ id: true, ...parsed.data });
  if (error) return dbErrorState(error, values);

  if (before?.hero_image_path && before.hero_image_path !== parsed.data.hero_image_path) {
    await removeFile(supabase, before.hero_image_path);
  }
  updateTag("homepage");
  return { status: "success", message: "Homepage saved. The shop shows it now.", values };
}

export async function saveCollection(id: string | null, _prev: FormState, formData: FormData): Promise<FormState> {
  if (!(await getAdmin())) return NOT_AUTHORISED;

  const values = formValues(formData);
  const parsed = parseCollectionForm(values);
  if (!parsed.ok) return errorState("Check the highlighted fields.", parsed.errors, values);
  if (id !== null && !uuidSchema.safeParse(id).success) return errorState("That collection no longer exists.", undefined, values);

  const supabase = await createClient();
  let oldPath: string | null = null;
  if (id) {
    const { data } = await supabase.from("homepage_collections").select("image_path").eq("id", id).maybeSingle();
    oldPath = data?.image_path ?? null;
  } else {
    const { count } = await supabase.from("homepage_collections").select("id", { count: "exact", head: true });
    if ((count ?? 0) >= MAX_COLLECTIONS) {
      return errorState(`The homepage has room for ${MAX_COLLECTIONS} collections. Delete one before adding another.`, undefined, values);
    }
  }

  const { error } = id
    ? await supabase.from("homepage_collections").update(parsed.data).eq("id", id)
    : await supabase.from("homepage_collections").insert(parsed.data);
  if (error) return dbErrorState(error, values);

  if (oldPath && oldPath !== parsed.data.image_path) await removeFile(supabase, oldPath);
  updateTag("homepage");
  redirect("/admin/homepage");
}

export async function deleteCollection(formData: FormData): Promise<void> {
  if (!(await getAdmin())) redirect("/admin/login");
  const id = uuidSchema.safeParse(formData.get("id"));
  if (!id.success) return;

  const supabase = await createClient();
  const { data } = await supabase.from("homepage_collections").select("image_path").eq("id", id.data).maybeSingle();
  const { error } = await supabase.from("homepage_collections").delete().eq("id", id.data);
  if (error) console.error("Delete collection failed", error);
  else await removeFile(supabase, data?.image_path);

  updateTag("homepage");
  redirect("/admin/homepage?notice=deleted");
}
