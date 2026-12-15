# Kitchenware Store: Development Phases

Progress tracker for the premium kitchenware e-commerce site.

**Rules**
- Work happens one phase at a time. Never start a phase without explicit approval.
- When a stage or phase is finished, tick its boxes and update its status line here.
- At the end of each phase, add a short summary under that phase: what was built, files created or changed, tests run, outstanding issues.

**Status key:** `Not started` · `In progress` · `Done`

**Overall:** Phases 0 to 8 done (approved). Phase 9 code and guides are done; going live (docs/launch.md) needs the owner's accounts. The admin redesign (phases A to G) is done and merged. Since then, six more changes are merged (see "After phase 9" at the end): customer account extras, order tracking, delivery details, Mobile Money paid on the site, and an admin idle sign-out. Live payments are blocked until Paystack activates payment channels on the owner's account. Other live checks (Paystack test mode, Core Web Vitals on a deployed build, real messages) are still pending.

---

## Phase 0: Discovery and planning
**Status:** Done (approved). Questions 1 to 4 were not answered; Phase 1 used defaults (see Phase 1 summary).

- [x] Inspect the project (empty folder; Node 22.21, npm 10.5, Git 2.49)
- [x] Recommend architecture
- [x] Propose database schema
- [x] Define customer journey and admin experience
- [x] Propose UI/UX direction
- [x] Present phased roadmap, risks and dependencies
- [ ] Business questions answered (country/currency, brand, variants, delivery pricing) _(country and currency answered in Phase 5: Ghana, GHS; brand, variants and delivery pricing still open, defaults used)_
- [x] Phase 0 approved

---

## Phase 1: Foundation
**Status:** Done (approved). Two acceptance items stay open until a Vercel project and a real Supabase project exist.

**Deliverables**
- [x] Next.js scaffold (Next.js 16.5, React 19, App Router), strict TypeScript
- [x] Tailwind with design tokens and fonts (Young Serif, Instrument Sans)
- [x] Supabase clients (browser, server, cookie-free public, service-role) and env validation
- [x] Migrations for the full schema, RLS policies, storage bucket, seed data
- [x] ESLint and Vitest setup
- [x] Design system document (`design-system/MASTER.md`)
- [x] Session-refresh proxy (`src/proxy.ts`) scoped to account and admin routes

**Acceptance criteria**
- [ ] App builds and deploys to a Vercel preview _(builds locally; not deployed: no Vercel project yet)_
- [x] Migrations apply cleanly to a fresh database _(verified in PGlite; not yet on a real Supabase project)_
- [x] RLS tests show `anon` cannot read drafts, orders or payments
- [x] No secrets in the repo

**Summary**
- Defaults used for unanswered questions: currency from env (default GHS since Phase 5; Ghana confirmed), no product variants, delivery by zone, placeholder brand name "Kitchenware Store".
- Tests: 36 passing (29 database/RLS, 4 money, 3 env). Typecheck, lint and `next build` pass. Dev server checked in the browser: fonts and tokens load, no console errors, security headers present, proxy does not break without Supabase keys.
- Not done / outstanding: Supabase types are not generated (needs a real project); `ui-ux-pro-max` search script not run (no Python); real-project smoke test and Vercel preview deploy; CSP header deferred to Phase 9.

---

## Phase 2: Admin access and catalogue
**Status:** Built and tested locally. Live end-to-end checks are pending a real Supabase project. Awaiting review.

**Deliverables**
- [x] Admin login (`/admin/login`) and role guard (proxy 403 gate, layout check, per-action check, RLS)
- [x] Product create, edit, archive/restore and delete (delete refused if ever ordered)
- [x] Image upload to Supabase Storage (browser-side resize to WebP, up to 8 photos, reorder, alt text, remove)
- [x] Category management (create, edit, hide, delete)
- [x] Inventory: stock adjustment with audit trail, low/out-of-stock filters; featured and availability toggles
- [x] Migration `20261203100000_adjust_stock.sql` (atomic, admin-only, refuses negative stock)

