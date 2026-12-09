import type { Metadata } from "next";
import { ContactDetails, LegalPage } from "@/components/shop/legal-page";
import { returnDays } from "@/lib/legal";
import { pageMetadata } from "@/lib/seo";

export const metadata: Metadata = pageMetadata({
  title: "Returns and refunds",
  description: "How to return something you ordered, and how refunds work.",
  path: "/returns",
});

export default function ReturnsPage() {
  return (
    <LegalPage href="/returns" title="Returns and refunds">
      <p>
        If you want to return something, contact us within {returnDays ?? "[number of]"} days of receiving it,
        with your order number.
      </p>
      <p>If an item arrives damaged, or is not what you ordered, tell us as soon as you can and send a photo.</p>
      <p>We will tell you how to get it back to us. Refunds are made through Paystack to the way you paid.</p>

      <h2>Contact us</h2>
      <ContactDetails />
    </LegalPage>
  );
}
