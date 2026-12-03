import { ACCEPTED_IMAGE_TYPES, MAX_UPLOAD_BYTES } from "@/lib/images";

const MAX_ORIGINAL_BYTES = 25 * 1024 * 1024;
const MAX_EDGE = 2000;

function toBlob(canvas: HTMLCanvasElement, type: string, quality: number): Promise<Blob | null> {
  return new Promise((resolve) => canvas.toBlob(resolve, type, quality));
}

/**
 * Browser-only. Shrinks a photo to at most 2000px on its longest side and re-encodes it as WebP
 * (JPEG where WebP isn't available). Phone photos of 8 MB become a few hundred KB, which keeps
 * the shop fast and the uploads within the 5 MB bucket limit.
 */
export async function prepareProductImage(file: File): Promise<{ blob: Blob; ext: "webp" | "jpg" }> {
  if (!(ACCEPTED_IMAGE_TYPES as readonly string[]).includes(file.type)) {
    throw new Error(`${file.name} isn't a JPEG, PNG, WebP or AVIF image.`);
  }
  if (file.size > MAX_ORIGINAL_BYTES) throw new Error(`${file.name} is larger than 25 MB.`);

  const bitmap = await createImageBitmap(file, { imageOrientation: "from-image" }).catch(() => {
    throw new Error(`${file.name} couldn't be read as an image.`);
  });
  const scale = Math.min(1, MAX_EDGE / Math.max(bitmap.width, bitmap.height));
  const width = Math.max(1, Math.round(bitmap.width * scale));
  const height = Math.max(1, Math.round(bitmap.height * scale));

  const canvas = document.createElement("canvas");
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext("2d");
  if (!ctx) throw new Error("This browser can't process images.");
  ctx.drawImage(bitmap, 0, 0, width, height);
  bitmap.close();

  let blob = await toBlob(canvas, "image/webp", 0.85);
  let ext: "webp" | "jpg" = "webp";
  if (!blob || blob.type !== "image/webp") {
    blob = await toBlob(canvas, "image/jpeg", 0.88);
    ext = "jpg";
  }
  if (!blob) throw new Error(`${file.name} couldn't be converted.`);
  if (blob.size > MAX_UPLOAD_BYTES) throw new Error(`${file.name} is still over 5 MB after shrinking. Try a smaller photo.`);
  return { blob, ext };
}