**Acceptance criteria**
- [ ] Non-admins get a 403 on admin pages and direct API calls _(proxy returns 403 and RLS blocks writes; RLS proven in DB tests; the signed-in non-admin 403 not yet seen live)_
- [ ] Owner can add a product with images in under 2 minutes _(not timed: needs a real Supabase project)_
- [x] Archived products disappear from the public view _(proven at database level; the storefront itself arrives in Phase 3)_

**Summary**
- Tests: 60 passing (33 database/RLS incl. stock adjustment, 27 unit). Typecheck, lint and `next build` pass. Browser check: signed-out visits to any `/admin/*` page redirect to the login page; the login page shows a setup notice when Supabase isn't configured; no horizontal scroll at 375px; no console errors.
- Deviations from the plan: admin UI is hand-built with the design tokens instead of shadcn/ui (the forms and tables are simple and native elements are accessible with fewer dependencies). Photos upload straight from the browser to Storage under the admin's own session, so large files never pass through the server's request-size limit.
- Not verified live (needs Supabase): sign-in, every form submit, photo upload and the proxy's role check. These were type-checked and built, and their database rules are tested, but the Server Actions have not run against a real backend.
- Outstanding: Supabase types not generated (hand-written row types in `src/lib/admin/types.ts`); no orders, revenue or customers on the overview yet (Phase 6); `updateTag("catalogue")` is wired in every mutation but nothing is tagged until the cached storefront reads arrive in Phase 3.

---

## Phase 3: Storefront browsing
**Status:** Done (approved). Core Web Vitals still need a deployed build to measure.

**Deliverables**
- [x] Motion system (`design-system/MOTION.md`): tokens, scroll reveals, staggered product entrances, hero entrance, image hover zoom, button feedback, skeleton shimmer, page transitions, cart count pulse, add-to-cart confirmation, newsletter success mark
- [x] Homepage (hero, featured, categories, new arrivals, best sellers, promo, brand intro, newsletter, footer)
- [x] Category pages, search, filters, sorting, pagination (plain GET form, works without JavaScript)
- [x] Product page (gallery, price, availability, quantity, add to cart, sticky mobile bar, specs, related products)
- [x] SEO metadata, JSON-LD Product, sitemap.xml, robots.txt
- [x] Newsletter sign-up (service-role insert, honeypot, duplicates look like success)
- [x] Minimal browser cart (header count, read-only /cart stand-in; the real cart is Phase 4)

**Acceptance criteria**
- [ ] Core Web Vitals targets met on mobile _(pages are statically prerendered with reserved image sizes and one priority image; measure on a Vercel preview)_
- [x] Search tolerates typos _(SQL full-text prefix plus pg_trgm, tested: "fryng pan", "chef knfe")_
- [x] Out-of-stock products display correctly _(listing note, product page message, no add button, schema.org OutOfStock)_

**Summary**
- Tests: 91 passing (19 new database tests for search, filters, sorting, pagination and best sellers; 12 new unit tests for URL parameters and availability). Typecheck, lint and `next build` pass. Browser check with sample data: homepage, shop, category and product pages, add to cart with stock cap, sold-out product, empty search, 375px layout with the sticky add-to-cart bar.
- Motion (added after the first review): Premium archetype, 150/300/500ms and one signature curve. Only transform and opacity animate; the first screen is never reveal-gated; content is visible without JavaScript; reduced motion respected; view transitions are a short fade and rise with the header held still. See `design-system/MOTION.md`. Drawers, modals and order confirmation are scheduled for Phases 4 and 5 where those screens exist.
- Sample data: `CATALOGUE_FIXTURES=1` (development only, ignored in production) shows a built-in catalogue without Supabase.
- Outstanding: nothing here has run against a real Supabase project yet; Core Web Vitals not measured; testimonials omitted (none supplied); brand copy on the homepage is placeholder; contact and social links appear only when the NEXT_PUBLIC_CONTACT_* and NEXT_PUBLIC_SOCIAL_* variables are set; unknown product URLs return the 404 page with a noindex tag rather than an HTTP 404 status (a side effect of streaming the page frame instantly); orders will need to call `updateTag("catalogue")` when stock changes (Phase 4/5); newsletter rate limiting and confirmation email come in Phases 8 and 9.

