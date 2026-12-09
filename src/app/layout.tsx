import type { Metadata, Viewport } from "next";
import { Gloock, Plus_Jakarta_Sans } from "next/font/google";
import { Analytics } from "@/components/analytics";
import { siteConfig } from "@/config/site";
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

export const metadata: Metadata = {
  metadataBase: new URL(siteConfig.url),
  title: { default: siteConfig.name, template: `%s | ${siteConfig.name}` },
  description: siteConfig.description,
};

export const viewport: Viewport = {
  themeColor: "#ffffff",
};

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    <html lang="en" className={`${gloock.variable} ${plusJakartaSans.variable} h-full antialiased`}>
      <body className="flex min-h-full flex-col">
        <div aria-hidden="true" className="scroll-progress" />
        {children}
        <Analytics />
      </body>
    </html>
  );
}
