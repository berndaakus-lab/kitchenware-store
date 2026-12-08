import Script from "next/script";
import { ANALYTICS_SETUP, analyticsScript } from "@/lib/analytics";

/** Page-view counts from Vercel Web Analytics. Off unless NEXT_PUBLIC_ANALYTICS_SCRIPT is set. */
export function Analytics() {
  const src = analyticsScript(process.env.NEXT_PUBLIC_ANALYTICS_SCRIPT);
  if (!src) return null;
  return (
    <>
      <Script id="analytics-setup" strategy="afterInteractive">{ANALYTICS_SETUP}</Script>
      <Script src={src} strategy="afterInteractive" />
    </>
  );
}
