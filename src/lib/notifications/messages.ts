/** What one queued message needs in order to be written. */
export type Job = {
  template: string;
  orderNumber: string;
  customerName: string;
  totalMinor: number;
  currency: string;
  dispatchDetails: string | null;
  /** How the order goes. Missing means a rider, as every order was before delivery details. */
  deliveryKind?: "rider" | "station" | "pickup" | null;
  town?: string | null;
  station?: string | null;
};

/** "by VIP to Kumasi", or "to Kumasi" when the station is missing. */
const busTo = (job: Job) => `${job.station ? `by ${tidy(job.station, 40)} ` : ""}to ${tidy(job.town ?? "your town", 40)}`;


// "GHS 245.00", not "GH₵245.00": the cedi sign is outside the basic SMS alphabet and one such
// character more than halves what fits in a message, so each send costs more.
const amount = (job: Job) =>
  `${job.currency} ${(job.totalMinor / 100).toLocaleString("en-US", { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;

/** One line, plain punctuation. Phones and copy-paste add curly quotes and dashes that also cost extra. */
const tidy = (text: string, max: number) =>
  text
    .replace(/[‘’]/g, "'")
    .replace(/[“”]/g, '"')
    .replace(/[–—]/g, "-")
    .replace(/…/g, "...")
    .replace(/GH₵|₵/g, "GHS ")
    .replace(/\s+/g, " ")
    .trim()
    .slice(0, max);

/**
 * `trackUrl` is the shop's "Track your order" page, added to the "on its way" message when given.
 * `shopAddress` tells pick-up customers where to come.
 */
export function smsText(job: Job, store: string, trackUrl?: string, shopAddress?: string): string | null {
  const n = job.orderNumber;
  const details = job.dispatchDetails ? ` ${tidy(job.dispatchDetails, 200)}` : "";
  const track = trackUrl ? ` Track it: ${trackUrl}` : "";
  switch (job.template) {
    case "order_received":
      return `${store}: we saved order ${n} (${amount(job)}) but it isn't paid yet. Open your order link to pay, or contact us.`;
    case "payment_confirmed":
      return `${store}: we received ${amount(job)} for order ${n}. Thank you. We'll start preparing it.${
        job.deliveryKind === "station" ? ` We'll send it ${busTo(job)}.` : job.deliveryKind === "pickup" ? " We'll text you when it's ready to collect." : ""
      }`;
    case "processing":
      return `${store}: order ${n} is being prepared.`;
    case "dispatched":
      if (job.deliveryKind === "pickup") {
        return `${store}: order ${n} is ready to collect${shopAddress ? ` at ${tidy(shopAddress, 120)}` : " at our shop"}.${details}`;
      }
      if (job.deliveryKind === "station") {
        return `${store}: order ${n} has been sent ${busTo(job)}.${details} Pay the fare when you collect.${track}`;
      }
      return `${store}: order ${n} is on its way.${details}${track}`;
    case "delivered":
      return job.deliveryKind === "pickup"
        ? `${store}: order ${n} has been collected. Thank you for shopping with us.`
        : `${store}: order ${n} has been delivered. Thank you for shopping with us.`;
    case "owner_new_order":
      return `New paid order ${n}: ${amount(job)} from ${tidy(job.customerName, 40)}.`;
    case "owner_attention":
      return `Order ${n} needs your attention. Open Orders in the admin.`;
    default:
      return null;
  }
}

/**
 * The approved WhatsApp template to use and the values for its {{1}}, {{2}}... in order.
 * The wording lives in Meta's dashboard; docs/notifications.md has the text to submit.
 */
export function whatsappTemplate(job: Job): { name: string; params: string[] } | null {
  const name = tidy(job.customerName.split(" ")[0] ?? "", 60) || "there";
  const n = job.orderNumber;
  switch (job.template) {
    case "order_received":
      return { name: "order_received", params: [name, n, amount(job)] };
    case "payment_confirmed":
      return { name: "payment_confirmed", params: [name, amount(job), n] };
    case "processing":
      return { name: "order_processing", params: [name, n] };
    case "dispatched":
      return {
        name: "order_dispatched",
        // The approved wording says "is on its way"; {{3}} says how, so station and pick-up customers know what to do.
        params: [
          name,
          n,
          job.deliveryKind === "pickup"
            ? tidy(`It is ready for you to collect at our shop. ${job.dispatchDetails ?? ""}`, 300)
            : job.deliveryKind === "station"
              ? tidy(`It has been sent ${busTo(job)}. ${job.dispatchDetails ?? ""} Pay the fare when you collect.`, 300)
              : tidy(job.dispatchDetails ?? "", 300) || "We'll call you if we need anything.",
        ],
      };
    case "delivered":
      return { name: "order_delivered", params: [name, n] };
    default:
      return null;
  }
}
