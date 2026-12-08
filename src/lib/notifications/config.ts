import { siteConfig } from "@/config/site";
import { normalizePhone } from "@/lib/phone";

export type Channel = "sms" | "whatsapp";

export type NotificationSettings = {
  sms: { apiKey: string; sender: string; sandbox: boolean } | null;
  whatsapp: { token: string; phoneNumberId: string; language: string } | null;
  /** Channels used for customers. NOTIFY_CHANNELS can narrow them, for example to save on SMS. */
  customerChannels: Channel[];
  ownerPhone: string | null;
};

/** Read from the environment each time. A channel without its keys is simply off; nothing breaks. */
export function notificationSettings(env: Record<string, string | undefined> = process.env): NotificationSettings {
  const value = (name: string) => env[name]?.trim() || null;

  const apiKey = value("ARKESEL_API_KEY");
  const sender = value("SMS_SENDER_ID");
  const sms = apiKey && sender ? { apiKey, sender, sandbox: value("ARKESEL_SANDBOX") === "1" } : null;

  const token = value("WHATSAPP_ACCESS_TOKEN");
  const phoneNumberId = value("WHATSAPP_PHONE_NUMBER_ID");
  const whatsapp = token && phoneNumberId ? { token, phoneNumberId, language: value("WHATSAPP_TEMPLATE_LANGUAGE") ?? "en" } : null;

  const wanted = value("NOTIFY_CHANNELS")?.toLowerCase().split(",").map((c) => c.trim());
  const customerChannels = ([sms && "sms", whatsapp && "whatsapp"].filter(Boolean) as Channel[]).filter(
    (c) => !wanted || wanted.includes(c),
  );

  const owner = value("OWNER_ALERT_PHONE");
  return { sms, whatsapp, customerChannels, ownerPhone: owner ? normalizePhone(owner, siteConfig.phoneCallingCode) : null };
}
