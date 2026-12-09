"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";

const links = [
  { href: "/admin", label: "Overview" },
  { href: "/admin/orders", label: "Orders" },
  { href: "/admin/customers", label: "Customers" },
  { href: "/admin/products", label: "Products" },
  { href: "/admin/categories", label: "Categories" },
  { href: "/admin/homepage", label: "Homepage" },
  { href: "/admin/delivery", label: "Delivery" },
  { href: "/admin/inventory", label: "Inventory" },
];

/** Section tabs: the current one gets an enamel underline. Scrolls sideways on a phone. */
export function AdminNav() {
  const pathname = usePathname();
  return (
    <nav aria-label="Admin" className="-mx-2 flex overflow-x-auto">
      {links.map(({ href, label }) => {
        const current = href === "/admin" ? pathname === "/admin" : pathname.startsWith(href);
        return (
          <Link
            key={href}
            href={href}
            aria-current={current ? "page" : undefined}
            className={`inline-flex min-h-12 items-center whitespace-nowrap border-b-2 px-3 text-sm transition-colors ${
              current
                ? "border-enamel font-semibold text-ink"
                : "border-transparent font-medium text-ink-muted hover:border-line-strong hover:text-ink"
            }`}
          >
            {label}
          </Link>
        );
      })}
    </nav>
  );
}
