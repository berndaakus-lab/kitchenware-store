import { createHmac } from "node:crypto";
import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
import { createDb, type Db } from "../../../tests/db/harness";

vi.mock("server-only", () => ({}));
vi.mock("next/navigation", () => ({
  redirect: (url: string) => {
    throw Object.assign(new Error(`REDIRECT ${url}`), { digest: "NEXT_REDIRECT;replace;" + url });
  },
}));
const revalidateTag = vi.fn();
vi.mock("next/cache", () => ({ revalidateTag: (...a: unknown[]) => revalidateTag(...a) }));
vi.mock("@/lib/env", () => ({ hasPublicSupabaseEnv: () => true }));

let db: Db;

type Err = { code?: string; message: string };

/** The service-role client, backed by the real payment functions in an in-process database. */
vi.mock("@/lib/supabase/admin", () => ({
  createAdminClient: () => ({
    rpc: async (name: string, args: Record<string, unknown>) => {
      const keys = Object.keys(args);
      const params = keys.map((k) => {
        const v = args[k];
        return v !== null && typeof v === "object" ? JSON.stringify(v) : v;
      });
      try {
        const res = await db.query<Record<string, unknown>>(
          `select * from public.${name}(${keys.map((k, i) => `${k} => $${i + 1}`).join(", ")})`,
          params,
        );
        const scalar = res.fields.length === 1 && res.fields[0].name === name;
        return { data: scalar ? res.rows[0][name] : res.rows, error: null };
      } catch (e) {
        const err = e as Error & { detail?: string; hint?: string };
        return { data: null, error: { message: err.message, details: err.detail, hint: err.hint } };
      }
    },
    from: (table: string) => {
      const filters: [string, unknown][] = [];
      const where = () => filters.map(([c], i) => `${c} = $${i + 1}`).join(" and ");
      const builder = {
        insert: async (row: Record<string, unknown>) => {
          try {
            await db.query(
              `insert into public.${table} (provider, event_key, event_type, payload) values ($1, $2, $3, $4::jsonb)`,
              [row.provider, row.event_key, row.event_type, JSON.stringify(row.payload)],
            );
            return { error: null };
          } catch (e) {
            return { error: { code: (e as { code?: string }).code, message: (e as Error).message } as Err };
          }
        },
        select: () => builder,
        eq: (col: string, val: unknown) => {
          filters.push([col, val]);
          return builder;
        },
        maybeSingle: async () => {
          const res = await db.query(`select * from public.${table} where ${where()}`, filters.map(([, v]) => v));
          return { data: res.rows[0] ?? null, error: null };
        },
        update: (vals: Record<string, unknown>) => ({
          eq: (c1: string, v1: unknown) => ({
            eq: async (c2: string, v2: unknown) => {
              await db.query(`update public.${table} set processed_at = $1 where ${c1} = $2 and ${c2} = $3`, [vals.processed_at, v1, v2]);
              return { error: null };
            },
          }),
        }),
      };
      return builder;
    },
  }),
}));

import { checkMomoPayment, startMomoPayment, startPayment, submitMomoCode, verifyPayment } from "@/app/actions/payment";
import { POST as webhook } from "@/app/api/paystack/webhook/route";
import { idlePayState } from "@/lib/payments/state";
import { hashToken } from "@/lib/orders/access";

const SECRET = "sk_test_secret";
const TOKEN = "T".repeat(43);
const TOKEN_B = "U".repeat(43);

let panId: string;
let panStockAtStart = 0;
let zoneId: string;

async function placeOrder(opts: { quantity?: number; email?: string | null; token?: string } = {}) {
  const res = await db.query<{ out_id: string; out_order_number: string; out_total_minor: number }>(
    `select * from public.create_order($1::jsonb, $2, 'Ada Obi', '+2348012345678', $3, '12 Marina Road', null, $4)`,
    [JSON.stringify([{ product_id: panId, quantity: opts.quantity ?? 1 }]), zoneId, opts.email === undefined ? "ada@example.com" : opts.email, hashToken(opts.token ?? TOKEN)],
  );
  const r = res.rows[0];
  return { id: r.out_id, number: r.out_order_number, total: r.out_total_minor };
}

const orderRow = async (id: string) =>
  (await db.query<{ status: string; payment_status: string; needs_attention: boolean }>(
    `select status, payment_status, needs_attention from public.orders where id = $1`,
    [id],
  )).rows[0];
