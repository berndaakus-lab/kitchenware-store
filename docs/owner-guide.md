# Running your shop

Go to `your-domain/admin` and sign in. It works on a phone.

## Every day

1. Open **Overview**. Deal with **Need your attention** first, then **Paid, waiting to be prepared**.
2. Open an order and tap the next step:
   - **Start preparing**
   - **Mark as sent out**: first write the delivery details (rider, their number, the delivery fee to pay). The customer sees this.
   - **Mark as delivered**
3. Check **Out of stock** and **Running low**.

You can't mark an order as paid yourself, with one exception: when Paystack reported a different amount from the order total, the order shows a **Mark as paid** button. Use it only after you have checked in your Paystack dashboard that the customer really paid. You must write what you checked, and it is kept in the order's history.

Orders nobody pays for are cancelled automatically after three days.

## "Needs attention"

It means money and the order don't match, or stock ran out after payment. Read the note on the order and check the payment in your Paystack dashboard before doing anything.

| What happened | What to do |
|---|---|
| Paid, but not enough stock | Restock and send it, or contact the customer and refund |
| Paid twice | Refund one payment in Paystack |
| Wrong amount or currency | Check Paystack. If the customer really paid, use **Mark as paid** on the order and say what you checked. If not, contact the customer; refund in Paystack and cancel the order |
| Paid after the order was cancelled | Refund in Paystack, or contact the customer and arrange a new order |

When it's sorted, tick **I've dealt with this** and save.

## Cancelling and refunding

- The shop never sends money by itself. **Refund in Paystack first**, then use **Record a refund** on the order.
- For a paid order give a reason, and leave **Put the items back in stock** ticked only if you still have them.

## Products

- **Products > Add product.** Fill in the name and price, add photos, and set Status to **Live** when it should appear. The first photo is the main one.
- Use clear, square-ish photos on a plain background.
- **Archive** hides a product and keeps past orders intact. A product that has been ordered can't be deleted.
- **Inventory > Adjust stock** when goods arrive, break or are sold elsewhere.
- **Categories** group products in the shop menu.

Changes appear in the shop within a few moments.

## Homepage and delivery

- **Homepage** changes the top of the homepage: the headline, the text under it, the main photo and up to two buttons. Leave a box empty and the shop uses its standard wording. **Collections** are photo tiles that lead to a category or page. With none, the homepage lists your categories. Press **Save homepage**; the shop updates straight away.
- Describe every photo you add in a few words. It is read aloud to people who can't see it and helps search engines.
- **Delivery** is the list of choices customers see at checkout. A fee of 0 means nothing is charged on the site and you arrange delivery with the customer, which is how the shop works now. Hide an option instead of deleting it if you might use it again. Past orders always keep the name and fee they had.

## Customers and messages

- **Customers** lists everyone who has ordered, grouped by phone number, with their order history.
- Order pages have **Call** and **WhatsApp** buttons, and show which messages were sent or failed.
- If a customer asks for messages to stop, use **Stop messages to this number**.
- A private note on an order is only for you.

## Looking after the account

- Use a long password that you use nowhere else, and don't share the admin login. Add each helper as their own admin (docs/setup.md).
- Turn on two-factor sign-in for your Supabase, Vercel, Paystack, GitHub and email accounts. Anyone who gets into those gets into the shop.
- Customer details are private. Don't copy them anywhere you don't need to.

## When something is wrong

| Problem | First check |
|---|---|
| Customer paid but the order still says awaiting payment | The payment in Paystack. Then Paystack's webhook log |
| No messages arriving | The message list on the order; your SMS balance |
| Customer didn't get the confirmation email | Their spam folder; your email sender's log |
| Site down | Your uptime alert, then Vercel and Supabase status pages |

To change the shop name, contact details or legal pages, see [launch.md](launch.md) or ask your developer.
