"use client";

import { useState } from "react";
import { ProductImage } from "./product-image";

type Img = { url: string; alt: string };

const arrow =
  "btn-motion absolute top-1/2 grid size-11 -translate-y-1/2 place-items-center rounded-full bg-paper/95 text-lg text-ink shadow-md ring-1 ring-line hover:bg-paper";

/**
 * Large photo in a soft frame, with arrows and a counter, and thumbnails beneath. With a single image
 * (or none) there are no controls. Arrows and thumbnails are real buttons, so the keyboard works.
 */
export function ProductGallery({ images, name }: { images: Img[]; name: string }) {
  const [index, setIndex] = useState(0);
  const current = images[index] ?? null;
  const many = images.length > 1;
  const go = (step: number) => setIndex((i) => (i + step + images.length) % images.length);

  return (
    <div>
      <div className="relative">
        <ProductImage
          src={current?.url ?? null}
          alt={current?.alt ?? name}
          sizes="(min-width: 1024px) 50vw, 100vw"
          priority
          ratio="aspect-square"
          rounded="rounded-3xl"
          className="ring-1 ring-line"
        />
        {many ? (
          <>
            <button type="button" aria-label="Previous photo" onClick={() => go(-1)} className={`${arrow} left-3`}>
              <span aria-hidden="true">‹</span>
            </button>
            <button type="button" aria-label="Next photo" onClick={() => go(1)} className={`${arrow} right-3`}>
              <span aria-hidden="true">›</span>
            </button>
            <p
              role="status"
              className="absolute bottom-3 right-3 rounded-full bg-paper/95 px-3 py-1 text-xs font-medium tabular-nums shadow-sm ring-1 ring-line"
            >
              {index + 1} / {images.length}
            </p>
          </>
        ) : null}
      </div>
      {many ? (
        <ul className="mt-4 flex gap-3 overflow-x-auto p-1" aria-label="Product photos">
          {images.map((img, i) => (
            <li key={img.url} className="w-16 shrink-0 sm:w-20">
              <button
                type="button"
                onClick={() => setIndex(i)}
                aria-label={`Show photo ${i + 1} of ${images.length}`}
                aria-current={i === index ? "true" : undefined}
                className={`btn-motion block w-full rounded-2xl ${i === index ? "ring-2 ring-enamel ring-offset-2 ring-offset-paper" : "opacity-75 hover:opacity-100"}`}
              >
                <ProductImage src={img.url} alt="" sizes="80px" ratio="aspect-square" rounded="rounded-2xl" />
              </button>
            </li>
          ))}
        </ul>
      ) : null}
    </div>
  );
}