const panStock = async () =>
  (await db.query<{ stock_quantity: number }>(`select stock_quantity from public.products where id = $1`, [panId])).rows[0].stock_quantity;
const paymentsFor = async (orderId: string) =>
  (await db.query<{ reference: string; status: string; amount_minor: number }>(
    `select reference, status, amount_minor from public.payments where order_id = $1 order by created_at, reference`,
    [orderId],
  )).rows;

// --- Paystack stand-in ------------------------------------------------------------------------
type Call = { url: string; method: string; body: Record<string, unknown> | null };
let calls: Call[] = [];
let verifyData: Record<string, unknown> | ((ref: string) => Record<string, unknown>) = {};
let initFails = false;
let unknownRefs = new Set<string>();
// Mobile Money charges
let chargeData: Record<string, unknown> = {};
let chargeRefusal: string | null = null;
let chargeDrops = 0; // how many /charge calls fail to reach Paystack
let otpRefusal: string | null = null;

function fakePaystack() {
  vi.stubGlobal(
    "fetch",
    vi.fn(async (url: string, init?: RequestInit) => {
      const body = init?.body ? (JSON.parse(String(init.body)) as Record<string, unknown>) : null;
      calls.push({ url, method: init?.method ?? "GET", body });
      const json = (data: unknown, status = 200) =>
        new Response(JSON.stringify(data), { status, headers: { "content-type": "application/json" } });

      if (url.endsWith("/transaction/initialize")) {
        if (initFails) return json({ status: false, message: "Invalid key" }, 401);
        return json({ status: true, data: { authorization_url: `https://checkout.paystack.com/${body?.reference}`, reference: body?.reference } });
      }
      if (url.endsWith("/charge/submit_otp")) {
        if (otpRefusal) return json({ status: false, message: otpRefusal }, 400);
        return json({ status: true, data: { reference: body?.reference, status: "pay_offline", display_text: "Please complete authorization on your phone" } });
      }
      if (url.endsWith("/charge")) {
        if (chargeDrops > 0) {
          chargeDrops--;
          throw new TypeError("fetch failed");
        }
        if (chargeRefusal) return json({ status: false, message: chargeRefusal }, 400);
        return json({ status: true, data: { reference: body?.reference, status: "pay_offline", ...chargeData } });
      }
      const c = /\/charge\/([^/]+)$/.exec(url);
      if (c) {
        const ref = decodeURIComponent(c[1]);
        if (unknownRefs.has(ref)) return json({ status: false, message: "Charge not found" }, 404);
        return json({ status: true, data: { reference: ref, status: "pay_offline", ...chargeData } });
      }
      const m = /\/transaction\/verify\/(.+)$/.exec(url);
      if (m) {
        const ref = decodeURIComponent(m[1]);
        if (unknownRefs.has(ref)) return json({ status: false, message: "Transaction reference not found" }, 404);
        const data = typeof verifyData === "function" ? verifyData(ref) : verifyData;
        return json({ status: true, data: { reference: ref, ...data } });
      }
      return json({ status: false, message: "unexpected" }, 404);
    }),
  );
}

function pay(orderNumber: string, over: Record<string, string> = {}, token = TOKEN) {
  const f = new FormData();
  f.set("number", orderNumber);
  f.set("token", token);
  for (const [k, v] of Object.entries(over)) f.set(k, v);
  return f;
}

async function start(orderNumber: string, over: Record<string, string> = {}, token = TOKEN) {
  try {
    return { state: await startPayment(idlePayState, pay(orderNumber, over, token)), redirect: null as string | null };
  } catch (e) {
    const m = /^REDIRECT (.*)$/.exec((e as Error).message);
    if (!m) throw e;
    return { state: null, redirect: m[1] };
  }
}

const success = (amount: number, over: Record<string, unknown> = {}) => ({ id: 4001, status: "success", amount, currency: "NGN", gateway_response: "Successful", ...over });

function webhookRequest(payload: unknown, opts: { secret?: string; signature?: string | null } = {}) {
  const raw = typeof payload === "string" ? payload : JSON.stringify(payload);
  const sig = opts.signature === undefined ? createHmac("sha512", opts.secret ?? SECRET).update(raw).digest("hex") : opts.signature;
  return new Request("http://localhost/api/paystack/webhook", {
    method: "POST",
    body: raw,
    headers: sig ? { "x-paystack-signature": sig } : {},
  });
}
const chargeSuccess = (reference: string, amount: number, over: Record<string, unknown> = {}) => ({
  event: "charge.success",
  data: { id: 9001, reference, status: "success", amount, currency: "NGN", gateway_response: "Successful", ...over },
});

