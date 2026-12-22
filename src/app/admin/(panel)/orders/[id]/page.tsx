import Link from "next/link";
import { notFound } from "next/navigation";
import { OrderActions, OrderNotesForm } from "@/components/admin/order-actions";
import { MessagesToggle } from "@/components/admin/messages-toggle";
import { Badge, PageHeader, buttonClass } from "@/components/ui";
import { formatDateTime, statusTone } from "@/lib/admin/format";
import { formatMoney } from "@/lib/money";
import { ORDER_STATUS_LABEL, type OrderStatus } from "@/lib/orders/status";
import { createClient } from "@/lib/supabase/server";

// Signed-in, per-request page: it may wait for its data (loading.tsx covers the wait).
export const instant = false;

export const metadata = { title: "Order" };

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

type Order = {
  id: string;
  order_number: string;
  status: OrderStatus;
  payment_status: string;
  needs_attention: boolean;
  admin_note: string | null;
  dispatch_details: string | null;
  customer_name: string;
  customer_phone: string;
  customer_email: string | null;
  delivery_zone_name: string;
  delivery_address: string;
  delivery_instructions: string | null;
  subtotal_minor: number;
  delivery_fee_minor: number;
  total_minor: number;
  created_at: string;
  items: { id: string; product_name: string; sku: string | null; unit_price_minor: number; quantity: number; line_total_minor: number }[];
  events: { id: string; actor_id: string | null; from_status: OrderStatus | null; to_status: OrderStatus; note: string | null; created_at: string }[];
  payments: { id: string; reference: string; status: string; amount_minor: number; gateway_response: string | null; created_at: string }[];
  notify: boolean;
  notifications: {
    id: string;
    channel: "sms" | "whatsapp";
    template: string;
    status: "pending" | "sent" | "failed" | "skipped";
    attempts: number;
    last_error: string | null;
    scheduled_at: string;
    sent_at: string | null;
    created_at: string;
  }[];
};

const MESSAGE_LABEL: Record<string, string> = {
  order_received: "Unpaid order reminder",
  payment_confirmed: "Payment received",
  processing: "Being prepared",
  dispatched: "On its way",
  delivered: "Delivered",
  owner_new_order: "Alert to you: new order",
  owner_attention: "Alert to you: needs attention",
};
const SEND_LABEL = { pending: "Waiting to send", sent: "Sent", failed: "Failed", skipped: "Not sent" } as const;

const PAYMENT_LABEL: Record<string, string> = { pending: "Started", success: "Received", failed: "Failed", abandoned: "Not finished" };