---

## Phase 4: Cart and checkout
**Status:** Built and tested locally. Waiting for approval. Live order creation needs the migration applied to a real Supabase project.

**Decisions** (defaults, change on request)
- Stock is checked when the order is created and decremented when payment is confirmed (Phase 5). No reservation or expiry job; if stock runs out between order and payment, the order is flagged for the owner instead.
- Prices, fees and totals are never accepted from the browser. The browser sends product ids, quantities and a delivery zone; the database function prices everything.
- A guest finds their order again through a secret link (only its hash is stored). Orders are never readable by order number alone.
- Phone numbers are stored in international format; local numbers use the store country code (default 234).
- The drawn check mark moves to Phase 5: an order that is only created is not yet confirmed.

**Deliverables**
- [x] `create_order` database function (atomic, service-role only) with tests
- [x] Cart store with price and stock re-validation against the server
- [x] Cart slide-over (native dialog, slide and fade, focus kept) and cart page
- [x] Single-page guest checkout (contact, delivery zone, address, summary)
- [x] Delivery zones and fees (free-over threshold)
- [x] Server-side validation and pricing
- [x] Order creation in `pending_payment`, order page reached by secret link, payment hand-off placeholder

**Acceptance criteria**
- [x] Server rejects tampered prices and quantities _(prices are never accepted; quantities, stock, products and zones are checked in the database function; 26 database tests and 7 action tests)_
- [x] Delivery fee follows the chosen zone _(tested at the threshold boundary; the checkout total updates as the zone changes)_
- [ ] Guest checkout works end to end up to the payment hand-off _(the action, order function and order page are tested; the full path in a browser needs a real Supabase project)_

**Summary**
- Tests: 156 passing (26 new database tests for `create_order`, 7 for the place-order action running against the real function, 23 new unit tests for phone numbers, form validation, delivery fees and cart reconciliation). Typecheck, lint and `next build` pass.
- Browser check with sample data: cart slide-over (focus moves in, page behind locked, closes cleanly), quantity changes and totals, checkout validation errors, delivery fee following the chosen zone, form values kept after an error, 375px layout with no horizontal scroll. A browser test caught a real bug the build missed (a "use server" file exported a plain object); fixed and re-tested.
- Decisions: see above. Stock is checked at order creation and taken at payment (Phase 5); unpaid orders hold nothing.
- Outstanding: the live path (order created in Supabase, order page via secret link) has not run against a real project; no rate limiting on checkout yet (Phase 9) beyond a honeypot; abandoned pending orders are not yet cleaned up (Phase 5/9); the order page says payment is being switched on until Phase 5; the drawn check mark and confirmation motion move to Phase 5; signed-in customers are not linked to orders until Phase 7.

---

## Phase 5: Paystack payments
**Status:** Done (approved). Paystack test mode has not been run yet: it needs a Paystack test account and a Supabase project (see Outstanding).

**Decisions**
- The amount charged always comes from the order in the database, never from the request. A tampered form field changes nothing (tested).
- Money logic lives in two idempotent database functions (`confirm_payment`, `fail_payment`), service role only. The webhook and the return page both call the same code path, so they cannot disagree.
- The return page asks Paystack directly (verify API) instead of trusting the browser, so payment works even if the webhook is late. The webhook is the backstop for customers who close the tab.
- Stock is taken when payment is confirmed. If stock ran out in between, the customer still gets their order (they have paid), what stock remains is taken, and the order is flagged `needs_attention` with a note for the owner.
- Anything unexpected is recorded and flagged, never silently applied: wrong amount or currency, a second payment for an order already paid, a payment for a cancelled order. The customer sees a calm "we need to check this" message and no Pay button, so they don't pay again.
- Stock is re-checked when payment starts, before anything is charged, so nobody is sent to pay for something that sold out after they ordered (they are told nothing was charged and to get in touch).
- Store market is Ghana (GHS, pesewas, +233 phone numbers). Defaults in `src/config/site.ts` and `.env.example` now say so. Paystack's hosted checkout offers mobile money for GHS, so no separate direct mobile-money flow was built here. _(Changed later: customers now pay with Mobile Money on the order page itself, with the hosted page kept for cards. See "After phase 9".)_
- Delivery is not charged on the site: the customer pays for it separately when the order is ready to be sent out. Sample zones have no fee, the checkout and order page show no delivery line and say so, and the free-delivery banner is gone. The fee mechanism (zone fee, free-over threshold) is kept and tested in case that ever changes; it only shows when a zone has a fee.
- `seed.sql` is now a full upsert (safe to run any number of times; it puts the sample rows back to their sample values and never touches other rows) and uses GHS-scale prices (pesewas). The dev fixtures match it.
- Starting a new attempt closes the previous one. Paystack needs an email, so guests who gave only a phone number get a placeholder address on the store's domain.
- The secret order token is in the Paystack callback address (so the customer lands back on their private order page). Paystack is already the payment processor; the token is not used for anything else.

