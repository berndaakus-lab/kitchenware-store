import type { Metadata } from "next";
import Link from "next/link";
import { ContactDetails, LegalPage } from "@/components/shop/legal-page";
import { siteConfig } from "@/config/site";
import { hasLegalPage } from "@/lib/legal";
import { pageMetadata } from "@/lib/seo";

export const metadata: Metadata = pageMetadata({
  title: "Terms of sale",
  description: `The terms that apply when you order from ${siteConfig.name}: prices, payment, delivery and cancellations.`,
  path: "/terms",
});

export default function TermsPage() {
  return (
    <LegalPage href="/terms" title="Terms of sale">
      <p>These terms apply when you order from {siteConfig.name}.</p>

      <h2>Prices and orders</h2>
      <ul>
        <li>Prices are in {siteConfig.currency}. The price shown when you place your order is the price you pay for the items.</li>
        <li>Your order is confirmed once we have received your payment.</li>
        <li>An order that is not paid for is cancelled after three days.</li>
        <li>If something you paid for turns out to be out of stock, or a price was clearly a mistake, we will contact you. You can then wait, choose something else or have your money back.</li>
      </ul>

      <h2>Payment</h2>
      <p>Payments are taken by Paystack on its own secure page.</p>

      <h2>Delivery</h2>
      <p>
        Delivery is not included in the amount you pay on this site. You pay for it separately when your order is
        ready to be sent out.
      </p>

      {hasLegalPage("/returns") && (
        <>
          <h2>Returns</h2>
          <p>See our <Link href="/returns" className="underline underline-offset-4">returns page</Link>.</p>
        </>
      )}

      <h2>Contact us</h2>
      <ContactDetails />
    </LegalPage>
  );
}
