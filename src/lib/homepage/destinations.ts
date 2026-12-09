export type Destination = { href: string; label: string };

/** Places a homepage button or tile can lead to. The owner picks from this list instead of typing links. */
export function destinationOptions(categories: { slug: string; name: string }[], current?: string | null): Destination[] {
  const options: Destination[] = [
    { href: "/shop", label: "All products" },
    { href: "/shop?sort=newest&stock=in", label: "New arrivals" },
    ...categories.map((c) => ({ href: `/categories/${c.slug}`, label: `Category: ${c.name}` })),
  ];
  // A saved link to something no longer listed (for example a deleted category) stays visible and editable.
  if (current && !options.some((o) => o.href === current)) options.push({ href: current, label: `Other: ${current}` });
  return options;
}
