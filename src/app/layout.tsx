import type { Metadata, Viewport } from "next";
import { Gloock, Plus_Jakarta_Sans } from "next/font/google";
import { Analytics } from "@/components/analytics";
import { siteConfig } from "@/config/site";
import { DEFAULT_SHARE_IMAGE } from "@/lib/seo";
import "./globals.css";

// Both faces include the cedi sign (₵), which the previous pair did not.
const gloock = Gloock({
  weight: "400",
  subsets: ["latin"],
  variable: "--font-gloock",
  display: "swap",
});

const plusJakartaSans = Plus_Jakarta_Sans({
  subsets: ["latin"],
  variable: "--font-plus-jakarta-sans",
  display: "swap",
});

const siteTitle = `${siteConfig.name} | Cookware, Bakeware & Kitchen Tools in ${siteConfig.region}`;
const siteDescription = `Shop cookware, bakeware, knives, tableware and kitchen tools from ${siteConfig.name}, delivered to your door in ${siteConfig.region}.`;

export const metadata: Metadata = {
  metadataBase: new URL(siteConfig.url),
  title: { default: siteTitle, template: `%s | ${siteConfig.name}` },
  description: siteDescription,
  applicationName: siteConfig.name,
  keywords: siteConfig.keywords.map((k) => `${k} ${siteConfig.region}`).concat(siteConfig.keywords),
  authors: [{ name: siteConfig.name }],
  creator: siteConfig.name,
  publisher: siteConfig.name,
  category: "shopping",
  formatDetection: { telephone: false, email: false, address: false },
  // Pages set their own canonical address; a canonical here would point every page at the home page.
  openGraph: {
    type: "website",
    siteName: siteConfig.name,
    locale: siteConfig.locale.replace("-", "_"),
    title: siteTitle,
    description: siteDescription,
    images: [DEFAULT_SHARE_IMAGE],
  },
  twitter: { card: "summary_large_image", title: siteTitle, description: siteDescription, images: [DEFAULT_SHARE_IMAGE.url] },
  robots: {
    index: true,
    follow: true,
    googleBot: { index: true, follow: true, "max-image-preview": "large", "max-snippet": -1, "max-video-preview": -1 },
  },
  // Set NEXT_PUBLIC_GOOGLE_SITE_VERIFICATION to the token Google Search Console gives you.
  verification: process.env.NEXT_PUBLIC_GOOGLE_SITE_VERIFICATION
    ? { google: process.env.NEXT_PUBLIC_GOOGLE_SITE_VERIFICATION }
    : undefined,
};

export const viewport: Viewport = {
  themeColor: "#ffffff",
};

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    <html lang={siteConfig.locale} className={`${gloock.variable} ${plusJakartaSans.variable} h-full antialiased`}>
      <body className="flex min-h-full flex-col">
        <div aria-hidden="true" className="scroll-progress" />
        {children}
        <Analytics />
      </body>
    </html>
  );
}
