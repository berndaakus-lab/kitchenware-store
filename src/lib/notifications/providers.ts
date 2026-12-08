import type { NotificationSettings } from "./config";

/** retryable: worth trying again later (outage, empty balance, bad key), as opposed to never (bad number). */
export class SendError extends Error {
  constructor(message: string, readonly retryable: boolean) {
    // Provider messages can quote the customer's number; keep it out of logs and the database.
    super(message.replace(/\+?\d{9,}/g, "[number]"));
    this.name = "SendError";
  }
}

const digits = (phone: string) => phone.replace(/\D/g, "");

async function post(url: string, headers: Record<string, string>, body: unknown) {
  let response: Response;
  try {
    response = await fetch(url, {
      method: "POST",
      headers: { "content-type": "application/json", ...headers },
      body: JSON.stringify(body),
      cache: "no-store",
      signal: AbortSignal.timeout(10_000),
    });
  } catch {
    throw new SendError("Could not reach the provider", true);
  }
  const json = (await response.json().catch(() => null)) as Record<string, unknown> | null;
  return { response, json };
}

/** Arkesel SMS API v2. Returns the provider's message id. */
export async function sendSms(config: NonNullable<NotificationSettings["sms"]>, to: string, message: string): Promise<string | null> {
  const { response, json } = await post(
    "https://sms.arkesel.com/api/v2/sms/send",
    { "api-key": config.apiKey },
    { sender: config.sender, message, recipients: [digits(to)], ...(config.sandbox ? { sandbox: true } : {}) },
  );
  if (!response.ok || json?.status !== "success") {
    // 422 means the request itself is wrong, so sending it again would fail the same way.
    throw new SendError(`Arkesel ${response.status}: ${String(json?.message ?? "no details")}`, response.status !== 422);
  }
  const rows = Array.isArray(json.data) ? (json.data as Record<string, unknown>[]) : [];
  if (rows.some((r) => "invalid numbers" in r) && !rows.some((r) => r.id)) {
    throw new SendError("Arkesel: invalid phone number", false);
  }
  const id = rows.find((r) => r.id)?.id;
  return typeof id === "string" ? id : null;
}

const GRAPH_VERSION = "v27.0";

/** WhatsApp Cloud API, approved template with positional body values. Returns the message id. */
export async function sendWhatsApp(
  config: NonNullable<NotificationSettings["whatsapp"]>,
  to: string,
  template: { name: string; params: string[] },
): Promise<string | null> {
  const { response, json } = await post(
    `https://graph.facebook.com/${GRAPH_VERSION}/${config.phoneNumberId}/messages`,
    { authorization: `Bearer ${config.token}` },
    {
      messaging_product: "whatsapp",
      to: digits(to),
      type: "template",
      template: {
        name: template.name,
        language: { code: config.language },
        components: [{ type: "body", parameters: template.params.map((text) => ({ type: "text", text })) }],
      },
    },
  );
  if (!response.ok) {
    const detail = (json?.error as { message?: unknown } | undefined)?.message;
    const retryable = response.status >= 500 || [401, 403, 429].includes(response.status);
    throw new SendError(`WhatsApp ${response.status}: ${String(detail ?? "no details")}`, retryable);
  }
  const id = (json?.messages as { id?: unknown }[] | undefined)?.[0]?.id;
  return typeof id === "string" ? id : null;
}
