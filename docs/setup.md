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

Or paste each migration file into the Supabase SQL editor, in order. Run `seed.sql` on development projects only.

Migrations so far: `schema`, `functions_triggers`, `rls_and_grants`, `storage` (Phase 1), `adjust_stock` (Phase 2), `storefront_queries` (Phase 3) and `create_order` (Phase 4). The storefront calls `catalogue_list` and `best_sellers` from `storefront_queries`, so `next build` fails with "Could not find the function public.catalogue_list" if it has not been applied to the database you build against. After applying it, wait a few seconds for Supabase to refresh its API schema (or run `notify pgrst, 'reload schema';` in the SQL editor).

Checkout (Phase 4) calls `create_order` with the service-role key, so `SUPABASE_SERVICE_ROLE_KEY` must be set on the server (Vercel: Production and Preview, never exposed to the browser). Without it, or without the migration, placing an order shows a calm "We couldn't place your order" message and nothing is created.

### Create the first admin

Admins are not created through the website. Sign up normally, confirm the email, then in the SQL editor run:

```sql
update public.profiles set role = 'admin'
where id = (select id from auth.users where email = 'owner@example.com');
```

Roles are never read from user-editable metadata, and signed-in users cannot change their own role.

Then sign in at `/admin/login`. Anyone who isn't signed in is redirected there; a signed-in non-admin gets a 403 page.

### Turn off public sign-ups for now

Until customer accounts are built (Phase 7), disable new sign-ups in Supabase (Authentication > Sign In / Providers > "Allow new users to sign up") so only the owner's account exists.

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
