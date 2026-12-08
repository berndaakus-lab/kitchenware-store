import { createHash, timingSafeEqual } from "node:crypto";
import { sendDueNotifications } from "@/lib/notifications/send";
import { expireUnpaidOrders } from "@/lib/orders/expire";

export const maxDuration = 60;

const digest = (value: string) => createHash("sha256").update(value).digest();

/**
 * The scheduled job: cancels abandoned unpaid orders, then sends due messages and retries. Call it every
 * minute (see docs/notifications.md) with "Authorization: Bearer <CRON_SECRET>". Reports counts only.
 */
async function handle(request: Request): Promise<Response> {
  const secret = process.env.CRON_SECRET?.trim();
  if (!secret) return new Response("Not configured", { status: 503 });
  // Hashing first gives equal lengths, so the comparison takes the same time for any guess.
  if (!timingSafeEqual(digest(request.headers.get("authorization") ?? ""), digest(`Bearer ${secret}`))) {
    return new Response("Unauthorised", { status: 401 });
  }
  try {
    const expired = await expireUnpaidOrders();
    return Response.json({ ...(await sendDueNotifications(40)), expired });
  } catch (e) {
    console.error("Scheduled notification run failed", e instanceof Error ? e.message : e);
    return new Response("Failed", { status: 500 });
  }
}

export const GET = handle;
export const POST = handle;
