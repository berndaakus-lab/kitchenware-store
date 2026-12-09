"use client";

import { useRef, useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { buttonClass, inputClass, Notice } from "@/components/ui";
import { prepareProductImage } from "@/lib/image-resize";
import { ACCEPTED_IMAGE_TYPES, newProductImagePath, PRODUCT_IMAGE_BUCKET } from "@/lib/images";
import { createClient } from "@/lib/supabase/client";
import { addProductImage, deleteProductImage, moveProductImage, updateImageAlt, type ImageResult } from "./image-actions";

export type ManagedImage = { id: string; url: string; alt: string };

export function ImageManager({
  productId,
  productName,
  images,
  maxImages,
}: {
  productId: string;
  productName: string;
  images: ManagedImage[];
  maxImages: number;
}) {
  const router = useRouter();
  const fileInput = useRef<HTMLInputElement>(null);
  const [message, setMessage] = useState<{ kind: "error" | "success"; text: string } | null>(null);
  const [uploading, setUploading] = useState(false);
  const [pending, startTransition] = useTransition();
  const busy = uploading || pending;
  const room = maxImages - images.length;

  function run(action: () => Promise<ImageResult>, done?: string) {
    setMessage(null);
    startTransition(async () => {
      const result = await action();
      if (!result.ok) setMessage({ kind: "error", text: result.error });
      else if (done) setMessage({ kind: "success", text: done });
      router.refresh();
    });
  }

  async function onFiles(files: FileList | null) {
    if (!files || files.length === 0) return;
    setMessage(null);
    const selected = Array.from(files);
    if (selected.length > room) {
      setMessage({ kind: "error", text: `You can add ${room} more photo${room === 1 ? "" : "s"} to this product.` });
      if (fileInput.current) fileInput.current.value = "";
      return;
    }

    setUploading(true);
    const supabase = createClient();
    const problems: string[] = [];
    let added = 0;

    for (const file of selected) {
      try {
        const { blob, ext } = await prepareProductImage(file);
        const path = newProductImagePath(productId, ext);
        const { error: uploadError } = await supabase.storage
          .from(PRODUCT_IMAGE_BUCKET)
          .upload(path, blob, { contentType: blob.type, cacheControl: "31536000", upsert: false });
        if (uploadError) throw new Error(`${file.name} couldn't be uploaded. Check you're still signed in.`);

        const result = await addProductImage(productId, path, productName);
        if (!result.ok) {
          await supabase.storage.from(PRODUCT_IMAGE_BUCKET).remove([path]);
          throw new Error(result.error);
        }
        added += 1;
      } catch (e) {
        problems.push(e instanceof Error ? e.message : `${file.name} failed.`);
      }
    }

    setUploading(false);
    if (fileInput.current) fileInput.current.value = "";
    if (problems.length > 0) setMessage({ kind: "error", text: problems.join(" ") });
    else setMessage({ kind: "success", text: `${added} photo${added === 1 ? "" : "s"} added.` });
    router.refresh();
  }

  return (
    <section aria-labelledby="photos-heading" className="mt-5 max-w-2xl rounded-[1rem] border border-line bg-paper p-5 shadow-[0_1px_2px_rgb(14_29_56/0.04),0_4px_14px_rgb(14_29_56/0.04)] sm:p-6">
      <h2 id="photos-heading" className="text-heading">Photos</h2>
      <p className="mt-1 text-sm text-ink-muted">
        The first photo is the main one shown in the shop. Use JPEG, PNG, WebP or AVIF. Large photos are shrunk
        automatically. Up to {maxImages} per product.
      </p>

      <div aria-live="polite" className="mt-4 empty:hidden">
        {message ? <Notice kind={message.kind}>{message.text}</Notice> : null}
      </div>

      {images.length === 0 ? (
        <p className="mt-4 text-ink-muted">No photos yet. Products without a photo look unfinished, so add at least one.</p>
      ) : (
        <ol className="mt-4 divide-y divide-line border-y border-line">
          {images.map((image, index) => (
            <li key={image.id} className="flex flex-wrap items-start gap-4 py-4">
              {/* eslint-disable-next-line @next/next/no-img-element -- admin preview of a public bucket image */}
              <img src={image.url} alt={image.alt || productName} width={96} height={96} className="size-24 shrink-0 rounded-sm bg-surface object-cover" />
              <div className="flex min-w-48 flex-1 flex-col gap-2">
                <p className="text-sm font-medium">{index === 0 ? "Main photo" : `Photo ${index + 1}`}</p>
                <AltField imageId={image.id} initial={image.alt} disabled={busy} onSave={(alt) => run(() => updateImageAlt(image.id, alt), "Description saved.")} />
                <div className="flex flex-wrap gap-2">
                  <button type="button" disabled={busy || index === 0} onClick={() => run(() => moveProductImage(image.id, "earlier"))} className={buttonClass("secondary")}>
                    Move earlier<span className="sr-only"> (photo {index + 1})</span>
                  </button>
                  <button type="button" disabled={busy || index === images.length - 1} onClick={() => run(() => moveProductImage(image.id, "later"))} className={buttonClass("secondary")}>
                    Move later<span className="sr-only"> (photo {index + 1})</span>
                  </button>
                  <button type="button" disabled={busy} onClick={() => run(() => deleteProductImage(image.id), "Photo removed.")} className={buttonClass("danger")}>
                    Remove<span className="sr-only"> photo {index + 1}</span>
                  </button>
                </div>
              </div>
            </li>
          ))}
        </ol>
      )}

      <div className="mt-5 flex flex-col gap-1.5">
        <label htmlFor="photo-upload" className="text-sm font-medium">Add photos</label>
        <input
          ref={fileInput}
          id="photo-upload"
          type="file"
          multiple
          accept={ACCEPTED_IMAGE_TYPES.join(",")}
          disabled={busy || room <= 0}
          onChange={(e) => void onFiles(e.target.files)}
          className={`${inputClass} py-2`}
        />
        {uploading ? <p className="text-sm text-ink-muted">Uploading…</p> : null}
        {room <= 0 ? <p className="text-sm text-ink-muted">This product has the maximum number of photos.</p> : null}
      </div>
    </section>
  );
}

function AltField({
  imageId,
  initial,
  disabled,
  onSave,
}: {
  imageId: string;
  initial: string;
  disabled: boolean;
  onSave: (alt: string) => void;
}) {
  const [value, setValue] = useState(initial);
  const id = `alt-${imageId}`;
  return (
    <div className="flex flex-col gap-1.5">
      <label htmlFor={id} className="text-sm text-ink-muted">Description for screen readers and search</label>
      <div className="flex gap-2">
        <input id={id} value={value} maxLength={200} onChange={(e) => setValue(e.target.value)} className={inputClass} />
        <button type="button" disabled={disabled || value === initial} onClick={() => onSave(value)} className={buttonClass("secondary")}>
          Save
        </button>
      </div>
    </div>
  );
}
