import Link from "next/link";
import { availabilityOf, type ProductSummary } from "@/lib/catalogue/types";
import { Price } from "./price";
import { ProductImage } from "./product-image";
import { Reveal } from "./reveal";

/** Borderless listing entry: photograph, name, price, and a stock note only when it matters. */
export function ProductTile({ product, priority = false, sizes }: { product: ProductSummary; priority?: boolean; sizes?: string }) {
  const stock = availabilityOf(product);
  const note = stock.state === "in_stock" ? null : stock;
  return (
    <article className="group">
      <Link href={`/products/${product.slug}`} className="block">
        <div className={stock.purchasable ? "" : "opacity-70"}>
          <ProductImage
            src={product.coverUrl}
            // The name is already in the link; only a description that adds something is read out too.
            alt={product.coverAlt && product.coverAlt !== product.name ? product.coverAlt : ""}
            sizes={sizes ?? "(min-width: 1024px) 22vw, (min-width: 640px) 33vw, 50vw"}
            priority={priority}
            imageClassName="zoom-img"
          />
        </div>
        <h3 className="mt-3 font-sans text-base font-medium leading-snug group-hover:underline group-hover:decoration-1 group-hover:underline-offset-4">
          {product.name}
        </h3>
      </Link>
      <div className="mt-1">
        <Price priceMinor={product.priceMinor} compareAtMinor={product.compareAtMinor} />
        {note ? (
          <p className={`mt-0.5 text-sm ${note.state === "low" ? "text-pepper" : "text-ink-muted"}`}>{note.label}</p>
        ) : null}
      </div>
    </article>
  );
}

export function ProductGrid({ products, priorityCount = 0 }: { products: ProductSummary[]; priorityCount?: number }) {
  return (
    <ul className="grid grid-cols-2 gap-x-4 gap-y-9 sm:grid-cols-3 sm:gap-x-6 lg:grid-cols-4">
      {products.map((p, i) => (
        <li key={p.id}>
          <Reveal index={i}>
            <ProductTile product={p} priority={i < priorityCount} />
          </Reveal>
        </li>
      ))}
    </ul>
  );
}