**Deliverables**
- [x] Motion: pending state ("Confirming your payment…" with the loading shimmer) and success state (drawn check, message rises in); nothing animates the Pay button
- [x] Payment initialisation (`startPayment` Server Action, `begin_payment`)
- [x] Callback verification, server-side (`verifyPayment`, polls for about 20 seconds then offers "Check again")
- [x] Webhook with signature check (`POST /api/paystack/webhook`, HMAC-SHA512 over the raw body, constant-time compare)
- [x] Idempotent payment confirmation (`confirm_payment`)
- [x] Failure and retry flows (failed attempt, "Try again", abandoned attempts closed)
- [x] Stock decrement on confirmed payment, with `stock_movements` rows; catalogue cache refreshed

**Acceptance criteria**
- [x] Replayed webhook changes nothing _(same event: acknowledged and ignored; new event for an already-paid payment: the database function changes nothing; both tested)_
- [x] Forged webhook is rejected _(wrong key, missing, malformed and tampered-body signatures all return 401 and store nothing)_
- [x] Mismatched amount flags the order _(amount or currency; order stays unpaid, no stock taken)_
- [x] Paying twice never double-processes _(second payment recorded and flagged for refund; stock taken once)_
- [ ] Verified in Paystack test mode _(not run: needs Paystack test keys and a Supabase project. The Paystack API is simulated in tests)_

**Summary**
- Tests: 207 passing (51 new: 18 database tests for the payment functions, 3 for the seed script, 30 for the actions and webhook running against the real functions with Paystack simulated). Typecheck, lint and `next build` pass.
- New: migration `payments`, `src/lib/paystack/`, `src/lib/payments/`, `src/app/actions/payment.ts`, `src/app/api/paystack/webhook/route.ts`, `PayButton` and `PaymentReturn` components, order page states (pay, confirming, failed, slow, under review, paid).
- Outstanding: database column defaults still say NGN (the app always passes the currency explicitly). Paystack test-mode run and a real webhook delivery (needs keys, a deployed or tunnelled URL); the order page states have not been looked at in a browser, because the order page needs a real Supabase project; abandoned unpaid orders are still not cleaned up (Phase 9); no rate limiting on starting payments (Phase 9); owner is not notified of flagged orders until Phase 6 (admin) and Phase 8 (notifications).

---

## Phase 6: Admin orders and customers
**Status:** Done (approved).

**Decisions**
- The owner can no longer edit orders directly in the database (that included totals and "paid"). Every change goes through two admin functions that check the role, allow only sensible moves and keep the history. "Paid" can only be set by a verified Paystack payment.
- Order flow: awaiting payment (cancel only), paid, being prepared, sent out, delivered. Cancelling or refunding a paid order needs a reason. A refund is only *recorded* here; the money is sent back in Paystack. Putting items back in stock is a tick box (on by default before the order is sent), and happens at most once.
- "Delivery details" (rider, number, fee to pay) are written when sending an order and shown to the customer on their order page. This fits delivery being paid separately.
- Customers are grouped by phone number until accounts exist (Phase 7). Their address uses an order id, so phone numbers don't end up in logs.
- Sales figures are money received for orders not cancelled or refunded, by Ghana day.

