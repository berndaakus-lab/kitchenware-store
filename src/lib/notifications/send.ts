import "server-only";
import { after } from "next/server";
import { siteConfig } from "@/config/site";
import { hasPublicSupabaseEnv } from "@/lib/env";
import { createAdminClient } from "@/lib/supabase/admin";
import { notificationSettings, type Channel, type NotificationSettings } from "./config";
import { smsText, whatsappTemplate } from "./messages";
import { SendError, sendSms, sendWhatsApp } from "./providers";

type Claimed = {
  out_id: string;
  out_channel: Channel;
  out_template: string;
  out_recipient: string;
  out_order_number: string;
  out_customer_name: string;
  out_total_minor: number;
  out_currency: string;
  out_dispatch_details: string | null;
  // Present once the delivery-details migration is applied.
  out_delivery_kind?: "rider" | "station" | "pickup" | null;
  out_delivery_town?: string | null;
  out_delivery_station?: string | null;
};

type Outcome = { result: "sent" | "retry" | "failed" | "skipped"; messageId?: string | null; error?: string };

export type SendSummary = Record<Outcome["result"], number>;

const skipped = (error: string): Outcome => ({ result: "skipped", error });

async function deliver(row: Claimed, settings: NotificationSettings): Promise<Outcome> {
  const job = {
    template: row.out_template,
    orderNumber: row.out_order_number,
    customerName: row.out_customer_name,
    totalMinor: row.out_total_minor,
    currency: row.out_currency,
    dispatchDetails: row.out_dispatch_details,
    deliveryKind: row.out_delivery_kind ?? "rider",
    town: row.out_delivery_town ?? null,
    station: row.out_delivery_station ?? null,
  };
  const toOwner = row.out_recipient === "owner";
  const to = toOwner ? settings.ownerPhone : row.out_recipient;
  if (toOwner && !to) return skipped("Owner alert number not set");
  if (!toOwner && !settings.customerChannels.includes(row.out_channel)) return skipped("This channel is not set up");

  try {
    if (row.out_channel === "sms") {
      const text = smsText(job, siteConfig.name, `${siteConfig.url}/track`, siteConfig.contact.address ?? undefined);
      if (!settings.sms || !text) return skipped("SMS is not set up");
      return { result: "sent", messageId: await sendSms(settings.sms, to!, text) };
    }
    const template = whatsappTemplate(job);
    if (!settings.whatsapp || !template) return skipped("WhatsApp is not set up");
    return { result: "sent", messageId: await sendWhatsApp(settings.whatsapp, to!, template) };
  } catch (e) {
    if (e instanceof SendError) return { result: e.retryable ? "retry" : "failed", error: e.message };
    return { result: "retry", error: "Unexpected error while sending" };
  }
}

/**
 * Send whatever is due. Safe to run as often as you like and from several places at once: the
 * database hands each message to one run only, and keeps the record of how it went.
 */
export async function sendDueNotifications(limit = 20): Promise<SendSummary> {
  const summary: SendSummary = { sent: 0, retry: 0, failed: 0, skipped: 0 };
  if (!hasPublicSupabaseEnv()) return summary;

  const db = createAdminClient();
  const { data, error } = await db.rpc("claim_notifications", { p_limit: limit });
  if (error) throw new Error(`claim_notifications failed: ${error.message}`);
  const rows = (data as Claimed[] | null) ?? [];
  const settings = notificationSettings();

  // A few at a time, so one slow provider call doesn't hold up the rest.
  for (let i = 0; i < rows.length; i += 5) {
    await Promise.all(
      rows.slice(i, i + 5).map(async (row) => {
        const outcome = await deliver(row, settings);
        summary[outcome.result] += 1;
        const { error: finishError } = await db.rpc("finish_notification", {
          p_id: row.out_id,
          p_result: outcome.result,
          p_message_id: outcome.messageId ?? null,
          p_error: outcome.error ?? null,
        });
        if (finishError) console.error("finish_notification failed", finishError.message);
      }),
    );
  }
  return summary;
}

/**
 * Send right after the current response, so customers hear quickly. Best effort only: the scheduled
 * run (/api/cron/notifications) is what guarantees delivery and retries.
 */
export function sendNotificationsSoon(): void {
  try {
    after(() =>
      sendDueNotifications().catch((e) => console.error("Sending notifications failed", e instanceof Error ? e.message : e)),
    );
  } catch {
    // Not inside a request (tests, scripts). The scheduled run picks the messages up.
  }
}
