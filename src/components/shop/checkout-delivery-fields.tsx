"use client";

import { useState } from "react";
import { Field, buttonClass, describedBy, inputClass } from "@/components/ui";
import { siteConfig } from "@/config/site";
import { DELIVERY_WINDOW_LABEL, type DeliveryKind, type DeliveryWindow } from "@/lib/delivery/kinds";

type Values = Record<string, string | undefined>;
type Errors = Record<string, string | undefined>;

/**
 * The delivery questions that fit how the chosen option is sent. Only the fields shown are sent with the
 * form, so a rider's address never ends up on a pick-up order.
 */
export function DeliveryFields({ kind, values: v, errors: err }: { kind: DeliveryKind; values: Values; errors: Errors }) {
  return (
    <>
      <input type="hidden" name="deliveryKind" value={kind} />
      {kind === "rider" ? <RiderFields v={v} err={err} /> : null}
      {kind === "station" ? <StationFields v={v} err={err} /> : null}
      {kind === "pickup" ? <PickupNote /> : null}
      <SomeoneElse v={v} err={err} />
      <Field
        label="Another phone number (optional)"
        name="altPhone"
        error={err.altPhone}
        hint="A second number or WhatsApp we can try if the first doesn't go through."
      >
        <input
          id="altPhone"
          name="altPhone"
          type="tel"
          inputMode="tel"
          autoComplete="off"
          defaultValue={v.altPhone}
          className={inputClass}
          {...describedBy("altPhone", err.altPhone, "hint")}
        />
      </Field>
      <Field
        label="Delivery notes (optional)"
        name="instructions"
        error={err.instructions}
        hint={
          kind === "pickup"
            ? "Anything we should know before you come."
            : kind === "station"
              ? "Anything we should know about sending it."
              : "Gate codes, which floor, anything the rider should know."
        }
      >
        <textarea id="instructions" name="instructions" rows={2} defaultValue={v.instructions} className={inputClass} {...describedBy("instructions", err.instructions, "hint")} />
      </Field>
    </>
  );
}

function RiderFields({ v, err }: { v: Values; err: Errors }) {
  return (
    <>
      <Field label="Address or area" name="address" error={err.address} hint="House number and street, or the area and a landmark, e.g. Osu, near the Danquah Circle.">
        <textarea
          id="address"
          name="address"
          rows={3}
          autoComplete="street-address"
          required
          defaultValue={v.address}
          className={inputClass}
          {...describedBy("address", err.address, "hint")}
        />
      </Field>
      <Field label="Ghana Post digital address (optional)" name="digitalAddress" error={err.digitalAddress} hint="Like GA-123-4567. Find yours in the GhanaPostGPS app.">
        <input
          id="digitalAddress"
          name="digitalAddress"
          autoComplete="off"
          autoCapitalize="characters"
          spellCheck={false}
          placeholder="GA-123-4567"
          defaultValue={v.digitalAddress}
          className={`${inputClass} max-w-56`}
          {...describedBy("digitalAddress", err.digitalAddress, "hint")}
        />
      </Field>
      <LocationPin initial={v.lat && v.lng ? { lat: v.lat, lng: v.lng } : null} />
      <fieldset>
        <legend className="text-sm font-medium">Best time for delivery (optional)</legend>
        <div className="mt-2 flex flex-wrap gap-2">
          {(["", "morning", "afternoon", "evening"] as const).map((w) => (
            <label
              key={w || "any"}
              className="flex min-h-11 cursor-pointer items-center gap-2 rounded-full border border-line-strong px-4 text-sm has-checked:border-enamel has-checked:bg-surface"
            >
              <input type="radio" name="window" value={w} defaultChecked={(v.window ?? "") === w} className="size-4 accent-enamel" />
              {w ? DELIVERY_WINDOW_LABEL[w as DeliveryWindow] : "Any time"}
            </label>
          ))}
        </div>
      </fieldset>
    </>
  );
}

