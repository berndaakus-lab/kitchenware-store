import { PageHeader } from "@/components/ui";
import { DeliveryForm } from "../delivery-form";
import { saveDeliveryZone } from "../actions";

export const metadata = { title: "Add delivery option" };

export default function NewDeliveryPage() {
  return (
    <>
      <PageHeader title="Add delivery option" />
      <DeliveryForm action={saveDeliveryZone.bind(null, null)} />
    </>
  );
}
