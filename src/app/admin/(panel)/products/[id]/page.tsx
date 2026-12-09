import { notFound } from "next/navigation";
import { Avatar } from "@/components/admin/avatar";
import { Chip } from "@/components/admin/admin-ui";
import { DeleteDisclosure } from "@/components/admin/delete-disclosure";
import { StockAdjustForm } from "@/components/admin/stock-adjust-form";
import { Notice, PageHeader, buttonClass } from "@/components/ui";
import { siteConfig } from "@/config/site";
import { STATUS_LABEL, stockLabel, type Category, type ProductImageRow, type ProductRow } from "@/lib/admin/types";
import { uuidSchema } from "@/lib/admin/validation";
import { MAX_IMAGES_PER_PRODUCT, publicImageUrl } from "@/lib/images";
import { createClient } from "@/lib/supabase/server";
import { deleteProduct, saveProduct, setProductStatus } from "../actions";
import { ImageManager } from "../image-manager";
import { ProductForm } from "../product-form";

// Signed-in, per-request page: it may wait for its data (loading.tsx covers the wait).
export const instant = false;

export const metadata = { title: "Edit product" };

const NOTICES: Record<string, { kind: "success" | "error"; text: string }> = {
  created: { kind: "success", text: "Product added. Add photos below so it looks right in the shop." },
  "stock-failed": { kind: "error", text: "The product was added, but opening stock couldn't be saved. Set it under Stock." },
  "has-orders": { kind: "error", text: "This product has been ordered, so it can't be deleted. Archive it instead to hide it from the shop." },
  "delete-failed": { kind: "error", text: "Couldn't delete the product. Try again in a moment." },
};

const MOVEMENT_REASON: Record<string, string> = {
  sale: "Sale",
  restock: "New delivery",
  adjustment: "Stock count or damage",
  return: "Customer return",
  correction: "Correction",
};

export default async function EditProductPage({ params, searchParams }: PageProps<"/admin/products/[id]">) {
  const [{ id }, sp] = await Promise.all([params, searchParams]);
  if (!uuidSchema.safeParse(id).success) notFound();
  const rawNotice = Array.isArray(sp.notice) ? sp.notice[0] : sp.notice;
  const notice = rawNotice ? NOTICES[rawNotice] : undefined;

  const supabase = await createClient();
  const [{ data: product }, { data: categories }, { data: images }, { data: movements }] = await Promise.all([
    supabase
      .from("products")
      .select("id, category_id, slug, name, description, specs, sku, price_minor, compare_at_price_minor, stock_quantity, track_inventory, status, is_available, is_featured, published_at, updated_at")
      .eq("id", id)
      .maybeSingle(),
    supabase.from("categories").select("id, name").order("position").order("name"),
    supabase.from("product_images").select("id, product_id, storage_path, alt, position").eq("product_id", id).order("position").order("created_at"),
    supabase.from("stock_movements").select("id, delta, reason, note, created_at").eq("product_id", id).order("created_at", { ascending: false }).limit(10),
  ]);
  if (!product) notFound();

  const p = product as ProductRow;
  const stock = stockLabel(p);
  const imageRows = (images ?? []) as ProductImageRow[];

  return (
    <>
      <PageHeader
        title={p.name}
        media={<Avatar name={p.name} src={imageRows[0] ? publicImageUrl(imageRows[0].storage_path) : null} size="xl" />}
      >
        <Chip tone={p.status === "active" ? "good" : "neutral"}>{STATUS_LABEL[p.status]}</Chip>
        <Chip tone={stock.tone}>{stock.text}</Chip>
      </PageHeader>

      {notice ? <div className="mb-6 max-w-2xl"><Notice kind={notice.kind}>{notice.text}</Notice></div> : null}

      <ProductForm
        action={saveProduct.bind(null, p.id)}
        categories={(categories ?? []) as Pick<Category, "id" | "name">[]}
        product={p}
        currency={siteConfig.currency}
      />

            <ImageManager
        productId={p.id}
        productName={p.name}
        maxImages={MAX_IMAGES_PER_PRODUCT}
        images={imageRows.map((i) => ({ id: i.id, url: publicImageUrl(i.storage_path), alt: i.alt ?? "" }))}
      />

            <section aria-labelledby="stock-heading" className="mt-5 max-w-2xl rounded-[1rem] border border-line bg-paper p-5 shadow-[0_1px_2px_rgb(14_29_56/0.04),0_4px_14px_rgb(14_29_56/0.04)] sm:p-6">
        <h2 id="stock-heading" className="text-heading">Stock</h2>
        {p.track_inventory ? (
          <>
            <p className="mt-1 text-ink-muted">Currently {p.stock_quantity} in stock.</p>
            <div className="mt-4">
              <StockAdjustForm productId={p.id} idPrefix="stock" />
            </div>
            {(movements ?? []).length > 0 ? (
              <>
                <h3 className="mt-8 text-sm font-medium">Recent changes</h3>
                <ul className="mt-2 divide-y divide-line border-t border-line text-sm">
                  {(movements ?? []).map((m) => (
                    <li key={m.id} className="flex flex-wrap items-baseline justify-between gap-2 py-2">
                      <span>
                        <span className="font-medium tabular-nums">{m.delta > 0 ? `+${m.delta}` : m.delta}</span>{" "}
                        {MOVEMENT_REASON[m.reason] ?? m.reason}
                        {m.note ? <span className="text-ink-muted">: {m.note}</span> : null}
                      </span>
                      <time dateTime={m.created_at} className="text-ink-muted">
                        {new Date(m.created_at).toLocaleString(siteConfig.locale, { dateStyle: "medium", timeStyle: "short" })}
                      </time>
                    </li>
                  ))}
                </ul>
              </>
            ) : null}
          </>
        ) : (
          <p className="mt-1 text-ink-muted">Stock isn&apos;t tracked for this product. Tick “Track stock” above to start counting.</p>
        )}
      </section>

            <section aria-labelledby="remove-heading" className="mt-5 flex max-w-2xl flex-col gap-4 rounded-[1rem] border border-line bg-paper p-5 shadow-[0_1px_2px_rgb(14_29_56/0.04),0_4px_14px_rgb(14_29_56/0.04)] sm:p-6">
        <h2 id="remove-heading" className="text-heading">Remove from the shop</h2>
        {p.status === "archived" ? (
          <form action={setProductStatus}>
            <input type="hidden" name="id" value={p.id} />
            <input type="hidden" name="status" value="draft" />
            <button type="submit" className={buttonClass("secondary")}>Restore as draft</button>
          </form>
        ) : (
          <form action={setProductStatus}>
            <input type="hidden" name="id" value={p.id} />
            <input type="hidden" name="status" value="archived" />
            <button type="submit" className={buttonClass("secondary")}>Archive product</button>
            <p className="mt-2 text-sm text-ink-muted">Hides it from the shop. Past orders keep its name and price.</p>
          </form>
        )}
        <DeleteDisclosure
          action={deleteProduct}
          id={p.id}
          label="Delete permanently"
          warning="This removes the product and its photos for good. Products that have been ordered can't be deleted; archive them instead."
          confirmLabel="Delete this product"
        />
      </section>
    </>
  );
}
