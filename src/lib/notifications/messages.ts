/** What one queued message needs in order to be written. */
export type Job = {
  template: string;
  orderNumber: string;
  customerName: string;
  totalMinor: number;
  currency: string;
  dispatchDetails: string | null;
};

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

/** `trackUrl` is the shop's "Track your order" page, added to the "on its way" message when given. */
export function smsText(job: Job, store: string, trackUrl?: string): string | null {
  const n = job.orderNumber;
  switch (job.template) {
    case "order_received":
      return `${store}: we saved order ${n} (${amount(job)}) but it isn't paid yet. Open your order link to pay, or contact us.`;
    case "payment_confirmed":
      return `${store}: we received ${amount(job)} for order ${n}. Thank you. We'll start preparing it.`;
    case "processing":
      return `${store}: order ${n} is being prepared.`;
    case "dispatched":
      return `${store}: order ${n} is on its way.${job.dispatchDetails ? ` ${tidy(job.dispatchDetails, 200)}` : ""}${trackUrl ? ` Track it: ${trackUrl}` : ""}`;
    case "delivered":
      return `${store}: order ${n} has been delivered. Thank you for shopping with us.`;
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
        params: [name, n, tidy(job.dispatchDetails ?? "", 300) || "We'll call you if we need anything."],
      };
    case "delivered":
      return { name: "order_delivered", params: [name, n] };
    default:
      return null;
  }
}
