/** The admin sections, grouped as they appear in the sidebar. Every route here already exists. */

export type IconName =
  | "grid"
  | "bag"
  | "users"
  | "box"
  | "tag"
  | "clip"
  | "home"
  | "truck"
  | "search"
  | "bell"
  | "menu"
  | "shop"
  | "out"
  | "x"
  | "trend"
  | "card"
  | "stock"
  | "alert"
  | "right"
  | "plus"
  | "check";

/** Which count (if any) is shown next to a link. */
export type CountKey = "orders" | "stock" | "attention";

export type NavItem = { href: string; label: string; icon: IconName; count?: CountKey };
export type NavGroup = { label: string; items: NavItem[] };

export const NAV_GROUPS: NavGroup[] = [
  {
    label: "Shop",
    items: [
      { href: "/admin", label: "Overview", icon: "grid" },
      { href: "/admin/orders", label: "Orders", icon: "bag", count: "orders" },
      { href: "/admin/customers", label: "Customers", icon: "users" },
    ],
  },
  {
    label: "Catalogue",
    items: [
      { href: "/admin/products", label: "Products", icon: "box" },
      { href: "/admin/categories", label: "Categories", icon: "tag" },
      { href: "/admin/inventory", label: "Inventory", icon: "clip", count: "stock" },
    ],
  },
  {
    label: "Storefront",
    items: [
      { href: "/admin/homepage", label: "Homepage", icon: "home" },
      { href: "/admin/delivery", label: "Delivery", icon: "truck" },
    ],
  },
];

/** The five links on a phone's bottom bar; "More" opens the full menu. */
export const TAB_ITEMS: (NavItem & { short: string })[] = [
  { href: "/admin", label: "Overview", short: "Overview", icon: "grid" },
  { href: "/admin/orders", label: "Orders", short: "Orders", icon: "bag", count: "orders" },
  { href: "/admin/products", label: "Products", short: "Products", icon: "box" },
  { href: "/admin/inventory", label: "Inventory", short: "Stock", icon: "clip", count: "stock" },
];

/** True when `pathname` is on the section that `href` points to. Overview matches only itself. */
export function isCurrent(pathname: string, href: string): boolean {
  if (href === "/admin") return pathname === "/admin";
  return pathname === href || pathname.startsWith(`${href}/`);
}
