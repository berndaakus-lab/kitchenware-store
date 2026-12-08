import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vitest";
import { as, createDb, createOrder, createUser, makeAdmin, type Db } from "./harness";

let db: Db;
let admin: string;
let customer: string;

const PHONE = "+2348012345678"; // the number createOrder uses
const HASH = "a".repeat(64);

type Note = { channel: string; template: string; recipient: string; status: string; attempts: number; last_error: string | null };
type Claimed = { out_id: string; out_channel: string; out_template: string; out_recipient: string; out_order_number: string };

const notes = async (orderId: string, template?: string) =>
  (
    await db.query<Note>(
      `select channel, template, recipient, status, attempts, last_error from public.notifications
        where order_id = $1 and ($2::text is null or template = $2) order by template, channel`,
      [orderId, template ?? null],
    )
  ).rows;
const set = (orderId: string, sql: string) => db.query(`update public.orders set ${sql} where id = $1`, [orderId]);
const pay = (orderId: string) => set(orderId, `status = 'paid', payment_status = 'paid'`);
const claim = () => as(db, "service", () => db.query<Claimed>(`select * from public.claim_notifications(50)`)).then((r) => r.rows);
const finish = (id: string, result: string, error: string | null = null) =>
  as(db, "service", () => db.query(`select public.finish_notification($1, $2, 'msg-1', $3)`, [id, result, error]));
const makeDue = () => db.query(`update public.notifications set scheduled_at = now() where status = 'pending'`);

beforeAll(async () => {
  db = await createDb();
  admin = await createUser(db, "owner@example.com");
  await makeAdmin(db, admin);
  customer = await createUser(db, "ama@example.com");
});
beforeEach(async () => {
  await db.query(`delete from public.orders`);
  await db.query(`delete from public.notification_opt_outs`);
});
afterAll(async () => {
  await db.close();
});

describe("queueing", () => {
  it("queues one message per event and channel as the order moves", async () => {
    const id = await createOrder(db);
    await pay(id);
    await set(id, `status = 'processing'`);
    await set(id, `status = 'dispatched'`);
    await set(id, `status = 'delivered'`);

    const rows = await notes(id);
    const customerRows = rows.filter((r) => r.recipient === PHONE);
    expect(customerRows.map((r) => `${r.template}:${r.channel}`).sort()).toEqual(
      ["delivered", "dispatched", "order_received", "payment_confirmed", "processing"].flatMap((t) => [`${t}:sms`, `${t}:whatsapp`]),
    );
    expect(rows.filter((r) => r.recipient === "owner").map((r) => `${r.template}:${r.channel}`)).toEqual(["owner_new_order:sms"]);
  });

  it("does not queue again when an event is replayed", async () => {
    const id = await createOrder(db);
    await pay(id);
    await set(id, `status = 'pending_payment', payment_status = 'unpaid'`);
    await pay(id);
    await set(id, `admin_note = 'unrelated edit'`);
    expect(await notes(id, "payment_confirmed")).toHaveLength(2);
    expect(await notes(id, "owner_new_order")).toHaveLength(1);
  });

  it("alerts the owner when an order needs attention", async () => {
    const id = await createOrder(db);
    await set(id, `needs_attention = true`);
    expect(await notes(id, "owner_attention")).toMatchObject([{ recipient: "owner", channel: "sms", status: "pending" }]);
  });

  it("caps unpaid-order messages to one number, so checkout can't be used to flood it", async () => {
    const ids = [];
    for (let i = 0; i < 4; i++) ids.push(await createOrder(db));
    expect((await notes(ids[2], "order_received")).map((n) => n.status)).toEqual(["pending", "pending"]);
    expect(await notes(ids[3], "order_received")).toMatchObject([
      { status: "skipped", last_error: "Daily limit for this number" },
      { status: "skipped" },
    ]);
  });
});

