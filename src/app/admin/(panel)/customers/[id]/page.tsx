import Link from "next/link";
import { Avatar } from "@/components/admin/avatar";
import { notFound } from "next/navigation";
import { Chip, Panel } from "@/components/admin/admin-ui";
import { PageHeader, buttonClass } from "@/components/ui";
import { formatDateTime, statusTone } from "@/lib/admin/format";
import { formatMoney } from "@/lib/money";
import { ORDER_STATUS_LABEL, type OrderStatus } from "@/lib/orders/status";
import { createClient } from "@/lib/supabase/server";

// Signed-in, per-request page: it may wait for its data (loading.tsx covers the wait).
export const instant = false;

export const metadata = { title: "Customer" };

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

/**
 * A customer's orders. The address holds one of their order ids, not their phone number, so personal
 * details don't end up in server logs or browser history.
 */
export default async function CustomerPage({ params }: PageProps<"/admin/customers/[id]">) {
  const { id } = await params;
  if (!UUID.test(id)) notFound();

  const supabase = await createClient();
  const { data: ref } = await supabase.from("orders").select("customer_phone").eq("id", id).maybeSingle();
  if (!ref) notFound();

  const { data, error } = await supabase
    .from("orders")
    .select("id, order_number, customer_name, customer_email, total_minor, status, created_at")
    .eq("customer_phone", ref.customer_phone)
    .order("created_at", { ascending: false })
    .limit(100);
  if (error) throw new Error(`customer orders failed: ${error.message}`);
  const orders = (data ?? []) as {
    id: string;
    order_number: string;
    customer_name: string;
    customer_email: string | null;
    total_minor: number;
    status: OrderStatus;
    created_at: string;
  }[];
  const email = orders.find((o) => o.customer_email)?.customer_email;
  const digits = (ref.customer_phone as string).replace(/\D/g, "");

  return (
    <>
      <PageHeader title={orders[0]?.customer_name ?? "Customer"} media={<Avatar name={orders[0]?.customer_name ?? "Customer"} size="xl" />}>
        <Link href="/admin/customers" className={buttonClass("secondary")}>
          All customers
        </Link>
      </PageHeader>

      <div className="grid gap-5">
        <Panel id="contact" title="Contact">
          <p className="text-sm tabular-nums">{ref.customer_phone}</p>
          {email ? <p className="break-all text-sm">{email}</p> : null}
          <div className="mt-3 flex flex-wrap gap-2">
            <a href={`tel:${ref.customer_phone}`} className={buttonClass("secondary")}>Call</a>
            <a href={`https://wa.me/${digits}`} target="_blank" rel="noreferrer" className={buttonClass("secondary")}>WhatsApp</a>
          </div>
        </Panel>

        <Panel id="orders" title="Orders" sub={`${orders.length} ${orders.length === 1 ? "order" : "orders"}`}>
          <ul className="-mx-2 divide-y divide-line">
            {orders.map((o) => (
              <li key={o.id}>
                <Link
                  href={`/admin/orders/${o.id}`}
                  className="flex flex-wrap items-center justify-between gap-3 rounded-xl px-2 py-3 transition-colors hover:bg-surface"
                >
                  <span>
                    <span className="font-medium tabular-nums">{o.order_number}</span>
                    <span className="block text-sm text-ink-muted">{formatDateTime(o.created_at)}</span>
                  </span>
                  <span className="flex items-center gap-3">
                    <Chip tone={statusTone(o.status)}>{ORDER_STATUS_LABEL[o.status]}</Chip>
                    <span className="font-semibold tabular-nums">{formatMoney(o.total_minor)}</span>
                  </span>
                </Link>
              </li>
            ))}
          </ul>
        </Panel>
      </div>
    </>
  );
}
