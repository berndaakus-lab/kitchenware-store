import type { Metadata } from "next";
import { CheckoutForm } from "@/components/shop/checkout-form";
import { PageTransition } from "@/components/shop/page-transition";
import { getDeliveryZones } from "@/lib/catalogue/queries";

export const metadata: Metadata = { title: "Checkout", robots: { index: false } };

export default async function CheckoutPage() {
  const zones = await getDeliveryZones();
  return (
    <PageTransition>
      <div data-no-fx="" className="mx-auto w-full max-w-6xl px-5 pb-8 pt-10 sm:px-8">
        <h1 className="mb-8 text-title">Checkout</h1>
        <CheckoutForm zones={zones} />
      </div>
    </PageTransition>
  );
}
