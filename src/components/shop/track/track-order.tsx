"use client";

import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { useActionState, useEffect, useRef, type RefObject } from "react";
import { trackOrder, type TrackState } from "@/app/actions/track";
import { Busy, buttonClass, describedBy, Field, inputClass } from "@/components/ui";
import { siteConfig } from "@/config/site";
import { formatDateTime } from "@/lib/admin/format";
import { riderPhone, sceneFor, trackingHeadline, trackingSteps, type TrackedOrder } from "@/lib/orders/tracking";
import { DeliveryScene } from "./delivery-scene";
import { ProgressSteps } from "./progress-steps";

const idle: TrackState = { status: "idle" };
const card = "rounded-3xl bg-paper shadow-sm ring-1 ring-line";

export function TrackOrder() {
  const params = useSearchParams();
  const [state, action, pending] = useActionState(trackOrder, idle);
  const heading = useRef<HTMLHeadingElement>(null);
  const err = state.errors ?? {};
  // A link like /track?order=KW-001048 fills in the order number. Never the phone.
  const presetNumber = state.values?.orderNumber ?? (params.get("order") ?? "").slice(0, 20);

  // Bring the result into view and to screen readers' attention when it arrives.
  useEffect(() => {
    if (state.status === "found") heading.current?.focus();
  }, [state]);

  return (
    <>
      <form action={action} noValidate className={`${card} grid gap-4 p-5 sm:grid-cols-[1fr_1fr_auto] sm:items-end sm:p-6`}>
        {state.status === "error" && state.message ? (
          <p role="alert" className="rounded-2xl border border-pepper px-4 py-3 text-sm text-pepper sm:col-span-3">
            {state.message}
          </p>
        ) : null}
        <Field label="Order number" name="orderNumber" error={err.orderNumber}>
          <input
            id="orderNumber"
            name="orderNumber"
            autoComplete="off"
            autoCapitalize="characters"
            spellCheck={false}
            placeholder="KW-001048"
            defaultValue={presetNumber}
            className={inputClass}
            {...describedBy("orderNumber", err.orderNumber)}
          />
        </Field>
        <Field label="Phone number" name="phone" error={err.phone}>
          <input
            id="phone"
            name="phone"
            type="tel"
            inputMode="tel"
            autoComplete="tel"
            placeholder="024 123 4567"
            defaultValue={state.values?.phone}
            className={inputClass}
            {...describedBy("phone", err.phone)}
          />
        </Field>
        <button type="submit" disabled={pending} className={buttonClass("primary")}>
          {pending ? <Busy>Looking…</Busy> : "Track"}
        </button>
      </form>

      {state.status === "found" && state.order ? (
        <section aria-labelledby="track-status" className={`${card} fade-up mt-6 overflow-hidden`}>
          <Result order={state.order} heading={heading} />
        </section>
      ) : null}
    </>
  );
}

function Result({ order, heading }: { order: TrackedOrder; heading: RefObject<HTMLHeadingElement | null> }) {
  const scene = sceneFor(order.status);
  const { title, text } = trackingHeadline(order.status, order.deliveryKind, order.town);
  const carrier = order.deliveryKind === "pickup" ? "pickup" : order.deliveryKind === "station" ? "bus" : "bike";
  const destination = order.deliveryKind === "station" && order.town ? order.town.slice(0, 16) : "You";
  const moving = scene === "riding" && order.deliveryKind !== "pickup";
  const steps = trackingSteps(order);
  const phone = riderPhone(order.dispatchDetails);
  const { contact } = siteConfig;
  const when =
    order.status === "dispatched" && order.dispatchedAt
      ? order.deliveryKind === "pickup"
        ? `Ready since ${formatDateTime(order.dispatchedAt)}.`
        : `Sent out ${formatDateTime(order.dispatchedAt)}${order.deliveryKind === "station" ? "" : ` to ${order.zone}`}.`
      : order.status === "delivered" && order.deliveredAt
        ? `${order.deliveryKind === "pickup" ? "Collected" : "Delivered"} ${formatDateTime(order.deliveredAt)}.`
        : order.closedAt
          ? `Updated ${formatDateTime(order.closedAt)}.`
          : `Placed ${formatDateTime(order.placedAt)} for ${order.zone}.`;

  return (
    <>
      <div className="flex flex-wrap items-start justify-between gap-4 px-5 pt-6 sm:px-6">
        <div>
          <p className="text-xs font-bold uppercase tracking-[0.08em] text-brass-deep">Order {order.orderNumber}</p>
          <h2 id="track-status" ref={heading} tabIndex={-1} className="mt-1 text-title">
            {title}
          </h2>
          <p className="mt-1 max-w-[56ch] text-ink-muted">
            {text} {when}
          </p>
        </div>
        {moving ? (
          <span className="inline-flex items-center gap-2 rounded-full bg-enamel-tint px-3 py-1.5 text-sm font-semibold text-enamel">
            <span aria-hidden="true" className="size-2 rounded-full bg-enamel motion-safe:animate-pulse" />
            {order.deliveryKind === "station" ? "Bus on the road" : "Rider on the road"}
          </span>
        ) : null}
      </div>

      <div className="mt-5 px-3 sm:px-4">
        <DeliveryScene
          scene={scene}
          carrier={carrier}
          destination={destination}
          label={
            order.deliveryKind === "pickup"
              ? `Illustration of our shop, where you'll collect your order. ${title}.`
              : `Illustration of your order's journey from our shop to ${order.deliveryKind === "station" && order.town ? order.town : "you"}. ${title}.`
          }
        />
      </div>
      {moving ? (
        <p className="px-5 pt-2 text-sm text-ink-muted sm:px-6">
          {order.deliveryKind === "station"
            ? "The map shows progress, not the bus's live location. Use the details below to check with the driver or station."
            : "The map shows progress, not the rider's live location. Your rider will call you before arriving."}
        </p>
      ) : null}

      {steps.length > 0 ? (
        <div className="px-5 pt-6 sm:px-6">
          <ProgressSteps steps={steps} />
        </div>
      ) : null}

      {order.dispatchDetails ? (
        <div className="mx-5 mt-6 flex flex-wrap items-center gap-4 rounded-2xl bg-brass-tint p-4 sm:mx-6">
          <div className="min-w-[12rem] flex-1">
            <p className="text-xs font-bold uppercase tracking-[0.06em] text-brass-deep">
              {order.deliveryKind === "pickup" ? "Collection details from the shop" : order.deliveryKind === "station" ? "Bus details from the shop" : "Delivery details from the shop"}
            </p>
            <p className="mt-1 whitespace-pre-line">{order.dispatchDetails}</p>
          </div>
          {phone && order.status === "dispatched" ? (
            <a href={`tel:${phone}`} className={buttonClass("secondary")}>
              {order.deliveryKind === "station" ? "Call driver" : order.deliveryKind === "pickup" ? "Call the shop" : "Call rider"}
            </a>
          ) : null}
        </div>
      ) : null}

      <p className="px-5 pb-6 pt-6 text-sm text-ink-muted sm:px-6">
        Something wrong?{" "}
        {contact.whatsapp ? (
          <a href={`https://wa.me/${contact.whatsapp}`} rel="noopener" className="underline underline-offset-4">
            WhatsApp us
          </a>
        ) : contact.phone ? (
          <a href={`tel:${contact.phone.replace(/[^\d+]/g, "")}`} className="underline underline-offset-4">
            Call us
          </a>
        ) : (
          <Link href="/" className="underline underline-offset-4">
            Contact us
          </Link>
        )}{" "}
        with your order number.
      </p>
    </>
  );
}
