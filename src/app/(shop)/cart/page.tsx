import type { Metadata } from "next";
import { CartContent } from "@/components/shop/cart-content";
import { PageTransition } from "@/components/shop/page-transition";

export const metadata: Metadata = { title: "Your cart", robots: { index: false } };

export default function CartPage() {
  return (
    <PageTransition>
      <div data-no-fx="" className="mx-auto w-full max-w-6xl px-5 pb-8 pt-10 sm:px-8">
        <h1 className="mb-8 text-title">Your cart</h1>
        <div className="max-w-2xl">
          <CartContent />
        </div>
      </div>
    </PageTransition>
  );
}
