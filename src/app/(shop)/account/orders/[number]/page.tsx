import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { Suspense } from "react";
import { OrderDetails } from "@/components/shop/order-details";
import { PageTransition } from "@/components/shop/page-transition";
import { requireCustomer } from "@/lib/account/auth";
import { looksLikeOrderNumber } from "@/lib/orders/access";
import { getOwnOrder } from "@/lib/orders/queries";
import { LoadingMark } from "@/components/ui";

export const metadata: Metadata = { title: "Your order", robots: { index: false, follow: false } };

export default function AccountOrderPage({ params, searchParams }: PageProps<"/account/orders/[number]">) {
  return (
    <PageTransition>
      <div className="mx-auto w-full max-w-3xl px-5 pt-6 sm:px-8">
        <Link href="/account" className="inline-flex min-h-11 items-center text-sm underline underline-offset-4">
          All your orders
        </Link>
      </div>
      <Suspense
        fallback={
          <div className="mx-auto w-full max-w-3xl px-5 pb-8 pt-4 sm:px-8" aria-busy="true">
            <LoadingMark compact label="Loading your order…" />
            <div className="skeleton h-10 w-1/2 rounded-sm" />
            <div className="skeleton mt-6 h-40 rounded-md" />
          </div>
        }
      >
        <Body params={params} searchParams={searchParams} />
      </Suspense>
    </PageTransition>
  );
}

async function Body({ params, searchParams }: PageProps<"/account/orders/[number]">) {
  const { number } = await params;
  const sp = await searchParams;
  if (!looksLikeOrderNumber(number)) notFound();
  const customer = await requireCustomer(`/account/orders/${number}`);
  const order = await getOwnOrder(number, customer.id);
  if (!order) notFound();

  return <OrderDetails order={order} token="" returning={sp.payment === "return"} />;
}
