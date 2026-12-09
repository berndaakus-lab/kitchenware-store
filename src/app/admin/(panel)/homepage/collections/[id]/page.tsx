import { notFound } from "next/navigation";
import { DeleteDisclosure } from "@/components/admin/delete-disclosure";
import { PageHeader } from "@/components/ui";
import type { CollectionRow } from "@/lib/admin/types";
import { uuidSchema } from "@/lib/admin/validation";
import { destinationOptions } from "@/lib/homepage/destinations";
import { createClient } from "@/lib/supabase/server";
import { deleteCollection, saveCollection } from "../../actions";
import { CollectionForm } from "../collection-form";

// Signed-in, per-request page: it may wait for its data (loading.tsx covers the wait).
export const instant = false;

export const metadata = { title: "Edit collection" };

export default async function EditCollectionPage({ params }: PageProps<"/admin/homepage/collections/[id]">) {
  const { id } = await params;
  if (!uuidSchema.safeParse(id).success) notFound();

  const supabase = await createClient();
  const [{ data }, { data: categories }] = await Promise.all([
    supabase.from("homepage_collections").select("id, title, description, image_path, image_alt, href, position, is_active").eq("id", id).maybeSingle(),
    supabase.from("categories").select("slug, name").order("position").order("name"),
  ]);
  if (!data) notFound();
  const collection = data as CollectionRow;

  return (
    <>
      <PageHeader title={`Edit ${collection.title}`} />
      <CollectionForm
        action={saveCollection.bind(null, collection.id)}
        collection={collection}
        options={destinationOptions(categories ?? [], collection.href)}
      />
      <hr className="my-10 max-w-xl border-0 border-t border-line" />
      <DeleteDisclosure
        action={deleteCollection}
        id={collection.id}
        label="Delete collection"
        warning="This removes the tile and its photo from the homepage. Products and categories are not affected."
        confirmLabel="Delete this collection"
      />
    </>
  );
}
