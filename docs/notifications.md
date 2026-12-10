# Order messages (SMS and WhatsApp)

## What gets sent

| When | To the customer (SMS and WhatsApp) | To you (SMS) |
|---|---|---|
| Order placed, still unpaid after 15 minutes | Unpaid order reminder | |
| Payment confirmed | Payment received | New paid order |
| Marked "being prepared" | Being prepared | |
| Marked "sent out" | On its way, with your delivery details | |
| Marked "delivered" | Delivered | |
| A payment needs checking | | Needs attention |

- Each message is sent at most once per order and channel.
- Customers get nothing if they untick the box at checkout or press "Stop messages" on their order page. A stop applies to that phone number for all orders, and only you can turn it back on (admin order page).
- Cancelled and refunded orders send nothing more to the customer.
- Unpaid-order reminders are limited to 3 per phone number a day, because anyone can type any number into a checkout.
- A failed send is retried after 1, 5, 30 and 120 minutes, then marked failed. Every attempt's result shows on the admin order page. "Sent" means the provider accepted it, not that the phone received it.
- In a rare case (the server stops just after the provider accepts a message) the same message can go twice.

Both channels cost money per message. To use only one for customers, set `NOTIFY_CHANNELS=sms` or `NOTIFY_CHANNELS=whatsapp`.

## 1. SMS (Arkesel)

1. Create an Arkesel account and register your sender name (11 characters at most) for Ghana.
2. Set `ARKESEL_API_KEY` and `SMS_SENDER_ID`. Set `OWNER_ALERT_PHONE` to your own number.
3. To try it without sending or paying, set `ARKESEL_SANDBOX=1`. Remove it in production.

## 2. WhatsApp (Meta Cloud API)

1. In Meta's developer dashboard, add WhatsApp to a business app and add your sending number. Meta may ask you to verify the business.
2. Create a permanent access token with permission to send messages. Set `WHATSAPP_ACCESS_TOKEN` and `WHATSAPP_PHONE_NUMBER_ID`.
3. Create these five templates, category **Utility**, language English, with exactly these names and variable order. Change the shop name if yours differs. Messages cannot be sent until Meta approves them.

| Name | Body |
|---|---|
| `order_received` | Hi {{1}}, Efuabless Pot & Pan saved your order {{2}} ({{3}}) but it isn't paid yet. Open your order link to pay, or contact us. |
| `payment_confirmed` | Hi {{1}}, Efuabless Pot & Pan received {{2}} for order {{3}}. Thank you, we'll start preparing it. |
| `order_processing` | Hi {{1}}, your Efuabless Pot & Pan order {{2}} is being prepared. |
| `order_dispatched` | Hi {{1}}, your Efuabless Pot & Pan order {{2}} is on its way. {{3}} Thank you for your order. |
| `order_delivered` | Hi {{1}}, your Efuabless Pot & Pan order {{2}} has been delivered. Thank you for shopping with us. |

The SMS for `order_dispatched` ends with a link to the "Track your order" page (`YOUR-DOMAIN/track`). WhatsApp only sends approved wording, so its message has no link unless you change the template. If you want one, submit this wording instead (you can type your own domain in, since it never changes): *Hi {{1}}, your Efuabless Pot & Pan order {{2}} is on its way. {{3}} Track it at YOUR-DOMAIN/track. Thank you for your order.*

Orders sent by station or picked up at the shop use the same templates. The SMS says "has been sent by VIP to Kumasi ... Pay the fare when you collect" or "is ready to collect at [shop address]". On WhatsApp, `order_dispatched` keeps its approved wording and {{3}} explains: "It has been sent by VIP to Kumasi..." or "It is ready for you to collect at our shop." Set `NEXT_PUBLIC_CONTACT_ADDRESS` so pick-up messages and checkout show where to come.

If your templates use another language code (for example `en_US`), set `WHATSAPP_TEMPLATE_LANGUAGE` to match.

## 3. The scheduled run (required)

Messages are sent right after a payment or a status change, but the unpaid reminder, all retries and the cancelling of orders left unpaid for three days need something to call the site every minute. Set `CRON_SECRET` to a long random string, then run this in the Supabase SQL editor with your address and the same secret:

```sql
create extension if not exists pg_cron;
create extension if not exists pg_net;

select cron.schedule('send-order-messages', '* * * * *', $$
  select net.http_post(
    url := 'https://YOUR-DOMAIN/api/cron/notifications',
    headers := jsonb_build_object('Authorization', 'Bearer YOUR-CRON-SECRET'),
    timeout_milliseconds := 60000
  );
$$);
```

The secret is stored with the job, where database administrators can read it. Vercel's own scheduler is not used because on the free plan it runs only once a day.

To check it is working: `select status, count(*) from public.notifications group by status;`
