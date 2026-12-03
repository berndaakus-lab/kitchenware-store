import { PageHeader } from "@/components/admin/ui";
import { CategoryForm } from "../category-form";
import { saveCategory } from "../actions";

export const metadata = { title: "Add category" };

export default function NewCategoryPage() {
  return (
    <>
      <PageHeader title="Add category" />
      <CategoryForm action={saveCategory.bind(null, null)} />
    </>
  );
}
