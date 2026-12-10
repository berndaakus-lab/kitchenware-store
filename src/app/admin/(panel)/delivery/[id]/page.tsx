import { notFound } from "next/navigation";
import { DeleteDisclosure } from "@/components/admin/delete-disclosure";
import { PageHeader } from "@/components/ui";
import { uuidSchema } from "@/lib/admin/validation";
import type { DeliveryZoneRow } from "@/lib/admin/types";
import { createClient } from "@/lib/supabase/server";
import { DeliveryForm } from "../delivery-form";
import { deleteDeliveryZone, saveDeliveryZone } from "../actions";

// Signed-in, per-request page: it may wait for its data (loading.tsx covers the wait).
export const instant = false;

export const metadata = { title: "Edit delivery option" };

export default async function EditDeliveryPage({ params }: PageProps<"/admin/delivery/[id]">) {
  const { id } = await params;
  if (!uuidSchema.safeParse(id).success) notFound();

  const supabase = await createClient();
  const { data } = await supabase
    .from("delivery_zones")
    .select("id, name, fee_minor, free_over_minor, position, is_active, kind")
    .eq("id", id)
    .maybeSingle();
  if (!data) notFound();
  const zone = data as DeliveryZoneRow;

  return (
    <>
      <PageHeader title={`Edit ${zone.name}`} />
      <DeliveryForm action={saveDeliveryZone.bind(null, zone.id)} zone={zone} />

      <hr className="my-10 max-w-xl border-0 border-t border-line" />
      <DeleteDisclosure
        action={deleteDeliveryZone}
        id={zone.id}
        label="Delete delivery option"
        warning="Past orders keep this option's name and fee. Customers will no longer be able to choose it."
        confirmLabel="Delete this delivery option"
      />
    </>
  );
}
