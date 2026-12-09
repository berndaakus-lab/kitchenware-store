import type { ReactNode } from "react";
import { notFound } from "next/navigation";
import { siteConfig } from "@/config/site";
import { hasLegalPage, legalPublished } from "@/lib/legal";

export function LegalPage({ href, title, children }: { href: string; title: string; children: ReactNode }) {
  if (!hasLegalPage(href)) notFound();
  return (
    <div className="mx-auto w-full max-w-6xl px-5 pb-8 pt-10 sm:px-8">
      <article className="max-w-[68ch] [&_h2]:mt-8 [&_h2]:text-heading [&_li]:mt-2 [&_p]:mt-3 [&_ul]:mt-3 [&_ul]:list-disc [&_ul]:pl-5">
        <h1 className="text-title">{title}</h1>
        {!legalPublished && (
          <p className="rounded-2xl border border-line bg-surface p-4 text-sm">
            Draft. Customers can’t see this page until it is switched on (see docs/launch.md).
          </p>
        )}
        {children}
      </article>
    </div>
  );
}

const linkClass = "underline underline-offset-4";

export function ContactDetails() {
  const { email, phone, whatsapp, address } = siteConfig.contact;
  if (!email && !phone && !whatsapp) return <p>Contact details have not been added yet.</p>;
  return (
    <ul>
      {email && <li>Email: <a className={linkClass} href={`mailto:${email}`}>{email}</a></li>}
      {phone && <li>Phone: <a className={linkClass} href={`tel:${phone.replace(/[^\d+]/g, "")}`}>{phone}</a></li>}
      {whatsapp && <li><a className={linkClass} href={`https://wa.me/${whatsapp}`} rel="noopener">WhatsApp</a></li>}
      {address && <li>Address: {address}</li>}
    </ul>
  );
}