export default async function OrderDetailPage({ params }: PageProps<"/admin/orders/[id]">) {
  const { id } = await params;
  if (!UUID.test(id)) notFound();

  const supabase = await createClient();
  const { data, error } = await supabase
    .from("orders")
    .select(
      `id, order_number, status, payment_status, needs_attention, admin_note, dispatch_details,
       customer_name, customer_phone, customer_email, delivery_zone_name, delivery_address, delivery_instructions,
       subtotal_minor, delivery_fee_minor, total_minor, created_at,
       items:order_items(id, product_name, sku, unit_price_minor, quantity, line_total_minor),
       events:order_events(id, actor_id, from_status, to_status, note, created_at),
       payments(id, reference, status, amount_minor, gateway_response, created_at), notify,
       notifications(id, channel, template, status, attempts, last_error, scheduled_at, sent_at, created_at)`,
    )
    .eq("id", id)
    .maybeSingle();
  if (error) throw new Error(`order lookup failed: ${error.message}`);
  if (!data) notFound();

  const o = data as unknown as Order;
  const events = [...o.events].sort((a, b) => a.created_at.localeCompare(b.created_at));
  const payments = [...o.payments].sort((a, b) => b.created_at.localeCompare(a.created_at));
  const digits = o.customer_phone.replace(/\D/g, "");
  const messages = [...o.notifications].sort(
    (a, b) => a.created_at.localeCompare(b.created_at) || a.channel.localeCompare(b.channel),
  );
  const optOut = await supabase.from("notification_opt_outs").select("phone").eq("phone", o.customer_phone).maybeSingle();
  if (optOut.error) throw new Error(`opt-out lookup failed: ${optOut.error.message}`);

  return (
    <>
      <PageHeader title={o.order_number}>
        <Link href="/admin/orders" className={buttonClass("ghost")}>
          All orders
        </Link>
      </PageHeader>

      <p className="-mt-3 mb-6 flex flex-wrap items-center gap-3 text-sm text-ink-muted">
        <Badge tone={statusTone(o.status)}>{ORDER_STATUS_LABEL[o.status]}</Badge>
        Placed {formatDateTime(o.created_at)}
      </p>

      {o.needs_attention ? (
        <div role="alert" className="mb-6 max-w-2xl rounded-md border border-pepper bg-surface p-4">
          <p className="font-medium text-pepper">This order needs your attention</p>
          <p className="mt-1 whitespace-pre-line text-sm">{o.admin_note ?? "Check the payments below."}</p>
        </div>
      ) : null}

      <div className="grid gap-10 lg:grid-cols-[1fr_20rem]">
        {/* On a phone the next step comes first, above the details. */}
        <section aria-labelledby="actions-heading" className="lg:col-start-2 lg:row-start-1">
          <h2 id="actions-heading" className="mb-3 text-heading">Next step</h2>
          <OrderActions
            id={o.id}
            status={o.status}
            paymentStatus={o.payment_status}
            dispatchDetails={o.dispatch_details}
            canMarkPaid={o.status === "pending_payment" && payments.some((p) => p.status === "failed" && p.gateway_response?.startsWith("Amount mismatch"))}
          />
        </section>

        <div className="flex min-w-0 flex-col gap-10 lg:col-start-1 lg:row-start-1">
          <section aria-labelledby="customer-heading">
            <h2 id="customer-heading" className="text-heading">Customer</h2>
            <p className="mt-3 font-medium">{o.customer_name}</p>
            <p className="text-sm tabular-nums">{o.customer_phone}</p>
            {o.customer_email ? <p className="break-all text-sm">{o.customer_email}</p> : null}
            <div className="mt-3 flex flex-wrap gap-2">
              <a href={`tel:${o.customer_phone}`} className={buttonClass("secondary")}>Call</a>
              <a href={`https://wa.me/${digits}`} target="_blank" rel="noreferrer" className={buttonClass("secondary")}>WhatsApp</a>
              <Link href={`/admin/customers/${o.id}`} className={buttonClass("ghost")}>Order history</Link>
            </div>
            <dl className="mt-5 grid gap-1 text-sm sm:grid-cols-[8rem_1fr] sm:gap-y-3">
              <dt className="text-ink-muted">Deliver to</dt>
              <dd className="whitespace-pre-line">{o.delivery_address}</dd>
              <dt className="text-ink-muted">Method</dt>
              <dd>{o.delivery_zone_name}</dd>
              {o.delivery_instructions ? (
                <>
                  <dt className="text-ink-muted">Their notes</dt>
                  <dd className="whitespace-pre-line">{o.delivery_instructions}</dd>
                </>
              ) : null}
            </dl>
          </section>

          <section aria-labelledby="items-heading">
            <h2 id="items-heading" className="text-heading">Items</h2>
            <ul className="mt-3 divide-y divide-line border-y border-line">
              {o.items.map((i) => (
                <li key={i.id} className="flex items-baseline justify-between gap-4 py-3">
                  <div>
                    <p className="font-medium">
                      {i.quantity} × {i.product_name}
                    </p>
                    <p className="text-sm text-ink-muted tabular-nums">
                      {i.sku ? `${i.sku} · ` : ""}
                      {formatMoney(i.unit_price_minor)} each
                    </p>
                  </div>
                  <p className="tabular-nums">{formatMoney(i.line_total_minor)}</p>
                </li>
              ))}
            </ul>
            {o.delivery_fee_minor > 0 ? (
              <p className="mt-3 flex justify-between text-sm">
                <span className="text-ink-muted">Delivery</span>
                <span className="tabular-nums">{formatMoney(o.delivery_fee_minor)}</span>
              </p>
            ) : null}
            <p className="mt-3 flex items-baseline justify-between">
              <span className="font-medium">Total</span>
              <span className="font-semibold text-heading tabular-nums">{formatMoney(o.total_minor)}</span>
            </p>
          </section>

          <section aria-labelledby="payments-heading">
            <h2 id="payments-heading" className="text-heading">Payments</h2>
            {payments.length === 0 ? (
              <p className="mt-3 text-sm text-ink-muted">The customer hasn’t started paying yet.</p>
            ) : (
              <ul className="mt-3 divide-y divide-line border-y border-line text-sm">
                {payments.map((p) => (
                  <li key={p.id} className="py-3">
                    <p className="flex justify-between gap-4">
                      <span className="font-medium">{PAYMENT_LABEL[p.status] ?? p.status}</span>
                      <span className="tabular-nums">{formatMoney(p.amount_minor)}</span>
                    </p>
                    <p className="break-all text-ink-muted">
                      {p.reference} · {formatDateTime(p.created_at)}
                    </p>
                    {p.gateway_response ? <p className="text-ink-muted">{p.gateway_response}</p> : null}
                  </li>
                ))}
              </ul>
            )}
          </section>

          <section aria-labelledby="history-heading">
            <h2 id="history-heading" className="text-heading">History</h2>
            <ol className="mt-3 divide-y divide-line border-y border-line text-sm">
              {events.map((e) => (
                <li key={e.id} className="py-3">
                  <p className="font-medium">{e.from_status ? ORDER_STATUS_LABEL[e.to_status] : "Order placed"}</p>
                  <p className="text-ink-muted">
                    {formatDateTime(e.created_at)} · {e.actor_id ? "by you or your staff" : "automatic"}
                  </p>
                  {e.note ? <p className="whitespace-pre-line">{e.note}</p> : null}
                </li>
              ))}
            </ol>
          </section>

          <section aria-labelledby="messages-heading">
            <h2 id="messages-heading" className="text-heading">Messages</h2>
            {!o.notify ? (
              <p className="mt-3 text-sm text-ink-muted">The customer asked for no messages about this order.</p>
            ) : null}
            {messages.length === 0 ? (
              <p className="mt-3 text-sm text-ink-muted">Nothing queued for this order.</p>
            ) : (
              <ul className="mt-3 divide-y divide-line border-y border-line text-sm">
                {messages.map((m) => (
                  <li key={m.id} className="py-3">
                    <p className="flex justify-between gap-4">
                      <span className="font-medium">
                        {MESSAGE_LABEL[m.template] ?? m.template} · {m.channel === "sms" ? "SMS" : "WhatsApp"}
                      </span>
                      <span className={`shrink-0 ${m.status === "failed" ? "text-pepper" : "text-ink-muted"}`}>{SEND_LABEL[m.status]}</span>
                    </p>
                    <p className="break-words text-ink-muted">
                      {formatDateTime(m.sent_at ?? (m.status === "pending" ? m.scheduled_at : m.created_at))}
                      {m.attempts > 1 ? ` · ${m.attempts} attempts` : ""}
                      {m.last_error ? ` · ${m.last_error}` : ""}
                    </p>
                  </li>
                ))}
              </ul>
            )}
            <div className="mt-3">
              <MessagesToggle phone={o.customer_phone} stopped={Boolean(optOut.data)} />
            </div>
          </section>

          <section aria-labelledby="notes-heading">
            <h2 id="notes-heading" className="mb-3 text-heading">Notes</h2>
            <OrderNotesForm id={o.id} adminNote={o.admin_note} dispatchDetails={o.dispatch_details} needsAttention={o.needs_attention} />
          </section>
        </div>
      </div>
    </>
  );
}
