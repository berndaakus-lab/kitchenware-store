import Image from "next/image";

type Props = {
  src: string | null;
  alt: string;
  /** Tell the browser how wide the image will be so it downloads the right size. */
  sizes: string;
  priority?: boolean;
  className?: string;
  /** Aspect ratio class. Listings use 4/5, the product page gallery uses square. */
  ratio?: "aspect-square" | "aspect-[4/5]" | "aspect-[3/2]";
  /** Extra classes for the image itself (hover zoom, entrance). */
  imageClassName?: string;
  /** A lifestyle photograph that fills the frame, instead of a product cut-out shown whole. */
  cover?: boolean;
  /** Corner radius class. Photographs are softly rounded, to match the buttons. */
  rounded?: string;
};

/**
 * Every product sits on the same pale surface at a reserved size, so listings never jump
 * while images load and the catalogue reads as one collection.
 */
export function ProductImage({ src, alt, sizes, priority = false, className = "", ratio = "aspect-[4/5]", imageClassName = "", cover = false, rounded = "rounded-xl" }: Props) {
  return (
    <div className={`relative w-full overflow-hidden ${rounded} bg-surface ${ratio} ${className}`}>
      {src ? (
        <Image
          src={src}
          alt={alt}
          fill
          sizes={sizes}
          // Above-the-fold photos load first; everything else waits until it is near the screen.
          loading={priority ? "eager" : "lazy"}
          fetchPriority={priority ? "high" : "auto"}
          // Local sample SVGs don't go through the optimiser.
          unoptimized={src.startsWith("/fixtures/")}
          className={`${cover ? "object-cover" : "object-contain p-[6%] mix-blend-multiply"} ${imageClassName}`}
        />
      ) : (
        <div className="flex h-full items-center justify-center px-4 text-center text-sm text-ink-muted">
          Photo coming soon
        </div>
      )}
    </div>
  );
}
