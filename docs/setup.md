# Setup

## Requirements

Node 22 or newer and npm. A Supabase project (use a separate one for development and production).

## Run locally

```powershell
npm install
copy .env.example .env.local   # then fill in the values
npm run dev
```

The app runs without Supabase keys (the placeholder homepage does not need them). Anything that talks to Supabase needs the keys in `.env.local`.

## Database

SQL lives in `supabase/migrations/` and is applied in filename order. `supabase/seed.sql` holds sample data for development only.

Apply with the Supabase CLI (a project must be linked first):

```powershell
npx supabase link --project-ref YOUR-PROJECT-REF
npx supabase db push
```

Or paste each migration file into the Supabase SQL editor, in order. Run `seed.sql` on development projects only. It is safe to run as many times as you like: it resets the sample rows to their sample values and leaves any other rows alone.

Migrations so far: `schema`, `functions_triggers`, `rls_and_grants`, `storage` (Phase 1), `adjust_stock` (Phase 2), `storefront_queries` (Phase 3), `create_order` (Phase 4), `payments` (Phase 5), `admin_orders` (Phase 6), `customer_accounts` (Phase 7), `notifications` (Phase 8) and `hardening` (Phase 9). For going live, follow [launch.md](launch.md). The storefront calls `catalogue_list` and `best_sellers` from `storefront_queries`, so `next build` fails with "Could not find the function public.catalogue_list" if it has not been applied to the database you build against. After applying it, wait a few seconds for Supabase to refresh its API schema (or run `notify pgrst, 'reload schema';` in the SQL editor).

Checkout (Phase 4) calls `create_order` with the service-role key, so `SUPABASE_SERVICE_ROLE_KEY` must be set on the server (Vercel: Production and Preview, never exposed to the browser). Without it, or without the migration, placing an order shows a calm "We couldn't place your order" message and nothing is created.

## Payments (Paystack)

1. Create a Paystack account and, under Settings > API Keys & Webhooks, copy the **test** secret key (`sk_test_...`) into `PAYSTACK_SECRET_KEY` (`.env.local`, and Vercel Preview and Development).
2. Set `NEXT_PUBLIC_SITE_URL` to the address customers use. Paystack sends them back to it after paying.
3. In the same Paystack settings page, set the **Test Webhook URL** to `https://YOUR-DOMAIN/api/paystack/webhook`. Paystack can't reach `localhost`; to try webhooks from your own machine use a tunnel (for example `ngrok http 3000`) and put that address in both places. The return page works without the webhook, because it asks Paystack directly.
4. Use Paystack's test cards. Switch to the `sk_live_` key and the live webhook URL only for production, and only on Vercel's Production environment.

The store is set up for Ghana: `NEXT_PUBLIC_CURRENCY=GHS`, `NEXT_PUBLIC_LOCALE=en-GH`, `NEXT_PUBLIC_PHONE_CALLING_CODE=233` (these are also the defaults). Your Paystack account must be a Ghana account so GHS and mobile money are available at checkout.

Customers pay with Mobile Money on the order page itself. They confirm their MoMo number and network (MTN, Telecel or AirtelTigo), and Paystack sends an approval prompt to their phone. Sometimes Paystack first asks for a one-time code the customer gets by SMS; the page asks for it. Mobile Money must be switched on for your Paystack account (in Paystack's settings, under payment channels). Cards and every other method stay available under **Pay with card or another method**, which opens Paystack's own page. In test mode, use Paystack's test Mobile Money numbers from its documentation; real numbers won't get a prompt.

Orders are paid by exact total. A payment whose amount or currency differs, a second payment for an order already paid, and a payment for a cancelled order are all recorded and flagged on the order (`needs_attention`) instead of being applied. Stock is taken when payment is confirmed.

## Customer accounts (Supabase Auth)

Do all of this in the Supabase dashboard, on both the development and the production project.

1. **Confirm email must be ON** (Authentication > Sign In / Providers > Email). This is a security setting, not a nicety: an account sees the guest orders placed with its email address, so an unconfirmed address would let anyone read a stranger's orders. The site refuses to create accounts if it detects this is off, but that cannot protect against sign-ups made straight against the Supabase API.
2. Allow new users to sign up (same screen).
3. Set the minimum password length to 8, and turn on "Secure password change". Turn on leaked-password protection if your plan has it.
4. **URL configuration:** set **Site URL** to the address customers use (`http://localhost:3000` on the development project). Add `<site url>/login` and `<site url>/account/password` to the redirect URLs.
5. **Email templates:** replace "Confirm signup" with `supabase/templates/confirm-signup.html` and "Reset password" with `supabase/templates/reset-password.html`. This is required: the default templates link to a different flow and password reset will not work with them.
6. **Email sending:** Supabase's built-in sender only delivers to your project team's own addresses and is limited to a few messages an hour. Connect your own SMTP provider (Authentication > Emails > SMTP) before real customers sign up.

## Order messages (SMS and WhatsApp)

Provider accounts, templates and the scheduled run are covered in [notifications.md](notifications.md). The shop works without any of it; nothing is sent until the keys are set.

### Create the first admin

Admins are not created through the website. Sign up normally, confirm the email, then in the SQL editor run:

```sql
update public.profiles set role = 'admin'
where id = (select id from auth.users where email = 'owner@example.com');
```

Roles are never read from user-editable metadata, and signed-in users cannot change their own role.

Then sign in at `/admin/login`. Anyone who isn't signed in is redirected there; a signed-in non-admin gets a 403 page.

## Tests

```powershell
npm test          # unit tests and database tests
npm run test:db   # database schema and RLS tests only
npm run typecheck
npm run lint
```

The database tests run the real migrations and seed against an in-process Postgres (PGlite), so they need no Supabase project or Docker. They stub Supabase's `auth` and `storage` schemas. They prove the policies in the migrations; they do not replace one smoke test against a real Supabase project, which is still outstanding until a Supabase project exists (tracked in PHASES.md).

## Key handling

- `NEXT_PUBLIC_*` values are visible in the browser. Only put the publishable key there.
- `SUPABASE_SERVICE_ROLE_KEY` bypasses RLS. It is read only in `src/lib/env.server.ts` (guarded by `server-only`) and used only by `src/lib/supabase/admin.ts`.
- `.env.local` is gitignored. `.env.example` is committed and contains no secrets.
