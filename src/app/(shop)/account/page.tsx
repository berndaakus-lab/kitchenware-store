import type { Metadata } from "next";
import Link from "next/link";
import { Suspense } from "react";
import { signOut } from "@/app/actions/account";
import { DeleteAccountForm, ProfileForm } from "@/components/account/profile-forms";
import { PageTransition } from "@/components/shop/page-transition";
import { Badge, buttonClass, Notice, LoadingMark } from "@/components/ui";
import { requireCustomer } from "@/lib/account/auth";
import { formatDateTime } from "@/lib/admin/format";
import { formatMoney } from "@/lib/money";
import { ORDER_STATUS_LABEL, type OrderStatus } from "@/lib/orders/status";
import { createClient } from "@/lib/supabase/server";

export const metadata: Metadata = { title: "Your account", robots: { index: false } };

type Row = {
  order_number: string;
  status: OrderStatus;
  total_minor: number;
  created_at: string;
  first_item: string | null;
  line_count: number;
};

/** From the customer's side the thing to notice is an unpaid order (the admin colours mean something else). */
const tone = (status: OrderStatus) =>
  status === "pending_payment" ? "warn" : status === "cancelled" || status === "refunded" ? "neutral" : "good";

export default function AccountPage({ searchParams }: PageProps<"/account">) {
  return (
    <PageTransition>
      <div className="mx-auto w-full max-w-3xl px-5 pb-8 pt-10 sm:px-8">
        <h1 className="text-title">Your account</h1>
        <Suspense fallback={<div aria-busy="true" className="mt-8"><LoadingMark compact /><div className="skeleton h-48 rounded-xl" /></div>}>
          <Body searchParams={searchParams} />
        </Suspense>
      </div>
    </PageTransition>
  );
}

async function Body({ searchParams }: { searchParams: PageProps<"/account">["searchParams"] }) {
  const sp = await searchParams;
  const customer = await requireCustomer("/account");
  const supabase = await createClient();

  // Safe to repeat: links any guest orders placed with this (confirmed) email since the last visit.
  const claim = await supabase.rpc("claim_my_orders");
  if (claim.error) console.error("claim_my_orders failed", claim.error.message);

  const { data, error } = await supabase.rpc("my_orders");
  if (error) console.error("my_orders failed", error.message);
  const orders = (data as Row[] | null) ?? [];

  return (
    <>
      <p className="mt-2 break-words text-ink-muted">
        Signed in as {customer.name ? `${customer.name}, ` : ""}
        {customer.email}
      </p>

      {sp.welcome === "1" ? (
        <div className="mt-6">
          <Notice kind="success">Your email is confirmed. Welcome.</Notice>
        </div>
      ) : null}
      {sp.password === "updated" ? (
        <div className="mt-6">
          <Notice kind="success">Your new password is saved.</Notice>
        </div>
      ) : null}

      <section className="mt-10" aria-labelledby="orders-heading">
        <h2 id="orders-heading" className="text-heading">
          Orders
        </h2>
        {error ? (
          <div className="mt-3">
            <Notice kind="error">We couldn&apos;t load your orders. Please try again shortly.</Notice>
          </div>
        ) : orders.length === 0 ? (
          <div className="mt-3 border-t border-line pt-4">
            <p className="max-w-[52ch] text-ink-muted">
              No orders yet. Orders placed with {customer.email} will appear here.
            </p>
            <Link href="/shop" className={buttonClass("primary", "mt-4")}>
              Browse products
            </Link>
          </div>
        ) : (
          <ul className="mt-3 border-t border-line">
            {orders.map((o) => (
              <li key={o.order_number} className="border-b border-line">
                <Link href={`/account/orders/${o.order_number}`} className="grid grid-cols-[1fr_auto] gap-x-4 gap-y-1 py-4 hover:bg-surface">
                  {/* The count has its own line, so a long product name can't cut it off. */}
                  <span className="min-w-0">
                    <span className="block truncate font-medium">{o.first_item ?? o.order_number}</span>
                    {o.line_count > 1 ? <span className="block text-sm text-ink-muted">and {o.line_count - 1} more</span> : null}
                  </span>
                  <span className="text-right tabular-nums">{formatMoney(o.total_minor)}</span>
                  <span className="text-sm text-ink-muted">
                    <span className="whitespace-nowrap">{o.order_number}</span> · {formatDateTime(o.created_at)}
                  </span>
                  <span className="text-right">
                    <Badge tone={tone(o.status)}>{ORDER_STATUS_LABEL[o.status]}</Badge>
                  </span>
                </Link>
              </li>
            ))}
          </ul>
        )}
      </section>

      <section className="mt-10" aria-labelledby="details-heading">
        <h2 id="details-heading" className="text-heading">
          Your details
        </h2>
        <p className="mb-5 mt-1 max-w-[52ch] text-ink-muted">Used to fill in checkout for you. Your email is {customer.email}.</p>
        <ProfileForm name={customer.name ?? ""} phone={customer.phone ?? ""} />
      </section>

      <section className="mt-10 flex flex-wrap items-center gap-3" aria-label="Account settings">
        <Link href="/account/password" className={buttonClass("secondary")}>
          Change password
        </Link>
        <form action={signOut}>
          <button type="submit" className={buttonClass("ghost")}>
            Sign out
          </button>
        </form>
      </section>

      {customer.isAdmin ? null : (
        <section className="mt-12 border-t border-line pt-6" aria-labelledby="delete-heading">
          <h2 id="delete-heading" className="text-heading">
            Delete your account
          </h2>
          <p className="mb-5 mt-1 max-w-[56ch] text-ink-muted">
            This removes your sign-in and saved details, and can&apos;t be undone. Orders you have placed stay on our records, because
            we need them for accounting and returns, but they won&apos;t be linked to an account any more.
          </p>
          <DeleteAccountForm />
        </section>
      )}
    </>
  );
}