**Deliverables**
- [x] Motion: admin messages and confirm panels use the shared tokens (short fade-up, no decoration)
- [x] Order list (tabs, search, "needs attention") and order detail (items, customer, call and WhatsApp, payments, history)
- [x] Status updates with history and delivery details; private notes; clearing "needs attention"
- [x] Customer list and order history
- [x] Dashboard figures

**Acceptance criteria**
- [x] Every status change writes an `order_events` row _(tested, including who made it and any note)_
- [x] Dashboard figures match the database _(tested against known orders, including old, refunded and unpaid ones)_
- [ ] Owner can process an order from a phone _(layout checked at 375px with stand-in data: no sideways scroll, next step at the top, large buttons; not yet tried signed in on a real phone against a real database)_

**Summary**
- Tests: 223 passing (16 new). Every status move from every status is checked against what the screen offers. Typecheck, lint and `next build` pass.
- New: migration `admin_orders`, admin Orders and Customers pages, new Overview, `OrderActions`.
- Also: admin pages now show a loading skeleton and no longer raise Next.js "instant navigation" warnings (including the Phase 2 pages).
- Outstanding: no live run against Supabase; the owner is not notified of new or flagged orders until Phase 8; no manual "mark as paid" for an order whose Paystack amount didn't match (cancel and refund it); unpaid orders still pile up in "Awaiting payment" until the Phase 9 clean-up.

---

## Phase 7: Customer accounts
**Status:** Done (approved). Needs the Supabase Auth settings in docs/setup.md before it can run for real.

**Decisions**
- Guest orders are matched on the **confirmed email only** (changed from "email or phone"): phone numbers are never verified, so anyone could sign up with a stranger's number.
- Customers can no longer read the order tables directly. Before this, a signed-in customer could have read the owner's private note and history notes on their own order.
- Email links open a page with a button, so mail scanners that open links can't use them up.
- The header "Account" link is the same for everyone, so storefront pages stay cached. The session is read only on account pages and in actions.
- A signed-in owner of an order can view and pay it without the secret link.

**Deliverables**
- [x] Sign-up with mandatory email confirmation
- [x] Login and password reset
- [x] Account page with order history
- [x] Guest-order claiming
- [x] Supabase redirect URLs and email templates _(written; they still have to be applied in the Supabase dashboard)_

**Acceptance criteria**
- [ ] Unconfirmed accounts cannot sign in _(Supabase enforces this with "Confirm email" on; the screens are checked with stand-in responses, not a real project)_
- [ ] Password reset works _(code tested with stand-in responses; no real email has been sent)_
- [x] Guest orders appear only when the confirmed email matches _(tested in the database)_

**Summary**
- Tests: 245 passing (22 new). Typecheck, lint and `next build` pass. Sign-in, sign-up, confirm, account and order pages checked at phone width with stand-in data.
- New: migration `customer_accounts`, `supabase/templates/`, sign-in, sign-up, password and account pages. Checkout now links orders to the signed-in customer.
- Outstanding: no live run against Supabase; Supabase's per-address sign-in limits may see all customers as one server (look at in Phase 9). _(Since resolved in #15: checkout pre-fills a signed-in customer's details, and customers can edit their details and delete their account.)_

---

## Phase 8: Notifications
**Status:** Done (approved). No real message has been sent: it needs Arkesel and Meta accounts (docs/notifications.md).

