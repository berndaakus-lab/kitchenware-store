"use client";

import { useState } from "react";
import { ProductImage } from "./product-image";

type Img = { url: string; alt: string };

/** Large image with thumbnails beneath. With a single image (or none) there are no controls. */
export function ProductGallery({ images, name }: { images: Img[]; name: string }) {
  const [index, setIndex] = useState(0);
  const current = images[index] ?? null;

  return (
    <div>
      <ProductImage
        src={current?.url ?? null}
        alt={current?.alt ?? name}
        sizes="(min-width: 1024px) 50vw, 100vw"
        priority
        ratio="aspect-square"
      />
      {images.length > 1 ? (
        <ul className="mt-3 flex gap-2 overflow-x-auto" aria-label="Product photos">
          {images.map((img, i) => (
            <li key={img.url} className="w-16 shrink-0 sm:w-20">
              <button
                type="button"
                onClick={() => setIndex(i)}
                aria-label={`Show photo ${i + 1} of ${images.length}`}
                aria-current={i === index ? "true" : undefined}
                className={`block w-full rounded-md ${i === index ? "ring-2 ring-enamel ring-offset-2 ring-offset-paper" : "opacity-80 hover:opacity-100"}`}
              >
                <ProductImage src={img.url} alt="" sizes="80px" ratio="aspect-square" />
              </button>
            </li>
          ))}
        </ul>
      ) : null}
    </div>
  );
}
