import { notFound } from "next/navigation";
import { DeleteDisclosure } from "@/components/admin/delete-disclosure";
import { PageHeader } from "@/components/admin/ui";
import { uuidSchema } from "@/lib/admin/validation";
import type { Category } from "@/lib/admin/types";
import { createClient } from "@/lib/supabase/server";
import { CategoryForm } from "../category-form";
import { deleteCategory, saveCategory } from "../actions";

export const metadata = { title: "Edit category" };

export default async function EditCategoryPage({ params }: PageProps<"/admin/categories/[id]">) {
  const { id } = await params;
  if (!uuidSchema.safeParse(id).success) notFound();

  const supabase = await createClient();
  const { data } = await supabase
    .from("categories")
    .select("id, parent_id, slug, name, description, position, is_active")
    .eq("id", id)
    .maybeSingle();
  if (!data) notFound();
  const category = data as Category;

  return (
    <>
      <PageHeader title={`Edit ${category.name}`} />
      <CategoryForm action={saveCategory.bind(null, category.id)} category={category} />

      <hr className="my-10 max-w-xl border-0 border-t border-line" />
      <DeleteDisclosure
        action={deleteCategory}
        id={category.id}
        label="Delete category"
        warning="Products in this category stay in the shop but will have no category until you assign a new one."
        confirmLabel="Delete this category"
      />
    </>
  );
}
