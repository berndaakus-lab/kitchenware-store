import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

vi.mock("server-only", () => ({}));
vi.mock("@/lib/env", () => ({ hasPublicSupabaseEnv: () => true }));

let claimed: Record<string, unknown>[] = [];
const finished: Record<string, unknown>[] = [];
vi.mock("@/lib/supabase/admin", () => ({
  createAdminClient: () => ({
    rpc: async (name: string, args: Record<string, unknown>) => {
      if (name === "claim_notifications") return { data: claimed, error: null };
      if (name === "expire_unpaid_orders") return { data: 2, error: null };
      finished.push(args);
      return { data: null, error: null };
    },
  }),
}));

import { GET } from "@/app/api/cron/notifications/route";
import { notificationSettings } from "./config";
import { smsText, whatsappTemplate, type Job } from "./messages";
import { sendDueNotifications } from "./send";

const job: Job = {
  template: "dispatched",
  orderNumber: "KW-001001",
  customerName: "Ama Mensah",
  totalMinor: 124500,
  currency: "GHS",
  dispatchDetails: "Rider: Kwame’s bike –\n024 000 0000. Pay GH₵20 on arrival",
};
const row = (over: Record<string, unknown> = {}) => ({
  out_id: "n1",
  out_channel: "sms",
  out_template: "payment_confirmed",
  out_recipient: "+233241234567",
  out_order_number: "KW-001001",
  out_customer_name: "Ama Mensah",
  out_total_minor: 24500,
  out_currency: "GHS",
  out_dispatch_details: null,
  ...over,
});
const reply = (status: number, body: unknown) => new Response(JSON.stringify(body), { status });
const fetchMock = vi.fn<(url: string, init: RequestInit) => Promise<Response>>();

beforeEach(() => {
  claimed = [];
  finished.length = 0;
  fetchMock.mockReset();
  vi.stubGlobal("fetch", fetchMock);
  vi.stubEnv("ARKESEL_API_KEY", "key");
  vi.stubEnv("SMS_SENDER_ID", "KitchenGH");
  vi.stubEnv("WHATSAPP_ACCESS_TOKEN", "token");
  vi.stubEnv("WHATSAPP_PHONE_NUMBER_ID", "123");
  vi.stubEnv("OWNER_ALERT_PHONE", "024 999 9999");
});
afterEach(() => {
  vi.unstubAllEnvs();
  vi.unstubAllGlobals();
});

