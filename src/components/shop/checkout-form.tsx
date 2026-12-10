"use client";

import Link from "next/link";
import { useActionState, useEffect, useRef, useState } from "react";
import { placeOrder } from "@/app/actions/checkout";
import { getCheckoutDetails, type CheckoutDetails } from "@/app/actions/profile";
import { Field, buttonClass, describedBy, inputClass, Busy } from "@/components/ui";
import { siteConfig } from "@/config/site";
import { deliveryFeeMinor } from "@/lib/checkout/delivery";
import { idleOrderState } from "@/lib/checkout/state";
import type { DeliveryZone } from "@/lib/catalogue/types";
import { useCartPricing } from "@/lib/cart/use-cart-pricing";
import { formatMoney } from "@/lib/money";
import { useHydrated } from "@/lib/use-hydrated";
import { DeliveryFields } from "./checkout-delivery-fields";
import { ProductImage } from "./product-image";

export function CheckoutForm({ zones }: { zones: DeliveryZone[] }) {
  const hydrated = useHydrated();
  const { lines, status, subtotalMinor, hasUnavailable, refresh } = useCartPricing();
  const [state, action, pending] = useActionState(placeOrder, idleOrderState);
  const [zoneId, setZoneId] = useState(zones[0]?.id ?? "");
  const formRef = useRef<HTMLFormElement>(null);
  const [details, setDetails] = useState<CheckoutDetails | null>(null);
  const [prefilled, setPrefilled] = useState(false);
  // Fields already filled from the account, so each is filled at most once.
  const filledFields = useRef(new Set<string>());
  const zoneTouched = useRef(false);

  // React resets the form after each submit, which moves the option's dot back to the first one while the
  // questions stay on the chosen one. Put the dot back where the customer left it.
  useEffect(() => {
    const radios = formRef.current?.elements.namedItem("zoneId");
    if (radios instanceof RadioNodeList && zoneId) radios.value = zoneId;
  }, [state, zoneId]);

  // When the server says an item changed, pull fresh prices so the cart explains what happened.
  useEffect(() => {
    if (state.issues?.length) refresh();
  }, [state, refresh]);

  // A signed-in customer's saved details, asked for after the page loads so the page stays cached for everyone.
  useEffect(() => {
    let live = true;
    getCheckoutDetails()
      .then((d) => {
        if (live) setDetails(d);
      })
      .catch(() => {});
    return () => {
      live = false;
    };
  }, []);

  // Same delivery option as last time, unless the customer has already picked one.
  useEffect(() => {
    const last = details?.last?.zoneId;
    if (last && !zoneTouched.current && zones.some((z) => z.id === last)) setZoneId(last);
  }, [details, zones]);

  // Fill only empty fields, each once, so nothing the customer has typed is ever replaced. Delivery fields
  // appear when their option is chosen, so this runs again when the option changes.
  useEffect(() => {
    const form = formRef.current;
    if (!form || !details || state.status === "error") return;
    const last = details.last;
    const answers: [string, string | undefined][] = [
      ["name", details.name],
      ["phone", details.phone],
      ["email", details.email],
      ["address", last?.address],
      ["digitalAddress", last?.digitalAddress],
      ["town", last?.town],
      ["station", last?.station],
      ["altPhone", last?.altPhone],
    ];
    let any = false;
    for (const [field, value] of answers) {
      if (!value || filledFields.current.has(field)) continue;
      const input = form.elements.namedItem(field);
      if ((input instanceof HTMLInputElement || input instanceof HTMLTextAreaElement) && !input.value) {
        input.value = value;
        filledFields.current.add(field);
        any = true;
      }
    }
    if (any) setPrefilled(true);
    // The form only exists once the page is hydrated and the cart has items, so re-check when those change.
  }, [details, hydrated, lines.length, zoneId, state.status]);

  if (!hydrated) {
    return <div aria-busy="true" className="skeleton h-64 rounded-xl" />;
  }

  const ok = lines.filter((l) => l.state === "ok");
  if (lines.length === 0) {
    return (
      <div className="max-w-[44ch]">
        <p className="font-display text-heading">Your cart is empty.</p>
        <p className="mt-2 text-ink-muted">Add something to your cart, then come back to check out.</p>
        <Link href="/shop" className={buttonClass("primary", "mt-5")}>
          Browse products
        </Link>
      </div>
    );
  }

  const zone = zones.find((z) => z.id === zoneId) ?? zones[0];
  const fee = zone ? deliveryFeeMinor(zone, subtotalMinor) : 0;
  const total = subtotalMinor + fee;
  const toFree = zone?.freeOverMinor != null && subtotalMinor < zone.freeOverMinor ? zone.freeOverMinor - subtotalMinor : null;
  const err = state.errors ?? {};
  const v = state.values ?? {};
  const blocked = pending || ok.length === 0 || hasUnavailable || status === "loading" || zones.length === 0;

  return (
    <div className="grid gap-10 lg:grid-cols-[1fr_24rem] lg:gap-14">
      {/* Summary comes first in the page so a phone shows what is being bought; on wide screens it sits at the right. */}
      <aside aria-label="Order summary" className="lg:col-start-2 lg:row-start-1">
        <div className="rounded-3xl bg-surface p-5 shadow-sm ring-1 ring-line sm:p-6 lg:sticky lg:top-24">
          <h2 className="text-heading">Your order</h2>
          <ul className="mt-4 divide-y divide-line border-y border-line">
            {lines.map((l) => (
              <li key={l.productId} className="grid grid-cols-[3.5rem_1fr_auto] items-center gap-3 py-3">
                <ProductImage src={l.image} alt="" sizes="56px" ratio="aspect-square" className={l.state === "unavailable" ? "opacity-60" : ""} />
                <div className="min-w-0">
                  <p className="truncate text-sm font-medium">{l.name}</p>
                  <p className="text-sm text-ink-muted tabular-nums">Quantity {l.quantity}</p>
                  {l.note ? <p className={`text-sm ${l.state === "unavailable" ? "text-pepper" : "text-ink-muted"}`}>{l.note}</p> : null}
                </div>
                <p className={`text-sm tabular-nums ${l.state === "unavailable" ? "text-ink-muted line-through" : ""}`}>
                  {formatMoney(l.unitMinor * l.quantity)}
                </p>
              </li>
            ))}
          </ul>
          <dl className="mt-4 space-y-1.5 text-sm">
            <div className="flex justify-between">
              <dt className="text-ink-muted">Subtotal</dt>
              <dd className="tabular-nums">{formatMoney(subtotalMinor)}</dd>
            </div>
            {fee > 0 ? (
              <div className="flex justify-between">
                <dt className="text-ink-muted">Delivery{zone ? ` (${zone.name})` : ""}</dt>
                <dd className="tabular-nums">{formatMoney(fee)}</dd>
              </div>
            ) : null}
            <div className="flex items-baseline justify-between border-t border-line pt-3 text-base">
              <dt className="font-medium">Total</dt>
              <dd className="font-semibold text-heading tabular-nums">{formatMoney(total)}</dd>
            </div>
          </dl>
          {toFree !== null && zone && zone.feeMinor > 0 ? (
            <p className="mt-3 text-sm text-ink-muted">Add {formatMoney(toFree)} more for free delivery.</p>
          ) : null}
          {fee === 0 ? (
            <p className="mt-3 text-sm text-ink-muted">
              {zone?.kind === "pickup"
                ? "No delivery to pay: you collect it from our shop."
                : zone?.kind === "station"
                  ? "Delivery isn’t charged here. You pay the bus fare when you collect your order."
                  : "Delivery isn’t charged here. You pay for it separately when your order is ready to be sent out."}
            </p>
          ) : null}
          <Link href="/cart" className="mt-3 inline-flex min-h-11 items-center text-sm underline underline-offset-4">
            Change items
          </Link>
        </div>
      </aside>

      <form ref={formRef} action={action} noValidate className="grid gap-6 lg:col-start-1 lg:row-start-1">
        <h2 className="sr-only">Your details</h2>
        {state.status === "error" && state.message ? (
          <p role="alert" className="rounded-2xl border border-pepper px-4 py-3 text-sm text-pepper">
            {state.message}
          </p>
        ) : null}
        {err.items ? (
          <p role="alert" className="text-sm text-pepper">
            {err.items}
          </p>
        ) : null}

        <input type="hidden" name="items" value={JSON.stringify(ok.map((l) => ({ id: l.productId, quantity: l.quantity })))} />

        <fieldset className="grid gap-4">
          <legend className="mb-1 text-heading font-display">Contact</legend>
          {prefilled ? (
            <p className="-mt-2 text-sm text-ink-muted">
              Filled in from your account. Change anything that&apos;s different for this order.
            </p>
          ) : null}
          <Field label="Full name" name="name" error={err.name}>
            <input id="name" name="name" autoComplete="name" required defaultValue={v.name} className={inputClass} {...describedBy("name", err.name)} />
          </Field>
          <Field label="Phone number" name="phone" error={err.phone} hint="We'll use this to confirm your order and arrange delivery.">
            <input
              id="phone"
              name="phone"
              type="tel"
              inputMode="tel"
              autoComplete="tel"
              required
              defaultValue={v.phone}
              className={inputClass}
              {...describedBy("phone", err.phone, "hint")}
            />
          </Field>
          <label className="flex min-h-11 cursor-pointer items-start gap-3 text-sm">
            <input
              type="checkbox"
              name="notify"
              // Ticked on first view; after a failed submit, whatever the customer left it as.
              defaultChecked={v.name === undefined || v.notify === "on"}
              className="mt-0.5 size-5 shrink-0 accent-enamel"
            />
            <span>Send me updates about this order from {siteConfig.name} by SMS and WhatsApp.</span>
          </label>
          <Field label="Email (optional)" name="email" error={err.email} hint="For your receipt.">
            <input id="email" name="email" type="email" inputMode="email" autoComplete="email" defaultValue={v.email} className={inputClass} {...describedBy("email", err.email, "hint")} />
          </Field>
        </fieldset>

        <fieldset className="grid gap-3">
          <legend className="mb-1 text-heading font-display">Delivery</legend>
          {zones.length === 0 ? (
            <p className="text-sm text-pepper">Delivery isn’t set up yet. Please contact us to place an order.</p>
          ) : (
            zones.map((z) => {
              const zFee = deliveryFeeMinor(z, subtotalMinor);
              return (
                <label
                  key={z.id}
                  className={`flex min-h-11 cursor-pointer items-start gap-3 rounded-2xl border px-4 py-3 transition-colors duration-[var(--dur-quick)] ${
                    z.id === zoneId ? "border-enamel bg-surface" : "border-line-strong"
                  }`}
                >
                  <input
                    type="radio"
                    name="zoneId"
                    value={z.id}
                    checked={z.id === zoneId}
                    onChange={() => {
                      zoneTouched.current = true;
                      setZoneId(z.id);
                    }}
                    className="mt-1 size-4 accent-enamel"
                  />
                  <span className="flex-1">
                    <span className="block font-medium">{z.name}</span>
                    {z.feeMinor > 0 && z.freeOverMinor !== null ? (
                      <span className="block text-sm text-ink-muted">Free on orders over {formatMoney(z.freeOverMinor)}</span>
                    ) : null}
                  </span>
                  {zFee > 0 ? <span className="tabular-nums">{formatMoney(zFee)}</span> : null}
                </label>
              );
            })
          )}
          {err.zoneId ? (
            <p role="alert" className="text-sm text-pepper">
              {err.zoneId}
            </p>
          ) : null}
          {zone ? (
            // Keyed by the way of sending, so switching options starts that option's questions fresh.
            <div key={zone.kind} className="mt-2 grid gap-4">
              <DeliveryFields kind={zone.kind} values={v} errors={err} />
            </div>
          ) : null}
        </fieldset>

        {/* Honeypot: hidden from people and assistive tech, bots tend to fill it. */}
        <div aria-hidden="true" className="absolute -left-[9999px] h-0 w-0 overflow-hidden">
          <label>
            Leave this empty
            <input type="text" name="website" tabIndex={-1} autoComplete="off" />
          </label>
        </div>

        <div>
          <button type="submit" disabled={blocked} className={buttonClass("primary", "w-full text-base sm:w-auto sm:min-w-64")}>
            {pending ? <Busy>Placing your order…</Busy> : `Place order · ${formatMoney(total)}`}
          </button>
          <p className="mt-3 max-w-[52ch] text-sm text-ink-muted">
            Placing an order doesn’t charge you. Payment is the next step.
          </p>
          {hasUnavailable ? (
            <p className="mt-2 text-sm text-pepper">
              Some items are unavailable. <Link href="/cart" className="underline underline-offset-4">Review your cart</Link> to continue.
            </p>
          ) : null}
        </div>
      </form>
    </div>
  );
}