/** One tap saves where the customer is now as a map pin for the rider. The browser asks their permission first. */
function LocationPin({ initial }: { initial: { lat: string; lng: string } | null }) {
  const [pin, setPin] = useState(initial);
  const [state, setState] = useState<"idle" | "finding" | "denied" | "failed">("idle");

  const find = () => {
    if (!("geolocation" in navigator)) {
      setState("failed");
      return;
    }
    setState("finding");
    navigator.geolocation.getCurrentPosition(
      (p) => {
        setPin({ lat: p.coords.latitude.toFixed(6), lng: p.coords.longitude.toFixed(6) });
        setState("idle");
      },
      (e) => setState(e.code === e.PERMISSION_DENIED ? "denied" : "failed"),
      { enableHighAccuracy: true, timeout: 15000, maximumAge: 60000 },
    );
  };

  return (
    <div className="rounded-2xl border border-dashed border-line-strong p-4">
      {pin ? (
        <>
          <input type="hidden" name="lat" value={pin.lat} />
          <input type="hidden" name="lng" value={pin.lng} />
          <p className="flex items-center gap-2 font-medium text-leaf">
            <svg aria-hidden="true" viewBox="0 0 20 20" className="size-5" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
              <path d="M4.5 10.5 8 14l7.5-8" />
            </svg>
            Your location is saved for the rider
          </p>
          <p className="mt-1 text-sm text-ink-muted">
            Only use this if you&apos;re at the delivery address now.{" "}
            <button type="button" onClick={() => setPin(null)} className="inline-flex min-h-11 items-center underline underline-offset-4">
              Remove it
            </button>
          </p>
        </>
      ) : (
        <>
          <p className="font-medium">At the delivery address now?</p>
          <p className="mt-1 text-sm text-ink-muted">Save your location so the rider can find you on a map. Optional.</p>
          <button type="button" onClick={find} disabled={state === "finding"} className={buttonClass("secondary", "mt-3")}>
            {state === "finding" ? "Finding you…" : "Use my current location"}
          </button>
          {state === "denied" ? (
            <p role="status" className="mt-2 text-sm text-ink-muted">
              Your phone didn&apos;t allow it. That&apos;s fine: the address and landmark are enough.
            </p>
          ) : state === "failed" ? (
            <p role="status" className="mt-2 text-sm text-ink-muted">
              We couldn&apos;t find your location. The address and landmark are enough.
            </p>
          ) : null}
        </>
      )}
    </div>
  );
}

function StationFields({ v, err }: { v: Values; err: Errors }) {
  return (
    <>
      <p className="rounded-2xl bg-brass-tint px-4 py-3 text-sm">
        We send your order by bus to your town. We&apos;ll text you the vehicle or driver&apos;s details when it leaves, and you pay
        the fare when you collect.
      </p>
      <div className="grid gap-4 sm:grid-cols-2">
        <Field label="Town" name="town" error={err.town} hint="For example Kumasi, Takoradi, Tamale.">
          <input id="town" name="town" required autoComplete="address-level2" maxLength={80} defaultValue={v.town} className={inputClass} {...describedBy("town", err.town, "hint")} />
        </Field>
        <Field label="Station or bus company" name="station" error={err.station} hint="For example Kejetia, VIP or STC.">
          <input id="station" name="station" required autoComplete="off" maxLength={80} defaultValue={v.station} className={inputClass} {...describedBy("station", err.station, "hint")} />
        </Field>
      </div>
    </>
  );
}

function PickupNote() {
  const { address, hours } = siteConfig.contact;
  return (
    <div className="rounded-2xl bg-surface px-4 py-3 text-sm ring-1 ring-line">
      <p className="font-medium">Collect from our shop</p>
      {address ? <p className="mt-1 whitespace-pre-line">{address}</p> : null}
      {hours ? <p className="mt-1 text-ink-muted">Open {hours}</p> : null}
      <p className="mt-1 text-ink-muted">We&apos;ll text you when your order is ready to collect.</p>
    </div>
  );
}

function SomeoneElse({ v, err }: { v: Values; err: Errors }) {
  const [open, setOpen] = useState(Boolean(v.recipientName || v.recipientPhone || err.recipientName || err.recipientPhone));
  return (
    <div>
      {/* A button, not a tick box: the form resets its tick boxes after sending, which would hide this out of step. */}
      <button
        type="button"
        aria-expanded={open}
        aria-controls="someone-else"
        onClick={() => setOpen((o) => !o)}
        className="inline-flex min-h-11 items-center gap-2 text-sm font-medium underline underline-offset-4"
      >
        {open ? "No one else, I'll receive it" : "Someone else will receive it?"}
      </button>
      {open ? (
        <div id="someone-else" className="mt-2 grid gap-4 sm:grid-cols-2">
          <Field label="Their name" name="recipientName" error={err.recipientName}>
            <input id="recipientName" name="recipientName" autoComplete="off" maxLength={120} defaultValue={v.recipientName} className={inputClass} {...describedBy("recipientName", err.recipientName)} />
          </Field>
          <Field label="Their phone number" name="recipientPhone" error={err.recipientPhone}>
            <input
              id="recipientPhone"
              name="recipientPhone"
              type="tel"
              inputMode="tel"
              autoComplete="off"
              defaultValue={v.recipientPhone}
              className={inputClass}
              {...describedBy("recipientPhone", err.recipientPhone)}
            />
          </Field>
        </div>
      ) : null}
    </div>
  );
}
