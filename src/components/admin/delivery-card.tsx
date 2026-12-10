import { Chip, Fact } from "@/components/admin/admin-ui";
import { buttonClass } from "@/components/ui";
import { DELIVERY_KIND_LABEL, mapsLink } from "@/lib/delivery/kinds";
import { receiver, riderText, windowLabel, type OrderDelivery } from "@/lib/delivery/summary";
import { CopyText } from "./copy-text";

const wa = (phone: string) => `https://wa.me/${phone.replace(/\D/g, "")}`;

/** Everything needed to send an order, at the top of the order page, with one-tap actions. */
export function DeliveryCard({ d }: { d: OrderDelivery }) {
  const map = mapsLink(d);
  const to = receiver(d);
  const someoneElse = to.phone !== d.customerPhone || to.name !== d.customerName;
  const best = windowLabel(d.window);

  return (
    <div className="flex flex-col gap-4">
      <p className="flex flex-wrap items-center gap-2">
        <Chip tone={d.kind === "pickup" ? "neutral" : "info"}>{DELIVERY_KIND_LABEL[d.kind]}</Chip>
        <span className="text-sm text-ink-muted">{d.zoneName}</span>
      </p>

      <dl className="grid gap-3 sm:grid-cols-2">
        {d.kind === "station" ? (
          <>
            <Fact label="Town">{d.town}</Fact>
            <Fact label="Station or bus">{d.station}</Fact>
          </>
        ) : d.kind === "pickup" ? (
          <Fact label="Where">Collects at the shop</Fact>
        ) : (
          <>
            <div className="sm:col-span-2">
              <Fact label="Deliver to">{d.address}</Fact>
            </div>
            {d.digitalAddress ? <Fact label="Digital address">{d.digitalAddress}</Fact> : null}
            {d.lat !== null ? <Fact label="Map pin">Saved by the customer at checkout</Fact> : null}
            {best ? <Fact label="Best time">{best}</Fact> : null}
          </>
        )}
        {someoneElse ? (
          <Fact label="Receiver">
            {to.name}, <span className="tabular-nums">{to.phone}</span>
          </Fact>
        ) : null}
        {d.altPhone ? (
          <Fact label="Other number">
            <span className="tabular-nums">{d.altPhone}</span>
          </Fact>
        ) : null}
        {d.instructions ? (
          <div className="sm:col-span-2">
            <Fact label="Their notes">{d.instructions}</Fact>
          </div>
        ) : null}
      </dl>

      <div className="flex flex-wrap gap-2">
        {map ? (
          <a href={map} target="_blank" rel="noreferrer" className={buttonClass("secondary")}>
            Open in Google Maps
          </a>
        ) : null}
        {someoneElse ? (
          <>
            <a href={`tel:${to.phone}`} className={buttonClass("secondary")}>
              Call receiver
            </a>
            <a href={wa(to.phone)} target="_blank" rel="noreferrer" className={buttonClass("secondary")}>
              WhatsApp receiver
            </a>
          </>
        ) : null}
        {d.altPhone ? (
          <a href={`tel:${d.altPhone}`} className={buttonClass("secondary")}>
            Call other number
          </a>
        ) : null}
        <CopyText text={riderText(d)} label={d.kind === "station" ? "Copy for the bus" : d.kind === "pickup" ? "Copy details" : "Copy for rider"} />
      </div>
    </div>
  );
}
