# Kitchenware Store: Development Phases

Progress tracker for the premium kitchenware e-commerce site.

**Rules**
- Work happens one phase at a time. Never start a phase without explicit approval.
- When a stage or phase is finished, tick its boxes and update its status line here.
- At the end of each phase, add a short summary under that phase: what was built, files created or changed, tests run, outstanding issues.

**Status key:** `Not started` · `In progress` · `Done`

**Overall:** Phases 0 to 3 done (approved). Phase 4 built and tested locally; waiting for review before Phase 5. Live checks (Supabase, Core Web Vitals on a deployed build) are still pending.

---

## Phase 0: Discovery and planning
**Status:** Done (approved). Questions 1 to 4 were not answered; Phase 1 used defaults (see Phase 1 summary).

- [x] Inspect the project (empty folder; Node 22.21, npm 10.5, Git 2.49)
- [x] Recommend architecture
- [x] Propose database schema
- [x] Define customer journey and admin experience
- [x] Propose UI/UX direction
- [x] Present phased roadmap, risks and dependencies
- [ ] Business questions answered (country/currency, brand, variants, delivery pricing) _(still open; defaults used)_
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
- Defaults used for unanswered questions: currency from env (default NGN), no product variants, delivery by zone, placeholder brand name "Kitchenware Store".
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
**Status:** Not started

**Deliverables**
- [ ] Motion: payment pending and success states (drawn check, calm message rise), no animation that blocks the Pay button
- [ ] Payment initialisation
- [ ] Callback verification (server-side)
- [ ] Webhook with signature check
- [ ] Idempotent payment confirmation
- [ ] Failure and retry flows
- [ ] Stock decrement on confirmed payment

**Acceptance criteria**
- [ ] Replayed webhook changes nothing
- [ ] Forged webhook is rejected
- [ ] Mismatched amount flags the order
- [ ] Paying twice never double-processes
- [ ] Verified in Paystack test mode

**Summary:** _pending_

---

## Phase 6: Admin orders and customers
**Status:** Not started

**Deliverables**
- [ ] Motion: admin dialogs and toasts use the same tokens (quick, no decorative effects)
- [ ] Order list and detail
- [ ] Status updates with history and delivery info
- [ ] Customer list and order history
- [ ] Dashboard metrics

**Acceptance criteria**
- [ ] Every status change writes an `order_events` row
- [ ] Dashboard figures match the database
- [ ] Owner can process an order from a phone

**Summary:** _pending_

---

## Phase 7: Customer accounts
**Status:** Not started

**Deliverables**
- [ ] Sign-up with mandatory email confirmation
- [ ] Login and password reset
- [ ] Account page with order history
- [ ] Guest-order claiming
- [ ] Supabase redirect URLs and email templates

**Acceptance criteria**
- [ ] Unconfirmed accounts cannot sign in
- [ ] Password reset works
- [ ] Guest orders appear only when email or phone matches

**Summary:** _pending_

---

## Phase 8: Notifications
**Status:** Not started

**Deliverables**
- [ ] Notification outbox and worker
- [ ] WhatsApp and SMS providers
- [ ] Templates: order received, payment confirmed, processing, dispatched, delivered
- [ ] Retries and delivery logging

**Acceptance criteria**
- [ ] One message per event and channel, even if events replay
- [ ] Failed sends retry and are logged
- [ ] Opt-out is honoured

**Summary:** _pending_

---

## Phase 9: Hardening and launch
**Status:** Not started

**Deliverables**
- [ ] Security review and rate limiting
- [ ] Error pages
- [ ] Accessibility pass
- [ ] Image and performance tuning
- [ ] Legal pages, sitemap, analytics
- [ ] Production environment and domain
- [ ] Owner handover guide

**Acceptance criteria**
- [ ] Lighthouse and accessibility targets met
- [ ] Full test purchase succeeds in production
- [ ] Backups and monitoring in place

**Summary:** _pending_
