"use server";

import { updateTag } from "next/cache";
import { getAdmin } from "@/lib/admin/auth";
import { uuidSchema } from "@/lib/admin/validation";
import { isProductImagePath, MAX_IMAGES_PER_PRODUCT, PRODUCT_IMAGE_BUCKET } from "@/lib/images";
import { createClient } from "@/lib/supabase/server";

export type ImageResult = { ok: true } | { ok: false; error: string };

const SIGN_IN_AGAIN: ImageResult = { ok: false, error: "Your session has ended. Sign in again." };
const FAILED: ImageResult = { ok: false, error: "Couldn't update the photos. Try again." };

/** Registers an image the browser has already uploaded to Storage (admin-only by storage policy). */
export async function addProductImage(productId: string, path: string, alt: string): Promise<ImageResult> {
  if (!(await getAdmin())) return SIGN_IN_AGAIN;
  if (!uuidSchema.safeParse(productId).success || !isProductImagePath(path, productId)) {
    return { ok: false, error: "That upload wasn't recognised." };
  }

  const supabase = await createClient();
  const { data: existing, error: listError } = await supabase
    .from("product_images")
    .select("position")
    .eq("product_id", productId);
  if (listError) return FAILED;
  if ((existing?.length ?? 0) >= MAX_IMAGES_PER_PRODUCT) {
    await supabase.storage.from(PRODUCT_IMAGE_BUCKET).remove([path]);
    return { ok: false, error: `A product can have up to ${MAX_IMAGES_PER_PRODUCT} photos.` };
  }

  const position = (existing ?? []).reduce((max, r) => Math.max(max, r.position), -1) + 1;
  const { error } = await supabase
    .from("product_images")
    .insert({ product_id: productId, storage_path: path, alt: alt.trim().slice(0, 200) || null, position });
  if (error) {
    console.error("Add image failed", error);
    await supabase.storage.from(PRODUCT_IMAGE_BUCKET).remove([path]);
    return FAILED;
  }

  updateTag("catalogue");
  return { ok: true };
}

export async function deleteProductImage(imageId: string): Promise<ImageResult> {
  if (!(await getAdmin())) return SIGN_IN_AGAIN;
  if (!uuidSchema.safeParse(imageId).success) return FAILED;

  const supabase = await createClient();
  const { data: image } = await supabase.from("product_images").select("storage_path").eq("id", imageId).maybeSingle();
  if (!image) return { ok: true };

  const { error } = await supabase.from("product_images").delete().eq("id", imageId);
  if (error) return FAILED;
  const { error: storageError } = await supabase.storage.from(PRODUCT_IMAGE_BUCKET).remove([image.storage_path]);
  if (storageError) console.error("Image file cleanup failed", storageError);

  updateTag("catalogue");
  return { ok: true };
}

/** Swap an image with its neighbour. The first image is the cover. */
export async function moveProductImage(imageId: string, direction: "earlier" | "later"): Promise<ImageResult> {
  if (!(await getAdmin())) return SIGN_IN_AGAIN;
  if (!uuidSchema.safeParse(imageId).success) return FAILED;

  const supabase = await createClient();
  const { data: target } = await supabase.from("product_images").select("product_id").eq("id", imageId).maybeSingle();
  if (!target) return FAILED;

  const { data: images, error } = await supabase
    .from("product_images")
    .select("id, position")
    .eq("product_id", target.product_id)
    .order("position")
    .order("created_at");
  if (error || !images) return FAILED;

  const order = images.map((i) => i.id);
  const from = order.indexOf(imageId);
  const to = direction === "earlier" ? from - 1 : from + 1;
  if (from === -1 || to < 0 || to >= order.length) return { ok: true };
  [order[from], order[to]] = [order[to], order[from]];

  // Renumber 0..n-1 so positions never drift or collide.
  for (const [position, id] of order.entries()) {
    const current = images.find((i) => i.id === id);
    if (current && current.position !== position) {
      const { error: updateError } = await supabase.from("product_images").update({ position }).eq("id", id);
      if (updateError) return FAILED;
    }
  }

  updateTag("catalogue");
  return { ok: true };
}

export async function updateImageAlt(imageId: string, alt: string): Promise<ImageResult> {
  if (!(await getAdmin())) return SIGN_IN_AGAIN;
  if (!uuidSchema.safeParse(imageId).success) return FAILED;

  const supabase = await createClient();
  const { error } = await supabase
    .from("product_images")
    .update({ alt: alt.trim().slice(0, 200) || null })
    .eq("id", imageId);
  if (error) return FAILED;

  updateTag("catalogue");
  return { ok: true };
}