describe("claiming", () => {
  it("holds the unpaid-order message back for 15 minutes and drops it once paid", async () => {
    const id = await createOrder(db);
    expect(await claim()).toHaveLength(0);

    await pay(id);
    await makeDue();
    const claimed = await claim();
    expect(claimed.map((c) => c.out_template).sort()).toEqual(["owner_new_order", "payment_confirmed", "payment_confirmed"]);
    expect(await notes(id, "order_received")).toMatchObject([{ status: "skipped", last_error: "Already paid" }, { status: "skipped" }]);
  });

  it("never hands the same message to two runs", async () => {
    await createOrder(db);
    await makeDue();
    expect(await claim()).toHaveLength(2);
    expect(await claim()).toHaveLength(0);
  });

  it.each([
    ["the customer unticked messages at checkout", `notify = false`, "Customer asked for no messages"],
    ["the order was cancelled", `status = 'cancelled'`, "Order cancelled or refunded"],
  ])("sends the customer nothing when %s", async (_why, change, reason) => {
    const id = await createOrder(db);
    await set(id, change);
    await makeDue();
    expect(await claim()).toHaveLength(0);
    expect((await notes(id, "order_received"))[0]).toMatchObject({ status: "skipped", last_error: reason });
  });

  it("honours an opt-out made after the message was queued, but still tells the owner", async () => {
    const id = await createOrder(db);
    await pay(id);
    const { order_number } = (await db.query<{ order_number: string }>(`select order_number from public.orders where id = $1`, [id]))
      .rows[0];
    const stopped = await as(db, "service", () =>
      db.query<{ ok: boolean }>(`select public.stop_order_messages($1, $2) as ok`, [order_number, HASH]),
    );
    expect(stopped.rows[0].ok).toBe(true);
    await makeDue();
    expect((await claim()).map((c) => c.out_recipient)).toEqual(["owner"]);
    expect((await notes(id, "payment_confirmed"))[0].last_error).toBe("Number opted out");
  });

  it("drops messages that have waited too long to still make sense", async () => {
    const id = await createOrder(db);
    await db.query(`update public.notifications set scheduled_at = now() - interval '2 days'`);
    expect(await claim()).toHaveLength(0);
    expect((await notes(id))[0].last_error).toBe("Too old to send");
  });
});

describe("retries and logging", () => {
  it("retries a failure with growing gaps and gives up after five attempts", async () => {
    const id = await createOrder(db);
    await db.query(`delete from public.notifications where channel = 'whatsapp'`);

    const waits: number[] = [];
    for (let attempt = 1; attempt <= 5; attempt++) {
      await makeDue();
      const [job] = await claim();
      await finish(job.out_id, "retry", "Provider unreachable");
      const row = await db.query<{ minutes: number }>(
        `select round(extract(epoch from scheduled_at - now()) / 60)::integer as minutes from public.notifications where id = $1`,
        [job.out_id],
      );
      if (attempt < 5) waits.push(row.rows[0].minutes);
    }
    expect(waits).toEqual([1, 5, 30, 120]);
    expect(await notes(id)).toMatchObject([{ status: "failed", attempts: 5, last_error: "Provider unreachable" }]);
  });

  it("records a successful send with the provider's id, and later reports cannot change it", async () => {
    const id = await createOrder(db);
    await makeDue();
    const [job] = await claim();
    await finish(job.out_id, "sent");
    await finish(job.out_id, "retry", "late duplicate");
    const row = await db.query<{ status: string; provider_message_id: string; sent_at: string | null }>(
      `select status, provider_message_id, sent_at from public.notifications where id = $1`,
      [job.out_id],
    );
    expect(row.rows[0]).toMatchObject({ status: "sent", provider_message_id: "msg-1" });
    expect(row.rows[0].sent_at).not.toBeNull();
    expect(await notes(id)).toHaveLength(2);
  });
});

describe("who may do what", () => {
  it("keeps the queue and opt-out functions away from browsers", async () => {
    for (const who of ["anon", { userId: customer }] as const) {
      for (const call of [`claim_notifications()`, `stop_order_messages('KW-001001', '${HASH}')`]) {
        await expect(as(db, who, () => db.query(`select public.${call}`))).rejects.toThrow(/permission denied/);
      }
    }
    await expect(
      as(db, { userId: customer }, () => db.query(`select public.admin_set_opt_out('${PHONE}', true)`)),
    ).rejects.toThrow(/Not authorised/);
  });

  it("lets only the owner turn messages back on", async () => {
    const asOwner = (on: boolean) =>
      as(db, { userId: admin }, () => db.query(`select public.admin_set_opt_out('${PHONE}', ${on})`));
    const stopped = async () => (await db.query(`select 1 from public.notification_opt_outs`)).rows.length;
    await asOwner(true);
    expect(await stopped()).toBe(1);
    await asOwner(false);
    expect(await stopped()).toBe(0);
  });
});
