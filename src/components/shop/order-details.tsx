import Link from "next/link";
import { CopyLink } from "@/components/shop/copy-link";
import { MomoPay } from "@/components/shop/momo-pay";
import { OrderMessages } from "@/components/shop/order-messages";
import { PayButton } from "@/components/shop/pay-button";
import { PaymentReturn } from "@/components/shop/payment-return";
import { PlacedCartClear } from "@/components/shop/placed-cart-clear";
import { SuccessMark } from "@/components/shop/success-mark";
import { siteConfig } from "@/config/site";
import { windowLabel, type OrderDelivery } from "@/lib/delivery/summary";
import { formatMoney } from "@/lib/money";
import { notificationSettings } from "@/lib/notifications/config";
import type { OrderView } from "@/lib/orders/queries";
import { ORDER_STATUS_LABEL } from "@/lib/orders/status";
import { MOMO_CURRENCY } from "@/lib/payments/momo";
import { paystackSecret } from "@/lib/paystack/client";

/**
 * One order, as the customer sees it. A guest arrives with the secret token from their link; on the
 * account pages the token is empty and the session is what proves the order is theirs.
 */
export function OrderDetails({
  order,
  token,
  placed = false,
  returning,
}: {
  order: OrderView;
  token: string;
  placed?: boolean;
  returning: boolean;
}) {
  const guest = token !== "";
  const awaitingPayment = order.status === "pending_payment";
  const paid = order.paymentStatus === "paid";
  const underReview = awaitingPayment && order.needsAttention;
  const firstName = order.customerName.split(" ")[0];
  // Say nothing about messages if none can be sent.
  const showMessages = order.messages !== "declined" && notificationSettings().customerChannels.length > 0;
  // Mobile Money on this page is for cedi payments; anything else uses Paystack's page only.
  const momo = siteConfig.currency === MOMO_CURRENCY;

  return (
    <div className="mx-auto w-full max-w-3xl px-5 pb-8 pt-10 sm:px-8">
      {placed ? <PlacedCartClear /> : null}

      {paid ? (
        <div className="flex items-start gap-4">
          <SuccessMark className="mt-1 size-10" />
          <div className="fade-up">
            <h1 className="text-title">Thank you, {firstName}</h1>
            <p className="mt-2 max-w-[56ch] text-ink-muted">
              {order.status === "paid"
                ? `Payment received for order ${order.orderNumber}. We'll start preparing it now.`
                : `Order ${order.orderNumber}: ${ORDER_STATUS_LABEL[order.status].toLowerCase()}.`}
            </p>
          </div>
        </div>
      ) : (
        <>
          <h1 className="text-title">Order {order.orderNumber}</h1>
          <p className="mt-2 text-ink-muted">
            {awaitingPayment ? "We've saved your order. It isn't paid yet." : `Status: ${ORDER_STATUS_LABEL[order.status]}.`}
          </p>
        </>
      )}

      <p className="mt-4 inline-flex items-center rounded-sm border border-line-strong px-3 py-1 text-sm font-medium">
        {ORDER_STATUS_LABEL[order.status]}
      </p>

      {awaitingPayment ? (
        <section className="mt-8 rounded-3xl bg-surface p-5 shadow-sm ring-1 ring-line sm:p-6" aria-labelledby="payment-heading">
          <h2 id="payment-heading" className="text-heading">Payment</h2>
          {underReview ? (
            <p className="mt-2 max-w-[56ch]" role="status">
              We’ve received a payment for this order, but we need to check it before we confirm it. We’ll contact you on{" "}
              {order.customerPhone}. Please don’t pay again.
            </p>
          ) : !paystackSecret() ? (
            <>
              <p className="mt-2 max-w-[56ch] text-ink-muted">
                {guest
                  ? "Online payment isn’t available right now. Your order is saved, and this page is its private link. Keep it to come back and pay."
                  : "Online payment isn’t available right now. Your order is saved in your account, so you can come back and pay."}
              </p>
              {guest ? (
                <div className="mt-4">
                  <CopyLink />
                </div>
              ) : null}
            </>
          ) : returning ? (
            <div className="mt-3">
              <PaymentReturn number={order.orderNumber} token={token}>
                <div className="mt-4">
                  <PayButton number={order.orderNumber} token={token} totalMinor={order.totalMinor} retry />
                </div>
              </PaymentReturn>
            </div>
          ) : (
            <div className="mt-3">
              <p className="mb-4 max-w-[56ch] text-ink-muted">
                Pay securely to confirm your order.{guest ? " Keep this page’s link to come back to it." : ""}
              </p>
              {momo ? (
                <>
                  <MomoPay number={order.orderNumber} token={token} totalMinor={order.totalMinor} phone={order.customerPhone} />
                  <details className="mt-6 border-t border-line pt-4">
                    <summary className="inline-flex min-h-11 cursor-pointer items-center font-medium underline underline-offset-4">
                      Pay with card or another method
                    </summary>
                    <div className="mt-3">
                      <PayButton number={order.orderNumber} token={token} totalMinor={order.totalMinor} />
                    </div>
                  </details>
                </>
              ) : (
                <PayButton number={order.orderNumber} token={token} totalMinor={order.totalMinor} />
              )}
              {guest ? (
                <div className="mt-4">
                  <CopyLink />
                </div>
              ) : null}
            </div>
          )}
        </section>
      ) : null}

      {order.dispatchDetails && (order.status === "dispatched" || order.status === "delivered") ? (
        <section className="mt-8 rounded-3xl bg-surface p-5 shadow-sm ring-1 ring-line sm:p-6" aria-labelledby="dispatch-heading">
          <h2 id="dispatch-heading" className="text-heading">
            {order.delivery.kind === "pickup" ? "Collecting your order" : order.delivery.kind === "station" ? "Your bus" : "Your delivery"}
          </h2>
          <p className="mt-2 max-w-[56ch] whitespace-pre-line">{order.dispatchDetails}</p>
        </section>
      ) : null}

      {order.status !== "cancelled" && order.status !== "refunded" ? (
        <p className="mt-4 text-sm">
          <Link href={`/track?order=${encodeURIComponent(order.orderNumber)}`} className="inline-flex min-h-11 items-center underline underline-offset-4">
            Follow this order on the tracking map
          </Link>
        </p>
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
          {order.deliveryFeeMinor > 0 ? (
            <div className="flex justify-between">
              <dt className="text-ink-muted">Delivery ({order.zoneName})</dt>
              <dd className="tabular-nums">{formatMoney(order.deliveryFeeMinor)}</dd>
            </div>
          ) : null}
          <div className="flex items-baseline justify-between border-t border-line pt-3 text-base">
            <dt className="font-medium">Total</dt>
            <dd className="font-semibold text-heading tabular-nums">{formatMoney(order.totalMinor)}</dd>
          </div>
        </dl>
        {order.deliveryFeeMinor === 0 ? (
          <p className="mt-3 text-sm text-ink-muted">
            {order.delivery.kind === "pickup"
              ? "No delivery to pay: you collect it from our shop."
              : order.delivery.kind === "station"
                ? "Delivery isn’t included. You pay the bus fare when you collect your order."
                : "Delivery isn’t included. You pay for it separately when your order is ready to be sent out."}
          </p>
        ) : null}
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
          <DeliveryRows d={order.delivery} />
          {order.instructions ? (
            <>
              <dt className="text-ink-muted">Notes</dt>
              <dd className="whitespace-pre-line">{order.instructions}</dd>
            </>
          ) : null}
        </dl>
        {showMessages ? (
          <div className="mt-6 border-t border-line pt-4">
            <OrderMessages
              number={order.orderNumber}
              token={token}
              phone={order.customerPhone}
              stopped={order.messages === "stopped"}
            />
          </div>
        ) : null}
      </section>
    </div>
  );
}

/** Where the order goes, in the customer's own answers, so they can spot a mistake before it's sent. */
function DeliveryRows({ d }: { d: OrderDelivery }) {
  const best = windowLabel(d.window);
  const row = (label: string, value: string | null | undefined) =>
    value ? (
      <>
        <dt className="text-ink-muted">{label}</dt>
        <dd className="whitespace-pre-line">{value}</dd>
      </>
    ) : null;
  return (
    <>
      {d.kind === "station" ? (
        <>
          {row("Sending to", d.town)}
          {row("Station or bus", d.station)}
        </>
      ) : d.kind === "pickup" ? (
        <>
          {row("Collect from", siteConfig.contact.address ?? "Our shop")}
          {row("Opening hours", siteConfig.contact.hours)}
        </>
      ) : (
        <>
          {row("Address", d.address)}
          {row("Digital address", d.digitalAddress)}
          {d.lat !== null ? row("Map pin", "Saved for the rider") : null}
          {row("Best time", best)}
        </>
      )}
      {d.recipientName ? row("Received by", `${d.recipientName}, ${d.recipientPhone ?? ""}`) : null}
      {row("Other number", d.altPhone)}
    </>
  );
}
