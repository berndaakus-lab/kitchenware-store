import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { Suspense } from "react";
import { OrderDetails } from "@/components/shop/order-details";
import { PageTransition } from "@/components/shop/page-transition";
import { getOrderByToken } from "@/lib/orders/queries";
import { LoadingMark } from "@/components/ui";

// Private page: reached only through a secret link, never indexed.
export const metadata: Metadata = { title: "Your order", robots: { index: false, follow: false } };

export default function OrderPage({ params, searchParams }: PageProps<"/orders/[number]">) {
  return (
    <PageTransition>
      <Suspense
        fallback={
          <div className="mx-auto w-full max-w-3xl px-5 pb-8 pt-10 sm:px-8" aria-busy="true">
            <LoadingMark compact label="Loading your order…" />
            <div className="skeleton h-10 w-1/2 rounded-sm" />
            <div className="skeleton mt-6 h-40 rounded-md" />
          </div>
        }
      >
        <OrderView params={params} searchParams={searchParams} />
      </Suspense>
    </PageTransition>
  );
}

async function OrderView({ params, searchParams }: PageProps<"/orders/[number]">) {
  const { number } = await params;
  const sp = await searchParams;
  const token = typeof sp.t === "string" ? sp.t : "";
  const order = await getOrderByToken(number, token);
  if (!order) notFound();

  return <OrderDetails order={order} token={token} placed={sp.placed === "1"} returning={sp.payment === "return"} />;
}
