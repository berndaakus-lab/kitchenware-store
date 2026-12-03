# Kitchenware Store: Development Phases

Progress tracker for the premium kitchenware e-commerce site.

**Rules**
- Work happens one phase at a time. Never start a phase without explicit approval.
- When a stage or phase is finished, tick its boxes and update its status line here.
- At the end of each phase, add a short summary under that phase: what was built, files created or changed, tests run, outstanding issues.

**Status key:** `Not started` · `In progress` · `Done`

**Overall:** Phase 0 approved. Phase 1 built and tested locally; waiting for review and approval to move to Phase 2.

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
**Status:** Built and tested locally. Two acceptance items are open (Vercel preview, real Supabase project). Awaiting approval.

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
**Status:** Not started

**Deliverables**
- [ ] Admin login and role guard
- [ ] Product create, edit and archive
- [ ] Image upload to Supabase Storage
- [ ] Category management
- [ ] Inventory, featured and availability toggles

**Acceptance criteria**
- [ ] Non-admins get a 403 on admin pages and direct API calls
- [ ] Owner can add a product with images in under 2 minutes
- [ ] Archived products disappear from the public view

**Summary:** _pending_

---

## Phase 3: Storefront browsing
**Status:** Not started

**Deliverables**
- [ ] Homepage (hero, featured, categories, new arrivals, best sellers, promo, brand intro, newsletter, footer)
- [ ] Category pages, search, filters, sorting
- [ ] Product page (gallery, price, availability, quantity, related products)
- [ ] SEO metadata

**Acceptance criteria**
- [ ] Core Web Vitals targets met on mobile
- [ ] Search tolerates typos
- [ ] Out-of-stock products display correctly

**Summary:** _pending_

---

## Phase 4: Cart and checkout
**Status:** Not started

**Deliverables**
- [ ] Cart slide-over and cart page
- [ ] Single-page guest checkout
- [ ] Delivery zones and fees
- [ ] Server-side validation and pricing
- [ ] Order creation in `pending_payment`

**Acceptance criteria**
- [ ] Server rejects tampered prices and quantities
- [ ] Delivery fee follows the chosen zone
- [ ] Guest checkout works end to end up to the payment hand-off

**Summary:** _pending_

---

## Phase 5: Paystack payments
**Status:** Not started

**Deliverables**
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