beforeAll(async () => {
  db = await createDb({ seed: true });
  panId = (await db.query<{ id: string }>(`select id from public.products where slug = 'sample-frying-pan-28'`)).rows[0].id;
  zoneId = (await db.query<{ id: string }>(`select id from public.delivery_zones limit 1`)).rows[0].id;
  panStockAtStart = (await db.query<{ stock_quantity: number }>(`select stock_quantity from public.products where id = $1`, [panId])).rows[0].stock_quantity;
});
afterAll(async () => {
  await db.close();
});
beforeEach(async () => {
  await db.query(`update public.products set stock_quantity = $2 where id = $1`, [panId, panStockAtStart]);
  await db.query(`delete from public.webhook_events`);
  process.env.PAYSTACK_SECRET_KEY = SECRET;
  calls = [];
  verifyData = {};
  initFails = false;
  unknownRefs = new Set();
  chargeData = {};
  chargeRefusal = null;
  chargeDrops = 0;
  otpRefusal = null;
  revalidateTag.mockClear();
  fakePaystack();
  vi.spyOn(console, "error").mockImplementation(() => {});
});
afterEach(() => {
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
  delete process.env.PAYSTACK_SECRET_KEY;
});

describe("startPayment", () => {
  it("charges the order's total from the database and sends the customer to Paystack", async () => {
    const o = await placeOrder({ quantity: 2 });
    // A tampered form field must change nothing: the amount is never read from the request.
    const r = await start(o.number, { amount: "1", total: "1", amount_minor: "1" });

    expect(r.redirect).toMatch(/^https:\/\/checkout\.paystack\.com\/KW-\d{6}-[0-9a-f]{12}$/);
    const init = calls.find((c) => c.url.endsWith("/transaction/initialize"))!;
    expect(init.body).toMatchObject({ amount: o.total, currency: "NGN", email: "ada@example.com" });
    expect(String(init.body!.callback_url)).toBe(`http://localhost:3000/orders/${o.number}?t=${TOKEN}&payment=return`);

    const p = await paymentsFor(o.id);
    expect(p).toHaveLength(1);
    expect(p[0]).toMatchObject({ status: "pending", amount_minor: o.total });
  });

  it("uses a placeholder address for guests who gave only a phone number", async () => {
    const o = await placeOrder({ email: null });
    await start(o.number);
    const init = calls.find((c) => c.url.endsWith("/transaction/initialize"))!;
    expect(init.body!.email).toBe(`${o.number.toLowerCase()}@example.com`);
  });

  it("closes the earlier attempt when the customer starts again", async () => {
    const o = await placeOrder();
    await start(o.number);
    await start(o.number);
    const statuses = (await paymentsFor(o.id)).map((p) => p.status).sort();
    expect(statuses).toEqual(["abandoned", "pending"]);
  });

  it("refuses a wrong token and never creates a payment", async () => {
    const o = await placeOrder();
    const r = await start(o.number, {}, TOKEN_B);
    expect(r.state).toMatchObject({ status: "error", message: "We couldn't find that order." });
    expect(await paymentsFor(o.id)).toHaveLength(0);
    expect(calls).toHaveLength(0);
  });

  it("sends an order that is already paid back to its page instead of charging again", async () => {
    const o = await placeOrder();
    const first = await start(o.number);
    const ref = first.redirect!.split("/").pop()!;
    await webhook(webhookRequest(chargeSuccess(ref, o.total)));

    calls = [];
    const again = await start(o.number);
    expect(again.redirect).toBe(`/orders/${o.number}?t=${TOKEN}`);
    expect(calls).toHaveLength(0);
    expect(await paymentsFor(o.id)).toHaveLength(1);
  });

  it("won't send a customer to pay for stock that sold out after they ordered", async () => {
    const o = await placeOrder({ quantity: 3 });
    await db.query(`update public.products set stock_quantity = 2 where id = $1`, [panId]);

    const r = await start(o.number);
    expect(r.redirect).toBeNull();
    expect(r.state?.status).toBe("error");
    expect(r.state?.message).toMatch(/only have 2 of .* left/);
    expect(r.state?.message).toContain("Nothing has been charged");
    expect(await paymentsFor(o.id)).toHaveLength(0);
    expect(calls).toHaveLength(0); // Paystack was never contacted

    await db.query(`update public.products set stock_quantity = 0 where id = $1`, [panId]);
    expect((await start(o.number)).state?.message).toMatch(/no longer available|only have 0|sold/i);
  });

  it("reports a Paystack failure calmly and closes the attempt", async () => {
    const o = await placeOrder();
    initFails = true;
    const r = await start(o.number);
    expect(r.state).toMatchObject({ status: "error" });
    expect(r.state?.message).toContain("Nothing has been charged");
    expect((await paymentsFor(o.id))[0].status).toBe("failed");
    expect((await orderRow(o.id)).payment_status).toBe("unpaid");
  });

  it("says so when payments aren't configured", async () => {
    delete process.env.PAYSTACK_SECRET_KEY;
    const o = await placeOrder();
    const r = await start(o.number);
    expect(r.state?.message).toMatch(/isn't available/);
    expect(await paymentsFor(o.id)).toHaveLength(0);
  });
});

describe("verifyPayment (return from Paystack)", () => {
  it("confirms a successful payment once, and is safe to call again", async () => {
    const o = await placeOrder({ quantity: 2 });
    const before = await panStock();
    await start(o.number);
    verifyData = success(o.total);

    expect(await verifyPayment(o.number, TOKEN)).toBe("paid");
    expect(await orderRow(o.id)).toMatchObject({ status: "paid", payment_status: "paid", needs_attention: false });
    expect(await panStock()).toBe(before - 2);
    expect(revalidateTag).toHaveBeenCalledWith("catalogue", { expire: 0 });

    revalidateTag.mockClear();
    // Nothing left waiting once it is paid.
    expect(await verifyPayment(o.number, TOKEN)).toBe("unavailable");
    expect(await panStock()).toBe(before - 2);
    expect(revalidateTag).not.toHaveBeenCalled();
  });

  it("records a failed attempt so the customer can try again", async () => {
    const o = await placeOrder();
    await start(o.number);
    verifyData = { status: "failed", amount: o.total, currency: "NGN", gateway_response: "Declined" };

    expect(await verifyPayment(o.number, TOKEN)).toBe("failed");
    expect((await paymentsFor(o.id))[0].status).toBe("failed");
    expect((await orderRow(o.id)).payment_status).toBe("unpaid");
    // A new attempt is allowed.
    expect((await start(o.number)).redirect).toMatch(/checkout\.paystack\.com/);
  });

  it("still finds the payment when a customer fails one card and succeeds with another on the same checkout", async () => {
    const o = await placeOrder();
    const ref = (await start(o.number)).redirect!.split("/").pop()!;
    verifyData = { status: "failed", amount: o.total, currency: "NGN", gateway_response: "Declined" };
    expect(await verifyPayment(o.number, TOKEN)).toBe("failed");
    expect((await paymentsFor(o.id))[0].status).toBe("failed");

    // The customer retries on Paystack's page and it works; they come back before the webhook does.
    verifyData = success(o.total);
    expect(await verifyPayment(o.number, TOKEN)).toBe("paid");
    expect(await orderRow(o.id)).toMatchObject({ status: "paid", payment_status: "paid", needs_attention: false });
    expect((await paymentsFor(o.id)).find((p) => p.reference === ref)!.status).toBe("success");
  });

  it("ignores an attempt Paystack never heard of and finds the one that was paid", async () => {
    const o = await placeOrder();
    const first = (await start(o.number)).redirect!.split("/").pop()!;
    initFails = true;
    await start(o.number); // second attempt: checkout fails to start, so Paystack has no record of it
    initFails = false;
    const refs = (await paymentsFor(o.id)).map((p) => p.reference);
    unknownRefs = new Set(refs.filter((r) => r !== first));
    verifyData = success(o.total);

    expect(await verifyPayment(o.number, TOKEN)).toBe("paid");
    expect(await orderRow(o.id)).toMatchObject({ payment_status: "paid" });
  });

  it("does not repeat the owner note when an amount mismatch is checked again", async () => {
    const o = await placeOrder();
    await start(o.number);
    verifyData = success(o.total - 500);
    await verifyPayment(o.number, TOKEN);
    await verifyPayment(o.number, TOKEN);
    const note = (await db.query<{ admin_note: string }>(`select admin_note from public.orders where id = $1`, [o.id])).rows[0].admin_note;
    expect(note.match(/does not match/g)).toHaveLength(1);
  });

  it("keeps waiting while Paystack is still working", async () => {
    const o = await placeOrder();
    await start(o.number);
    verifyData = { status: "ongoing", amount: o.total, currency: "NGN" };
    expect(await verifyPayment(o.number, TOKEN)).toBe("pending");
    expect((await orderRow(o.id)).payment_status).toBe("unpaid");
  });

  it("flags an amount that doesn't match and does not mark the order paid", async () => {
    const o = await placeOrder();
    const before = await panStock();
    await start(o.number);
    verifyData = success(o.total - 500);

    expect(await verifyPayment(o.number, TOKEN)).toBe("flagged");
    expect(await orderRow(o.id)).toMatchObject({ status: "pending_payment", payment_status: "unpaid", needs_attention: true });
    expect(await panStock()).toBe(before);
  });

  it("says pending, not paid, when Paystack can't be reached", async () => {
    const o = await placeOrder();
    await start(o.number);
    vi.stubGlobal("fetch", vi.fn(async () => { throw new Error("network down"); }));
    expect(await verifyPayment(o.number, TOKEN)).toBe("pending");
    expect((await orderRow(o.id)).payment_status).toBe("unpaid");
  });

  it("will not check an order with the wrong token", async () => {
    const o = await placeOrder();
    await start(o.number);
    verifyData = success(o.total);
    expect(await verifyPayment(o.number, TOKEN_B)).toBe("unavailable");
    expect((await orderRow(o.id)).payment_status).toBe("unpaid");
  });
});

describe("Mobile Money on the site", () => {
  async function ghsOrder(opts: Parameters<typeof placeOrder>[0] = {}) {
    const o = await placeOrder(opts);
    await db.query(`update public.orders set currency = 'GHS' where id = $1`, [o.id]);
    return o;
  }
  const charges = () => calls.filter((c) => c.url.endsWith("/charge"));
  async function sent(number: string, phone = "024 123 4567", network = "mtn", token = TOKEN) {
    const r = await startMomoPayment(number, token, phone, network);
    if (r.status !== "sent") throw new Error(`expected sent, got ${JSON.stringify(r)}`);
    return r;
  }

  it("sends a prompt for the order's total from the database to the customer's number and network", async () => {
    const o = await ghsOrder({ quantity: 2 });
    const r = await sent(o.number, "+233 24 123 4567", "mtn");

    expect(r.reference).toMatch(/^KW-\d{6}-[0-9a-f]{12}$/);
    expect(r.needsCode).toBe(false);
    expect(charges()).toHaveLength(1);
    expect(charges()[0].body).toMatchObject({
      amount: o.total,
      currency: "GHS",
      reference: r.reference,
      mobile_money: { phone: "0241234567", provider: "mtn" },
      metadata: { order_number: o.number },
    });
    expect(await paymentsFor(o.id)).toEqual([{ reference: r.reference, status: "pending", amount_minor: o.total }]);
  });

  it("checks the number, the network and the order before contacting Paystack", async () => {
    const o = await ghsOrder();
    expect(await startMomoPayment(o.number, TOKEN, "12345", "mtn")).toMatchObject({ status: "error", message: expect.stringMatching(/10-digit/) });
    expect(await startMomoPayment(o.number, TOKEN, "0241234567", "tgo")).toMatchObject({ status: "error", message: expect.stringMatching(/network/) });
    expect(await startMomoPayment(o.number, TOKEN_B, "0241234567", "mtn")).toMatchObject({ status: "error", message: "We couldn't find that order." });
    expect(calls).toHaveLength(0);
    expect(await paymentsFor(o.id)).toHaveLength(0);
  });

  it("won't send a prompt for stock that sold out after the order", async () => {
    const o = await ghsOrder({ quantity: 3 });
    await db.query(`update public.products set stock_quantity = 2 where id = $1`, [panId]);
    const r = await startMomoPayment(o.number, TOKEN, "0241234567", "mtn");
    expect(r).toMatchObject({ status: "error", message: expect.stringMatching(/only have 2 of .* left/) });
    expect(calls).toHaveLength(0);
  });

  it("only charges cedis, and closes the attempt for any other currency", async () => {
    const o = await placeOrder(); // NGN
    const r = await startMomoPayment(o.number, TOKEN, "0241234567", "mtn");
    expect(r).toMatchObject({ status: "error", message: expect.stringMatching(/cedis/) });
    expect(calls).toHaveLength(0);
    expect((await paymentsFor(o.id))[0].status).toBe("failed");
  });

  it("shows Paystack's reason when it refuses, and closes the attempt", async () => {
    const o = await ghsOrder();
    chargeRefusal = "Invalid mobile money number";
    const r = await startMomoPayment(o.number, TOKEN, "0241234567", "mtn");
    expect(r).toMatchObject({ status: "error" });
    expect(r.status === "error" && r.message).toContain("Invalid mobile money number");
    expect(r.status === "error" && r.message).toContain("Nothing has been charged");
    expect((await paymentsFor(o.id))[0].status).toBe("failed");
    expect((await orderRow(o.id)).payment_status).toBe("unpaid");
  });

  it("retries once with the same reference when Paystack can't be reached", async () => {
    const o = await ghsOrder();
    chargeDrops = 1;
    const r = await sent(o.number);
    expect(charges()).toHaveLength(2);
    expect(charges().map((c) => c.body!.reference)).toEqual([r.reference, r.reference]);
    expect((await paymentsFor(o.id)).map((p) => p.status)).toEqual(["pending"]);
  });

  it("keeps the attempt open, not failed, when it still can't tell whether the charge started", async () => {
    const o = await ghsOrder();
    chargeDrops = 2;
    const r = await sent(o.number);
    expect((await paymentsFor(o.id))[0]).toMatchObject({ reference: r.reference, status: "pending" });
  });

  it("asks for the SMS code when Paystack wants one, then sends it", async () => {
    const o = await ghsOrder();
    chargeData = { status: "send_otp", display_text: "Please enter the OTP sent to your phone" };
    const r = await sent(o.number);
    expect(r).toMatchObject({ needsCode: true, message: "Please enter the OTP sent to your phone" });
    expect(await checkMomoPayment(o.number, TOKEN, r.reference, 5)).toMatchObject({ status: "code" });

    expect(await submitMomoCode(o.number, TOKEN, r.reference, "12")).toMatchObject({ status: "error" });
    expect(calls.some((c) => c.url.endsWith("/submit_otp"))).toBe(false);

    otpRefusal = "Invalid OTP";
    expect(await submitMomoCode(o.number, TOKEN, r.reference, "123456")).toMatchObject({ status: "error", message: expect.stringContaining("Invalid OTP") });
    otpRefusal = null;
    expect(await submitMomoCode(o.number, TOKEN, r.reference, "123456")).toEqual({ status: "ok" });
    expect(calls.filter((c) => c.url.endsWith("/submit_otp")).at(-1)!.body).toEqual({ otp: "123456", reference: r.reference });
  });

  it("won't take a code for someone else's payment", async () => {
    const o = await ghsOrder();
    const r = await sent(o.number);
    expect(await submitMomoCode(o.number, TOKEN_B, r.reference, "123456")).toMatchObject({ status: "error" });
    expect(await submitMomoCode(o.number, TOKEN, "KW-000000-aaaaaaaaaaaa", "123456")).toMatchObject({ status: "error" });
    expect(calls.some((c) => c.url.endsWith("/submit_otp"))).toBe(false);
  });

  it("waits while the prompt is on the phone, then confirms the payment once", async () => {
    const o = await ghsOrder();
    const r = await sent(o.number);
    expect(await checkMomoPayment(o.number, TOKEN, r.reference, 10)).toMatchObject({ status: "pending" });

    chargeData = { status: "success" };
    verifyData = success(o.total, { currency: "GHS" });
    expect(await checkMomoPayment(o.number, TOKEN, r.reference, 20)).toEqual({ status: "paid" });
    expect(await orderRow(o.id)).toMatchObject({ status: "paid", payment_status: "paid" });
    expect(await panStock()).toBe(panStockAtStart - 1);

    // Settled: nothing more to wait for, and nothing is applied twice.
    expect(await checkMomoPayment(o.number, TOKEN, r.reference, 25)).toEqual({ status: "unavailable" });
    expect(await panStock()).toBe(panStockAtStart - 1);
  });

  it("doesn't believe an early 'failed' while the customer may still approve", async () => {
    const o = await ghsOrder();
    const r = await sent(o.number);
    chargeData = { status: "failed", gateway_response: "Declined" };
    verifyData = { status: "failed", amount: o.total, currency: "GHS", gateway_response: "Declined" };

    expect(await checkMomoPayment(o.number, TOKEN, r.reference, 30)).toMatchObject({ status: "pending" });
    expect((await paymentsFor(o.id))[0].status).toBe("pending");

    expect(await checkMomoPayment(o.number, TOKEN, r.reference, 125)).toEqual({ status: "failed", message: "Declined" });
    expect((await paymentsFor(o.id))[0].status).toBe("failed");
    expect((await orderRow(o.id)).payment_status).toBe("unpaid");
  });

  it("fails an attempt Paystack never received, after giving it a moment", async () => {
    const o = await ghsOrder();
    chargeDrops = 2;
    const r = await sent(o.number);
    unknownRefs.add(r.reference);
    expect(await checkMomoPayment(o.number, TOKEN, r.reference, 10)).toMatchObject({ status: "pending" });
    expect(await checkMomoPayment(o.number, TOKEN, r.reference, 50)).toMatchObject({ status: "failed" });
    expect((await paymentsFor(o.id))[0].status).toBe("failed");
  });

  it("tells a stranger nothing about someone else's payment", async () => {
    const o = await ghsOrder();
    const r = await sent(o.number);
    calls = [];
    expect(await checkMomoPayment(o.number, TOKEN_B, r.reference, 10)).toEqual({ status: "unavailable" });
    const other = await ghsOrder({ token: TOKEN_B });
    expect(await checkMomoPayment(other.number, TOKEN_B, r.reference, 10)).toEqual({ status: "unavailable" });
    expect(calls.filter((c) => c.url.includes("/charge/"))).toHaveLength(0);
  });

  it("a new prompt closes the earlier one", async () => {
    const o = await ghsOrder();
    await sent(o.number);
    await sent(o.number, "0201234567", "vod");
    expect((await paymentsFor(o.id)).map((p) => p.status).sort()).toEqual(["abandoned", "pending"]);
    expect(charges().at(-1)!.body).toMatchObject({ mobile_money: { phone: "0201234567", provider: "vod" } });
  });
});

describe("Paystack webhook", () => {
  async function pending(quantity = 1) {
    const o = await placeOrder({ quantity });
    const ref = (await start(o.number)).redirect!.split("/").pop()!;
    return { ...o, ref };
  }

  it("rejects a forged signature and changes nothing", async () => {
    const o = await pending();
    const before = await panStock();
    const res = await webhook(webhookRequest(chargeSuccess(o.ref, o.total), { secret: "sk_test_attacker" }));
    expect(res.status).toBe(401);
    expect(await orderRow(o.id)).toMatchObject({ payment_status: "unpaid" });
    expect(await panStock()).toBe(before);
    const events = await db.query(`select 1 from public.webhook_events`);
    expect(events.rows).toHaveLength(0);
  });

  it("rejects a missing or malformed signature", async () => {
    const o = await pending();
    expect((await webhook(webhookRequest(chargeSuccess(o.ref, o.total), { signature: null }))).status).toBe(401);
    expect((await webhook(webhookRequest(chargeSuccess(o.ref, o.total), { signature: "not-hex" }))).status).toBe(401);
    expect((await webhook(webhookRequest(chargeSuccess(o.ref, o.total), { signature: "ab" }))).status).toBe(401);
    expect(await orderRow(o.id)).toMatchObject({ payment_status: "unpaid" });
  });

  it("rejects a body that was changed after signing", async () => {
    const o = await pending();
    const signed = JSON.stringify(chargeSuccess(o.ref, 100));
    const sig = createHmac("sha512", SECRET).update(signed).digest("hex");
    const res = await webhook(webhookRequest(JSON.stringify(chargeSuccess(o.ref, o.total)), { signature: sig }));
    expect(res.status).toBe(401);
  });

  it("confirms a genuine payment: order paid, stock taken, catalogue refreshed", async () => {
    const o = await pending(2);
    const before = await panStock();
    const res = await webhook(webhookRequest(chargeSuccess(o.ref, o.total)));
    expect(res.status).toBe(200);
    expect(await orderRow(o.id)).toMatchObject({ status: "paid", payment_status: "paid", needs_attention: false });
    expect(await panStock()).toBe(before - 2);
    expect(revalidateTag).toHaveBeenCalledWith("catalogue", { expire: 0 });
    const ev = (await db.query<{ processed_at: string | null }>(`select processed_at from public.webhook_events where event_key = 'charge.success:9001'`)).rows;
    expect(ev[0].processed_at).not.toBeNull();
  });

  it("a replayed webhook changes nothing", async () => {
    const o = await pending(2);
    const body = chargeSuccess(o.ref, o.total, { id: 9100 });
    await webhook(webhookRequest(body));
    const stock = await panStock();
    revalidateTag.mockClear();

    const res = await webhook(webhookRequest(body));
    expect(res.status).toBe(200);
    expect(await res.text()).toBe("Already processed");
    expect(await panStock()).toBe(stock);
    expect(revalidateTag).not.toHaveBeenCalled();
    expect((await db.query(`select 1 from public.stock_movements where order_id = $1`, [o.id])).rows).toHaveLength(1);
  });

  it("a new event for an already-paid payment changes nothing either", async () => {
    const o = await pending();
    await webhook(webhookRequest(chargeSuccess(o.ref, o.total, { id: 9200 })));
    const stock = await panStock();
    // Different event id, same payment: only the database's own idempotence stands in the way.
    const res = await webhook(webhookRequest(chargeSuccess(o.ref, o.total, { id: 9201 })));
    expect(res.status).toBe(200);
    expect(await panStock()).toBe(stock);
    expect((await orderRow(o.id)).needs_attention).toBe(false);
  });

  it("finishes an event that was recorded but never processed", async () => {
    const o = await pending();
    const body = chargeSuccess(o.ref, o.total, { id: 9300 });
    await db.query(`insert into public.webhook_events (provider, event_key, event_type, payload) values ('paystack', 'charge.success:9300', 'charge.success', $1::jsonb)`, [JSON.stringify(body)]);

    expect((await webhook(webhookRequest(body))).status).toBe(200);
    expect(await orderRow(o.id)).toMatchObject({ payment_status: "paid" });
  });

  it("flags a payment whose amount doesn't match", async () => {
    const o = await pending();
    const before = await panStock();
    const res = await webhook(webhookRequest(chargeSuccess(o.ref, o.total - 1, { id: 9400 })));
    expect(res.status).toBe(200);
    expect(await orderRow(o.id)).toMatchObject({ status: "pending_payment", payment_status: "unpaid", needs_attention: true });
    expect(await panStock()).toBe(before);
  });

  it("paying twice never double-processes", async () => {
    const o = await placeOrder({ quantity: 1 });
    const first = (await start(o.number)).redirect!.split("/").pop()!;
    const second = (await start(o.number)).redirect!.split("/").pop()!;
    const before = await panStock();

    await webhook(webhookRequest(chargeSuccess(first, o.total, { id: 9500 })));
    await webhook(webhookRequest(chargeSuccess(second, o.total, { id: 9501 })));

    expect(await panStock()).toBe(before - 1);
    expect(await orderRow(o.id)).toMatchObject({ status: "paid", needs_attention: true });
    expect((await db.query(`select 1 from public.stock_movements where order_id = $1`, [o.id])).rows).toHaveLength(1);
  });

  it("acknowledges events it doesn't use", async () => {
    const res = await webhook(webhookRequest({ event: "transfer.success", data: { id: 1, reference: "x" } }));
    expect(res.status).toBe(200);
    expect((await db.query(`select 1 from public.webhook_events where event_type = 'transfer.success'`)).rows).toHaveLength(0);
  });

  it("acknowledges a payment we have no record of, without crashing", async () => {
    const res = await webhook(webhookRequest(chargeSuccess("KW-000000-unknown", 100, { id: 9600 })));
    expect(res.status).toBe(200);
  });

  it("rejects an unparsable body (even when signed)", async () => {
    expect((await webhook(webhookRequest("not json"))).status).toBe(400);
  });

  it("is switched off when no secret is configured", async () => {
    delete process.env.PAYSTACK_SECRET_KEY;
    expect((await webhook(webhookRequest({ event: "charge.success", data: {} }))).status).toBe(503);
  });
});
