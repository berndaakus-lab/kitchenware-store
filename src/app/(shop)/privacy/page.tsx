import type { Metadata } from "next";
import { ContactDetails, LegalPage } from "@/components/shop/legal-page";
import { siteConfig } from "@/config/site";
import { pageMetadata } from "@/lib/seo";

export const metadata: Metadata = pageMetadata({
  title: "Privacy policy",
  description: `What ${siteConfig.name} keeps about you when you order, why, and who else handles it.`,
  path: "/privacy",
});

export default function PrivacyPage() {
  return (
    <LegalPage href="/privacy" title="Privacy">
      <p>This page says what {siteConfig.name} keeps about you, why, and who else handles it.</p>

      <h2>What we keep</h2>
      <ul>
        <li>When you order: your name, phone number, delivery address and any delivery note, your email address if you give one, and what you ordered.</li>
        <li>When you pay: Paystack’s record of the payment, such as the amount, its reference, how you paid, and the last digits of a card or your mobile money number. We never see your card number or PIN.</li>
        <li>If you make an account: your name and email address. Your password is stored only in a scrambled form.</li>
        <li>If you join the newsletter: your email address.</li>
        <li>To stop abuse: a scrambled form of your network address, deleted after a few days.</li>
      </ul>

      <h2>Why</h2>
      <p>
        To take, deliver and support your order, to keep the shop’s records, and to keep the site safe. We send
        updates about your order by SMS or WhatsApp if you leave that option ticked, and you can stop them from
        your order page. We don’t sell your information.
      </p>

      <h2>Who else handles it</h2>
      <ul>
        <li>Supabase: stores the shop’s database and handles sign-in.</li>
        <li>Vercel: hosts the website and may count page views.</li>
        <li>Paystack: takes payments.</li>
        <li>Arkesel: delivers SMS messages.</li>
        <li>Meta: delivers WhatsApp messages.</li>
        <li>The rider or courier who brings your order gets what they need to reach you.</li>
      </ul>
      <p>Some of these companies store information outside Ghana.</p>

      <h2>On your device</h2>
      <p>
        Your cart is saved in your browser. If you sign in, a cookie keeps you signed in. We don’t use
        advertising cookies.
      </p>

      <h2>Your rights</h2>
      <p>
        Under Ghana’s Data Protection Act, 2012 (Act 843) you can ask what we hold about you, ask us to correct
        or delete it, and object to how it is used. If you are not satisfied with our answer, you can complain to
        the Data Protection Commission.
      </p>

      <h2>Contact us</h2>
      <ContactDetails />
    </LegalPage>
  );
}
