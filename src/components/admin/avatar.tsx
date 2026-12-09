const sizes = {
  sm: "size-8 text-xs",
  md: "size-11 text-sm",
  lg: "size-14 text-base",
  xl: "size-20 text-xl",
} as const;

function initialsOf(name: string): string {
  const words = name.trim().split(/\s+/).filter(Boolean);
  if (words.length === 0) return "?";
  const letters = words.length === 1 ? words[0].slice(0, 2) : words[0][0] + words[1][0];
  return letters.toUpperCase();
}

/**
 * A round picture with a soft ring: a product photo or a person's picture, or their initials when there is
 * none. The picture is decoration next to the name, so it is hidden from screen readers.
 */
export function Avatar({ name, src, size = "md" }: { name: string; src?: string | null; size?: keyof typeof sizes }) {
  const box = `${sizes[size]} shrink-0 rounded-full`;
  return src ? (
    // eslint-disable-next-line @next/next/no-img-element -- small admin avatar; the optimiser is for the storefront
    <img
      src={src}
      alt=""
      width={80}
      height={80}
      loading="lazy"
      className={`${box} bg-surface object-cover shadow-sm ring-2 ring-paper outline outline-1 outline-line`}
    />
  ) : (
    <span
      aria-hidden="true"
      className={`${box} inline-flex select-none items-center justify-center bg-enamel/10 font-semibold tracking-wide text-enamel shadow-sm ring-2 ring-paper outline outline-1 outline-line`}
    >
      {initialsOf(name)}
    </span>
  );
}