describe("message text", () => {
  it("keeps SMS in the cheap alphabet and on one line", () => {
    const text = smsText(job, "Kitchenware Store")!;
    expect(text).toBe("Kitchenware Store: order KW-001001 is on its way. Rider: Kwame's bike - 024 000 0000. Pay GHS 20 on arrival");
    expect(smsText({ ...job, template: "payment_confirmed" }, "Shop")).toContain("GHS 1,245.00");
    expect(smsText(job, "Shop", "https://shop.example/track")).toMatch(/on arrival Track it: https:\/\/shop\.example\/track$/);
    expect(smsText({ ...job, template: "delivered" }, "Shop", "https://shop.example/track")).not.toContain("Track");
  });

  it("tells station and pick-up customers what happens next", () => {
    const bus = { ...job, deliveryKind: "station" as const, town: "Kumasi", station: "VIP", dispatchDetails: "Bus GT 1234-20" };
    expect(smsText(bus, "Shop", "https://shop.example/track")).toBe(
      "Shop: order KW-001001 has been sent by VIP to Kumasi. Bus GT 1234-20 Pay the fare when you collect. Track it: https://shop.example/track",
    );
    expect(smsText({ ...bus, template: "payment_confirmed" }, "Shop")).toMatch(/We'll send it by VIP to Kumasi\.$/);
    expect(whatsappTemplate(bus)?.params[2]).toBe("It has been sent by VIP to Kumasi. Bus GT 1234-20 Pay the fare when you collect.");

    const pickup = { ...job, deliveryKind: "pickup" as const, dispatchDetails: null };
    expect(smsText(pickup, "Shop", "https://shop.example/track", "5 Oxford St, Osu")).toBe("Shop: order KW-001001 is ready to collect at 5 Oxford St, Osu.");
    expect(smsText(pickup, "Shop")).toBe("Shop: order KW-001001 is ready to collect at our shop.");
    expect(smsText({ ...pickup, template: "delivered" }, "Shop")).toContain("has been collected");
    expect(whatsappTemplate(pickup)?.params[2]).toBe("It is ready for you to collect at our shop.");
  });

  it("never gives WhatsApp an empty or multi-line value", () => {
    expect(whatsappTemplate({ ...job, dispatchDetails: null })!.params[2]).toMatch(/call you/);
    expect(whatsappTemplate(job)!.params.some((p) => /\n/.test(p))).toBe(false);
  });
});

describe("settings", () => {
  it("turns a channel off when its keys are missing, and lets the owner narrow channels", () => {
    expect(notificationSettings({}).customerChannels).toEqual([]);
    expect(notificationSettings({ ARKESEL_API_KEY: "k" }).sms).toBeNull();
    const both = { ARKESEL_API_KEY: "k", SMS_SENDER_ID: "S", WHATSAPP_ACCESS_TOKEN: "t", WHATSAPP_PHONE_NUMBER_ID: "1" };
    expect(notificationSettings(both).customerChannels).toEqual(["sms", "whatsapp"]);
    expect(notificationSettings({ ...both, NOTIFY_CHANNELS: "whatsapp" }).customerChannels).toEqual(["whatsapp"]);
  });
});

describe("sending", () => {
  it("sends SMS through Arkesel and records the id", async () => {
    claimed = [row()];
    fetchMock.mockResolvedValue(reply(200, { status: "success", data: [{ recipient: "233241234567", id: "sms-9" }] }));
    expect(await sendDueNotifications()).toMatchObject({ sent: 1 });

    const [url, init] = fetchMock.mock.calls[0];
    expect(url).toBe("https://sms.arkesel.com/api/v2/sms/send");
    expect((init.headers as Record<string, string>)["api-key"]).toBe("key");
    expect(JSON.parse(init.body as string)).toMatchObject({ sender: "KitchenGH", recipients: ["233241234567"] });
    expect(finished[0]).toMatchObject({ p_id: "n1", p_result: "sent", p_message_id: "sms-9" });
  });

  it("sends WhatsApp as an approved template", async () => {
    claimed = [row({ out_channel: "whatsapp" })];
    fetchMock.mockResolvedValue(reply(200, { messages: [{ id: "wamid.1" }] }));
    await sendDueNotifications();

    const [url, init] = fetchMock.mock.calls[0];
    expect(url).toBe("https://graph.facebook.com/v27.0/123/messages");
    expect(JSON.parse(init.body as string)).toMatchObject({
      to: "233241234567",
      type: "template",
      template: { name: "payment_confirmed", language: { code: "en" } },
    });
    expect(finished[0]).toMatchObject({ p_result: "sent", p_message_id: "wamid.1" });
  });

  it.each([
    ["the balance is empty", 402, { status: "error", message: "Insufficient balance" }, "retry"],
    ["the provider is down", 500, null, "retry"],
    ["the request is wrong", 422, { status: "error", message: "Bad recipient 233241234567" }, "failed"],
    ["the number is invalid", 200, { status: "success", data: [{ "invalid numbers": ["233241234567"] }] }, "failed"],
  ])("marks the outcome when %s, without storing the number", async (_why, status, body, result) => {
    claimed = [row()];
    fetchMock.mockResolvedValue(reply(status as number, body));
    await sendDueNotifications();
    expect(finished[0]).toMatchObject({ p_result: result });
    expect(String(finished[0].p_error)).not.toContain("233241234567");
  });

  it("retries when the network fails", async () => {
    claimed = [row()];
    fetchMock.mockRejectedValue(new TypeError("fetch failed"));
    await sendDueNotifications();
    expect(finished[0]).toMatchObject({ p_result: "retry" });
  });

  it("sends owner alerts to the owner's number", async () => {
    claimed = [row({ out_template: "owner_new_order", out_recipient: "owner" })];
    fetchMock.mockResolvedValue(reply(200, { status: "success", data: [{ id: "x" }] }));
    await sendDueNotifications();
    expect(JSON.parse(fetchMock.mock.calls[0][1].body as string).recipients).toEqual(["233249999999"]);
  });

  it("calls nobody when a channel isn't set up", async () => {
    vi.stubEnv("ARKESEL_API_KEY", "");
    claimed = [row()];
    expect(await sendDueNotifications()).toMatchObject({ skipped: 1 });
    expect(fetchMock).not.toHaveBeenCalled();
  });
});

describe("scheduled run", () => {
  const call = (authorization?: string) =>
    GET(new Request("http://shop.test/api/cron/notifications", { headers: authorization ? { authorization } : {} }));

  it("refuses to run without the right secret", async () => {
    vi.stubEnv("CRON_SECRET", "");
    expect((await call("Bearer ")).status).toBe(503);
    vi.stubEnv("CRON_SECRET", "s3cret");
    expect((await call()).status).toBe(401);
    expect((await call("Bearer wrong")).status).toBe(401);
  });

  it("returns counts only", async () => {
    vi.stubEnv("CRON_SECRET", "s3cret");
    const response = await call("Bearer s3cret");
    expect(await response.json()).toEqual({ sent: 0, retry: 0, failed: 0, skipped: 0, expired: 2 });
  });
});
