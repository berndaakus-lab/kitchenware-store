import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { Suspense } from "react";
import { CopyLink } from "@/components/shop/copy-link";
import { PageTransition } from "@/components/shop/page-transition";
import { PlacedCartClear } from "@/components/shop/placed-cart-clear";
import { formatMoney } from "@/lib/money";
import { getOrderByToken } from "@/lib/orders/queries";
import { ORDER_STATUS_LABEL } from "@/lib/orders/status";

// Private page: reached only through a secret link, never indexed.
export const metadata: Metadata = { title: "Your order", robots: { index: false, follow: false } };

export default function OrderPage({ params, searchParams }: PageProps<"/orders/[number]">) {
  return (
    <PageTransition>
      <Suspense
        fallback={
          <div className="mx-auto w-full max-w-3xl px-5 pb-8 pt-10 sm:px-8" aria-busy="true">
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

  const awaitingPayment = order.status === "pending_payment";

  return (
    <div className="mx-auto w-full max-w-3xl px-5 pb-8 pt-10 sm:px-8">
      {sp.placed === "1" ? <PlacedCartClear /> : null}

      <h1 className="text-title">Order {order.orderNumber}</h1>
      <p className="mt-2 text-ink-muted">
        {awaitingPayment ? "We've saved your order. It isn't paid yet." : `Status: ${ORDER_STATUS_LABEL[order.status]}.`}
      </p>

      <p className="mt-4 inline-flex items-center rounded-sm border border-line-strong px-3 py-1 text-sm font-medium">
        {ORDER_STATUS_LABEL[order.status]}
      </p>

      {awaitingPayment ? (
        <section className="mt-8 rounded-md bg-surface p-5" aria-labelledby="payment-heading">
          <h2 id="payment-heading" className="text-heading">Payment</h2>
          <p className="mt-2 max-w-[56ch] text-ink-muted">
            Online payment is being switched on. Your order is saved, and this page is its private link. Keep it to come back
            to your order.
          </p>
          <div className="mt-4">
            <CopyLink />
          </div>
        </section>
      ) : null}

      <section className="mt-10" aria-labelledby="items-heading">
        <h2 id="items-heading" className="text-heading">Items</h2>
        <ul className="mt-3 border-t border-line">
          {order.items.map((i, idx) => (
            <li key={idx} className="flex items-baseline justify-between gap-4 border-b border-line py-3">
              <div>
                <p className="font-medium">{i.name}</p>
                <p className="text-sm text-ink-muted tabular-nums">
                  {i.quantity} × {formatMoney(i.unitMinor)}
                </p>
              </div>
              <p className="tabular-nums">{formatMoney(i.lineMinor)}</p>
            </li>
          ))}
        </ul>
        <dl className="mt-4 space-y-1.5 text-sm">
          <div className="flex justify-between">
            <dt className="text-ink-muted">Subtotal</dt>
            <dd className="tabular-nums">{formatMoney(order.subtotalMinor)}</dd>
          </div>
          <div className="flex justify-between">
            <dt className="text-ink-muted">Delivery ({order.zoneName})</dt>
            <dd className="tabular-nums">{order.deliveryFeeMinor === 0 ? "Free" : formatMoney(order.deliveryFeeMinor)}</dd>
          </div>
          <div className="flex items-baseline justify-between border-t border-line pt-3 text-base">
            <dt className="font-medium">Total</dt>
            <dd className="font-display text-heading tabular-nums">{formatMoney(order.totalMinor)}</dd>
          </div>
        </dl>
      </section>

      <section className="mt-10" aria-labelledby="delivery-heading">
        <h2 id="delivery-heading" className="text-heading">Delivery</h2>
        <dl className="mt-3 grid gap-3 text-sm sm:grid-cols-[10rem_1fr]">
          <dt className="text-ink-muted">Name</dt>
          <dd>{order.customerName}</dd>
          <dt className="text-ink-muted">Phone</dt>
          <dd>{order.customerPhone}</dd>
          {order.customerEmail ? (
            <>
              <dt className="text-ink-muted">Email</dt>
              <dd>{order.customerEmail}</dd>
            </>
          ) : null}
          <dt className="text-ink-muted">Method</dt>
          <dd>{order.zoneName}</dd>
          <dt className="text-ink-muted">Address</dt>
          <dd className="whitespace-pre-line">{order.address}</dd>
          {order.instructions ? (
            <>
              <dt className="text-ink-muted">Notes</dt>
              <dd className="whitespace-pre-line">{order.instructions}</dd>
            </>
          ) : null}
        </dl>
      </section>
    </div>
  );
}
