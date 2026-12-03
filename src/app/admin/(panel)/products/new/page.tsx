import { PageHeader } from "@/components/admin/ui";
import { siteConfig } from "@/config/site";
import type { Category } from "@/lib/admin/types";
import { createClient } from "@/lib/supabase/server";
import { saveProduct } from "../actions";
import { ProductForm } from "../product-form";

export const metadata = { title: "Add product" };

export default async function NewProductPage() {
  const supabase = await createClient();
  const { data } = await supabase.from("categories").select("id, name").order("position").order("name");

  return (
    <>
      <PageHeader title="Add product" />
      <p className="mb-6 max-w-prose text-ink-muted">
        Save the details first, then add photos on the next screen.
      </p>
      <ProductForm
        action={saveProduct.bind(null, null)}
        categories={(data ?? []) as Pick<Category, "id" | "name">[]}
        currency={siteConfig.currency}
      />
    </>
  );
}
