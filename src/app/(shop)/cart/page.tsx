import type { Metadata } from "next";
import { CartPreview } from "@/components/shop/cart-preview";

export const metadata: Metadata = { title: "Your cart", robots: { index: false } };

export default function CartPage() {
  return (
    <div className="mx-auto w-full max-w-6xl px-5 pb-8 pt-10 sm:px-8">
      <h1 className="mb-8 text-title">Your cart</h1>
      <CartPreview />
    </div>
  );
}
