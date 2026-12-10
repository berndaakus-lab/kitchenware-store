import Image from "next/image";
import Link from "next/link";
import { siteConfig } from "@/config/site";
import { getCategories } from "@/lib/catalogue/queries";
import { legalLinks } from "@/lib/legal";

const linkClass = "inline-flex min-h-11 items-center underline-offset-4 hover:underline";

export async function SiteFooter() {
  const categories = await getCategories();
  const { contact, social } = siteConfig;
  const socials = [
    { label: "Instagram", href: social.instagram },
    { label: "Facebook", href: social.facebook },
    { label: "TikTok", href: social.tiktok },
  ].filter((s): s is { label: string; href: string } => Boolean(s.href));
  const hasContact = Object.values(contact).some(Boolean);

  return (
    <footer className="mt-24 border-t-4 border-brass/70 bg-surface">
      <div className="mx-auto grid w-full max-w-6xl gap-10 px-5 py-12 sm:grid-cols-2 sm:px-8 lg:grid-cols-[1.4fr_1fr_1fr]">
        <div>
          <Image
            src={siteConfig.logo.src}
            alt={siteConfig.logo.alt}
            width={siteConfig.logo.width}
            height={siteConfig.logo.height}
            sizes="144px"
            className="h-16 w-auto"
          />
          <p className="mt-3 max-w-[34ch] text-sm text-ink-muted">{siteConfig.description}</p>
        </div>

        {categories.length > 0 ? (
          <nav aria-label="Footer categories">
            <h2 className="font-sans text-base font-semibold">Shop</h2>
            <ul className="mt-2 text-sm">
              {categories.map((c) => (
                <li key={c.id}>
                  <Link href={`/categories/${c.slug}`} className={linkClass}>
                    {c.name}
                  </Link>
                </li>
              ))}
            </ul>
          </nav>
        ) : null}

        {hasContact || socials.length > 0 ? (
          <div>
            <h2 className="font-sans text-base font-semibold">Talk to us</h2>
            <ul className="mt-2 text-sm">
              {contact.whatsapp ? (
                <li>
                  <a href={`https://wa.me/${contact.whatsapp}`} className={linkClass} rel="noopener">
                    WhatsApp us
                  </a>
                </li>
              ) : null}
              {contact.phone ? (
                <li>
                  <a href={`tel:${contact.phone.replace(/[^\d+]/g, "")}`} className={linkClass}>
                    {contact.phone}
                  </a>
                </li>
              ) : null}
              {contact.email ? (
                <li>
                  <a href={`mailto:${contact.email}`} className={linkClass}>
                    {contact.email}
                  </a>
                </li>
              ) : null}
              {socials.map((s) => (
                <li key={s.label}>
                  <a href={s.href} className={linkClass} rel="noopener noreferrer" target="_blank">
                    {s.label}
                  </a>
                </li>
              ))}
            </ul>
            {contact.address ? <p className="mt-3 text-sm text-ink-muted">{contact.address}</p> : null}
            {contact.hours ? <p className="text-sm text-ink-muted">{contact.hours}</p> : null}
          </div>
        ) : null}
      </div>
      <div className="border-t border-line">
        <div className="mx-auto flex w-full max-w-6xl flex-wrap items-center justify-between gap-x-6 px-5 py-2 text-sm text-ink-muted sm:px-8">
          <p className="py-2">© {siteConfig.name}</p>
          <nav aria-label="Legal and help">
            <ul className="flex flex-wrap gap-x-5">
              <li>
                <Link href="/track" className={linkClass}>
                  Track your order
                </Link>
              </li>
              {legalLinks.map((l) => (
                <li key={l.href}>
                  <Link href={l.href} className={linkClass}>
                    {l.label}
                  </Link>
                </li>
              ))}
            </ul>
          </nav>
        </div>
      </div>
    </footer>
  );
}