**Decisions**
- Providers: Arkesel (SMS) and Meta's WhatsApp Cloud API. Each stays off until its keys are set.
- Messages are queued by the database in the same transaction as the order change, then sent by the app: right away after payments and status changes, and by a one-minute scheduled run from Supabase (Vercel's free scheduler is daily only).
- "Order received" is sent only if the order is still unpaid after 15 minutes, and at most 3 times a day per number, so checkout can't be used to flood a stranger's phone.
- Checkout has a ticked "send me updates" box. A "stop" from the order page applies to the phone number; only the owner can turn it back on.
- The owner gets an SMS for each paid order and for orders needing attention.

**Deliverables**
- [x] Notification outbox and worker
- [x] WhatsApp and SMS providers
- [x] Templates: order received, payment confirmed, processing, dispatched, delivered _(WhatsApp wording still has to be submitted to Meta)_
- [x] Retries and delivery logging

**Acceptance criteria**
- [x] One message per event and channel, even if events replay _(tested in the database; a rare double send remains possible if the server stops just after the provider accepts a message)_
- [x] Failed sends retry and are logged _(tested with stand-in provider responses)_
- [x] Opt-out is honoured _(tested)_

**Summary**
- Tests: 274 passing (29 new). Typecheck, lint and `next build` pass. Checkout, order page and admin order page checked at phone width with stand-in data.
- New: migration `notifications`, `src/lib/notifications/`, `/api/cron/notifications`, `docs/notifications.md`.
- Outstanding: no real send through either provider; no delivery receipts ("Sent" means accepted by the provider); WhatsApp error responses are handled generically because Meta's error format wasn't confirmed.

---

## Phase 9: Hardening and launch
**Status:** In progress. Everything that can be done without the owner's accounts is built and tested.

**Decisions**
- Rate limits are counted in the database (serverless instances share no memory), keyed by hashes, and fail open so a limiter fault never stops sales.
- Orders unpaid for three days are cancelled by the same scheduled run that sends messages. Orders with recent payment activity or needing attention are left alone.
- The security policy allows inline scripts: a stricter nonce policy would stop storefront pages being cached.
- Legal pages stay hidden in production until the owner has read them and switched them on. The returns window is the owner's to set.
- Analytics is Vercel's script without a new package, off by default, and never counts private pages or query strings.

**Deliverables**
- [x] Security review and rate limiting
- [x] Error pages
- [x] Accessibility pass _(automated axe checks; no manual screen reader test)_
- [x] Image and performance tuning _(not measured: needs a deployed build)_
- [x] Legal pages, sitemap, analytics _(legal wording needs the owner's review)_
- [ ] Production environment and domain _(steps in docs/launch.md)_
- [x] Owner handover guide

**Acceptance criteria**
- [ ] Lighthouse and accessibility targets met
- [ ] Full test purchase succeeds in production
- [ ] Backups and monitoring in place _(health check at /api/health and instructions written; nothing set up yet)_

**Summary**
- Tests: 291 passing (17 new), including a check that visitors and customers can call only the intended database functions. Typecheck, lint and `next build` pass.
- Security review: database permissions, admin actions and headers checked. Added rate limits, a content security policy, HSTS and no-referrer on private pages. No outside penetration test.
- axe found no violations on the pages checked (shop, product, checkout, sign-in, account, order, admin) after fixing the cart link label and repeated image descriptions.
- Outstanding: nothing has run against real Arkesel or Meta; no Lighthouse run; Supabase types not generated. Orders and the admin now run against the real Supabase project; payments do not yet (Paystack channels, see "After phase 9").
- Since resolved: delivery options now have an admin screen (Delivery > Add delivery option), and the shop name is set to "Efuabless Pot & Pan" in `src/config/site.ts`. Checkout pre-fill and customer edit/delete are done (#15).

---

## Admin redesign (phases A to G)
**Status:** Done (approved and merged, PRs #7 to #13). Not yet seen with real data.

A "Modern Retail Operations" look for the admin: navy sidebar, porcelain workspace, cards, charts, chips and clear empty states. Each phase was approved and merged separately. Authentication, the admin role checks, Server Actions, Paystack, order processing and messaging were not changed, and the shop itself was not touched.

- [x] A: new admin frame (sidebar with counts, phone menu, top bar with search) (#7)
- [x] B: graphical Overview (sales cards, order pipeline, sales pace, stock health, recent orders, needs restocking) (#8)
- [x] C: orders list and order detail (filters, progress strip, sticky "next step") (#9)
- [x] D: products and categories (sort, cards, chips) (#10)
- [x] E: inventory (summary cards, search by name or SKU, stock bars) (#11)
- [x] F: customers, delivery and homepage editor (#12)
- [x] G: sales trend, change chips, best sellers, recent activity, recent stock changes (#13)

**Decisions**
- No new dependencies: charts are hand-drawn SVG. Every chart has its figures in text, and the sales trend has a "View as table" option.
- Phase G added five read-only database functions (migration `20261212100000_admin_dashboard_charts.sql`), approved separately. No table or column changes. If a function is missing, its card is left out and the page still loads.

**Summary**
- Tests: 340 passing at the end of phase G (11 new database tests for the chart functions). Typecheck, lint and `next build` pass on every phase.
- Checked in the browser against stand-in data at desktop and phone width; not against a real database.
- Outstanding: apply `20261212100000_admin_dashboard_charts.sql` to the live Supabase project (until then the phase G cards stay hidden); no screen reader or automated accessibility scan of the new admin; tablet widths and some pages (categories, delivery, homepage editor) not looked at on a phone; the store, payment and notification settings screens were not built. _(Since resolved: the owner applied `20261212100000_admin_dashboard_charts.sql`.)_

---

## After phase 9: extra features
**Status:** Done (approved and merged, PRs #15 to #20). Each was approved and merged on its own. The database changes in #16 and #17 were approved separately and have been applied to the live Supabase project by the owner (migrations `20261213100000_track_order.sql` and `20261214100000_delivery_details.sql`).

- [x] **Customer account extras (#15):** checkout pre-fills a signed-in customer's details, customers can edit their name and phone and delete their account.
- [x] **Track your order (#16):** `/track` finds an order by order number and phone, with an animated delivery scene and a plain-words headline. New function `track_order` (service role only; returns only what the page shows).
- [x] **Delivery details (#17):** each delivery option is a rider, a bus station or a pick-up. Checkout asks the matching questions (address and optional location pin and digital address for riders; town and station for buses; nothing extra for pick-up; optional different receiver and second phone). The admin order page, customer order page, tracking page and messages all use the right wording and buttons per kind. `create_order` gained an optional `p_delivery` argument; prices, fees, totals, stock and payment are unchanged.
- [x] **Mobile Money paid on the site (#18):** the order page asks for the MoMo number and network, Paystack sends an approval prompt to the phone, and the page waits (asking for the SMS code when Paystack wants one). Cards and other methods stay on Paystack's hosted page. The same `begin_payment`, `confirm_payment`, `fail_payment` and webhook are used, so the amount, stock check and confirmation are unchanged. No database change.
- [x] **Payment box cleanup (#19):** the copy-link button is gone from the payment box.
- [x] **Admin idle sign-out (#20):** an admin is signed out after an hour without a request. A signed activity cookie is checked in `src/proxy.ts` for pages and Server Actions, and sign-in restarts the clock.

**Decisions**
- Supabase's own inactivity setting needs a paid plan, so the idle limit lives in the app.
- Mobile Money is charged in cedis only; the box is hidden for any other currency.
- A "failed" from the network is not believed for the first 2 minutes of a Mobile Money prompt, and an unreachable Paystack leaves the attempt open instead of failing it.

**Summary**
- Tests: 439 passing. Typecheck, lint and `next build` pass.
- Checked in the browser against stand-in data: checkout fields, tracking scenes, the Mobile Money box at desktop and phone width. The admin pages and the idle sign-out were not seen with a real sign-in.

**Outstanding**
- **Live payments are blocked.** The live Paystack key is set, but Paystack answers "No active channel to process transaction": the owner's Paystack account needs Mobile Money (and Card) switched on and the business activated for live payments. Until then no payment can start. Nothing has been paid for real, so Mobile Money on the site has not been tried against Paystack.
- No real SMS or WhatsApp message has been sent (Arkesel and Meta accounts needed). Station and pick-up wording is untested with a real provider.
- Geolocation ("Share my location") has not been tried on a real phone.
- Still to do or confirm by the owner (see docs/launch.md): Supabase email sender (SMTP), the scheduled run, contact address and hours variables, legal pages switched on, backups and monitoring, a full test purchase, Lighthouse.
