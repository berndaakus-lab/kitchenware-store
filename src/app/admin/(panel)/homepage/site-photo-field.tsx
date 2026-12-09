"use client";

import { useRef, useState } from "react";
import { inputClass } from "@/components/ui";
import { prepareProductImage } from "@/lib/image-resize";
import { ACCEPTED_IMAGE_TYPES, newSiteImagePath, PRODUCT_IMAGE_BUCKET, publicImageUrl } from "@/lib/images";
import { createClient } from "@/lib/supabase/client";

/**
 * One photo for the homepage. The file is shrunk in the browser and uploaded as soon as it is
 * chosen; the form then carries its path (hidden `imagePath`) and description with the rest of
 * the fields, so nothing changes on the shop until the form is saved.
 */
export function SitePhotoField({
  label,
  initialPath,
  initialAlt,
  altName,
  altError,
  pathError,
}: {
  label: string;
  initialPath: string | null;
  initialAlt: string | null;
  altName: string;
  altError?: string;
  pathError?: string;
}) {
  const fileInput = useRef<HTMLInputElement>(null);
  const [path, setPath] = useState(initialPath ?? "");
  const [busy, setBusy] = useState(false);
  const [problem, setProblem] = useState<string | null>(null);

  async function onFile(file: File | undefined) {
    if (!file) return;
    setProblem(null);
    setBusy(true);
    try {
      const { blob, ext } = await prepareProductImage(file);
      const next = newSiteImagePath(ext);
      const { error } = await createClient()
        .storage.from(PRODUCT_IMAGE_BUCKET)
        .upload(next, blob, { contentType: blob.type, cacheControl: "31536000", upsert: false });
      if (error) throw new Error("The photo couldn't be uploaded. Check you're still signed in.");
      setPath(next);
    } catch (e) {
      setProblem(e instanceof Error ? e.message : "The photo couldn't be added.");
    } finally {
      setBusy(false);
      if (fileInput.current) fileInput.current.value = "";
    }
  }

  const error = problem ?? pathError;
  return (
    <fieldset className="flex flex-col gap-3">
      <legend className="text-sm font-medium">{label}</legend>
      <input type="hidden" name="imagePath" value={path} />
      {path ? (
        // eslint-disable-next-line @next/next/no-img-element -- admin preview of a public bucket image
        <img src={publicImageUrl(path)} alt="" width={160} height={160} className="size-40 bg-surface object-cover" />
      ) : (
        <p className="text-sm text-ink-muted">No photo. The shop will use its standard picture.</p>
      )}
      <div className="flex flex-col gap-1.5">
        <label htmlFor={`${altName}-file`} className="text-sm text-ink-muted">
          {path ? "Replace photo" : "Add a photo"} (JPEG, PNG, WebP or AVIF)
        </label>
        <input
          ref={fileInput}
          id={`${altName}-file`}
          type="file"
          accept={ACCEPTED_IMAGE_TYPES.join(",")}
          disabled={busy}
          onChange={(e) => void onFile(e.target.files?.[0])}
          className={`${inputClass} py-2`}
        />
        {busy ? <p className="text-sm text-ink-muted">Uploading…</p> : null}
        {path ? (
          <button type="button" onClick={() => setPath("")} className="self-start text-sm text-pepper underline underline-offset-4">
            Remove photo
          </button>
        ) : null}
        {error ? <p role="alert" className="text-sm text-pepper">{error}</p> : null}
      </div>
      {path ? (
        <div className="flex flex-col gap-1.5">
          <label htmlFor={altName} className="text-sm font-medium">Describe the photo</label>
          <input
            id={altName}
            name={altName}
            maxLength={200}
            defaultValue={initialAlt ?? ""}
            aria-invalid={altError ? true : undefined}
            aria-describedby={altError ? `${altName}-error` : undefined}
            className={inputClass}
          />
          <p className="text-sm text-ink-muted">For people who can&apos;t see it and for search engines, for example &ldquo;Steel pots stacked on a kitchen counter&rdquo;.</p>
          {altError ? <p id={`${altName}-error`} role="alert" className="text-sm text-pepper">{altError}</p> : null}
        </div>
      ) : null}
    </fieldset>
  );
}
