import { PageHeader } from "@/components/ui";
import { destinationOptions } from "@/lib/homepage/destinations";
import { createClient } from "@/lib/supabase/server";
import { saveCollection } from "../../actions";
import { CollectionForm } from "../collection-form";

export const metadata = { title: "Add collection" };

export default async function NewCollectionPage() {
  const supabase = await createClient();
  const { data } = await supabase.from("categories").select("slug, name").order("position").order("name");
  return (
    <>
      <PageHeader title="Add collection" />
      <CollectionForm action={saveCollection.bind(null, null)} options={destinationOptions(data ?? [])} />
    </>
  );
}
