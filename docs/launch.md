# Going live

Work through this in order. Nothing here has been done yet: it needs your accounts.

## 0. Decide first

- **Shop description.** The shop name is "Efuabless Pot & Pan" (set in `src/config/site.ts`). Create the WhatsApp templates in `docs/notifications.md` with this name (they carry it in their text), and check `supabase/templates/` and the SMS sender ID.
- **Contact details** (`NEXT_PUBLIC_CONTACT_*`) and a **domain**.
- **How many days** customers have to ask for a return.
- **Paid plans.** Vercel's free Hobby plan is for non-commercial use, so a shop needs a paid Vercel plan. Supabase's free plan has no automatic backups and pauses unused projects; use a paid plan for the live shop.
- **Data protection.** Ghana's Data Protection Act, 2012 (Act 843) has a registration requirement for those who handle personal data. Check with the Data Protection Commission what applies to you.

## 1. Supabase (a new project, just for production)

1. Apply every migration in `supabase/migrations/`, in order (`npx supabase link`, then `npx supabase db push`). **Do not run `seed.sql`.**
2. Add your delivery options after you first sign in as the owner: **Delivery > Add delivery option**, for example Accra delivery, Other towns and Pick up at the shop. Leave the fee at 0 while you quote and collect delivery separately. At least one option must be shown, or nobody can check out.

3. Follow "Customer accounts" in [setup.md](setup.md). **Confirm email must be on**, with your Site URL, redirect URLs and both email templates.
4. **Connect your own email sender (SMTP). This blocks launch:** Supabase's built-in sender allows only a couple of emails an hour, so customers could not confirm accounts or reset passwords.
5. Create your admin account (end of setup.md).

## 2. Vercel

1. Import the GitHub repository.
2. Add the variables from `.env.example` to **Production**. Set them before building: the site's security rules include your Supabase address as it was at build time.
   - Required: `NEXT_PUBLIC_SUPABASE_URL`, `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY`, `SUPABASE_SERVICE_ROLE_KEY`, `NEXT_PUBLIC_SITE_URL`, `PAYSTACK_SECRET_KEY`, `CRON_SECRET`, contact details.
   - Messages: see [notifications.md](notifications.md).
   - Never set `CATALOGUE_FIXTURES` or `ARKESEL_SANDBOX` in production.
3. Add your domain, then make `NEXT_PUBLIC_SITE_URL` match it exactly and redeploy.
4. Use a **separate** Supabase project and Paystack **test** key for Preview deployments, so trying things never touches real orders. (Vercel's preview toolbar is blocked by the site's security rules; that is expected.)

## 3. Paystack

1. Finish Paystack's business verification so you can accept live payments.
2. Production only: set `PAYSTACK_SECRET_KEY` to the `sk_live_` key.
3. Set the **Live Webhook URL** to `https://YOUR-DOMAIN/api/paystack/webhook`.

## 4. The scheduled run (required)

Set it up as described in [notifications.md](notifications.md), section 3, even if you send no messages: the same run cancels orders left unpaid for three days.

## 5. Legal pages and analytics

1. Run the site locally and read `/privacy`, `/terms` and `/returns`. They describe how the site works; they are **not legal advice**. Change anything that isn't true for your business (files in `src/app/(shop)/`), ideally with a lawyer's help.
2. Set `NEXT_PUBLIC_RETURN_DAYS` and `NEXT_PUBLIC_LEGAL_PAGES=1`, then redeploy. The links appear in the footer.
3. Optional page-view counts: enable Web Analytics in the Vercel project, set `NEXT_PUBLIC_ANALYTICS_SCRIPT` to the script path from Vercel's plain HTML setup snippet (it looks like `/<unique-path>/script.js`), and redeploy. Account, order and admin pages are never counted.

### Search (Google)

- The shop sets page titles, descriptions, a sitemap (`/sitemap.xml`), a favicon from the logo, and structured data for products and categories by itself. They all use `NEXT_PUBLIC_SITE_URL`, so it **must** be the real public address, or search engines are told the pages live on `localhost`.
- Set `NEXT_PUBLIC_REGION` (default Ghana) if the shop sells somewhere else.
- In [Google Search Console](https://search.google.com/search-console), add the site with the "URL prefix" option, choose the "HTML tag" method, copy the token into `NEXT_PUBLIC_GOOGLE_SITE_VERIFICATION`, redeploy, then press Verify. After that, submit `https://YOUR-DOMAIN/sitemap.xml`.
- Good titles and descriptions are not enough alone. Products with clear names, a written description and a photo with a description are what get found. Allow a few weeks for Google to show new pages.

## 6. Backups and monitoring

- **Backups:** paid Supabase plans back the database up daily. Check it under Database > Backups. For your own copy, `npx supabase db dump --data-only -f backup.sql` (needs Docker Desktop); keep it somewhere private, it contains customer details. **Product photos are not in database backups**, so keep the originals.
- **Uptime:** point a monitor (for example UptimeRobot or Better Stack) at `https://YOUR-DOMAIN/api/health`, alerting on anything other than 200.
- **Errors:** check Vercel's logs after launch. An error page shows a reference number that matches a log line.
- **Money:** each day for the first weeks, compare Paystack's transactions with paid orders, and open anything marked "needs attention".

## 7. Test before announcing

Do this on the live site with a real, cheap product and your own phone.

- [ ] Browse, search, add to cart, check out as a guest
- [ ] Pay with real money (mobile money and a card if you can), then refund yourself in Paystack and record the refund on the order
- [ ] The order shows Paid in admin, stock went down, your alert and the customer message arrived
- [ ] Paystack's dashboard shows the webhook was delivered successfully
- [ ] Create an account with the same email: confirm it, and the order appears
- [ ] Reset the password
- [ ] Move the order through being prepared, sent out and delivered from your phone
- [ ] Run Lighthouse (Chrome DevTools, mobile) on the home, shop, product and checkout pages. Aim for 90+ in every column
- [ ] `/api/health` returns 200

## Limits to know about

- The site limits how often one visitor can order, sign in, ask for emails and so on (`src/lib/rate-limit.ts`). It reads the visitor's address from a header Vercel sets; on another host, make sure your proxy overwrites `x-forwarded-for`. If the limiter itself fails, it lets people through and logs it.
- **Sign-in protection.** Customer and admin sign-in each allow 10 tries per 10 minutes per visitor and email, and 40 per visitor overall. On top of that, one account allows 20 tries an hour (10 for the admin account) from anywhere, so guessing spread across many addresses still runs out. The count is fixed per clock hour. An attacker can use it up to lock the owner out until the hour ends; the owner can still sign in from the next hour. Wrong passwords always get the same message.
- **Admin timeout.** The admin area signs out after 30 minutes without use, and after 12 hours in total however busy. The clock is a cookie set at sign-in (`src/lib/admin/session-clock.ts`, enforced in `src/proxy.ts`). Existing admin sessions from before this change are asked to sign in once. Customers are not timed out.
- Not done: a second sign-in step (authenticator app) for the admin, and CAPTCHA. Supabase supports the authenticator step under Authentication > Multi-Factor.
- Supabase has its own limits on sign-ups and password emails per network address, and because the site calls Supabase from its servers, customers share them. The site's limits stop one visitor using them up, and they also guard each account, so Supabase's own sign-in limit can safely be raised to a generous figure under Authentication > Rate Limits before launch (the code cannot pass a customer's address on to Supabase, so this has to be done in the dashboard). If real customers start seeing "Too many attempts" on a busy day, raise them under Authentication > Rate Limits.
