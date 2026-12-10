import type { Metadata } from "next";
import { Suspense } from "react";
import { PageTransition } from "@/components/shop/page-transition";
import { TrackOrder } from "@/components/shop/track/track-order";

export const metadata: Metadata = {
  title: "Track your order",
  description: "See where your order is: being prepared, on its way or delivered.",
  robots: { index: false },
};

export default function TrackPage() {
  return (
    <PageTransition>
      <div className="mx-auto w-full max-w-4xl px-5 pb-8 pt-10 sm:px-8">
        <h1 className="text-title">Track your order</h1>
        <p className="mb-6 mt-2 max-w-[56ch] text-ink-muted">
          Enter your order number and the phone number you used at checkout. No account needed.
        </p>
        {/* The form reads ?order= from the address, so it waits for the browser; everything above is ready at once. */}
        <Suspense fallback={<div aria-busy="true" className="skeleton h-40 rounded-3xl" />}>
          <TrackOrder />
        </Suspense>
      </div>
    </PageTransition>
  );
}
