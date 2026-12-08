import { readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { PGlite } from "@electric-sql/pglite";
import { pg_trgm } from "@electric-sql/pglite/contrib/pg_trgm";

const root = join(__dirname, "..", "..", "supabase");

// Minimal stand-ins for the parts of Supabase our migrations touch:
// roles, auth.users / auth.uid(), and storage.buckets / storage.objects.
const SUPABASE_STUBS = `
  create role anon nologin;
  create role authenticated nologin;
  create role service_role nologin bypassrls;

  -- Supabase grants every new table, sequence and function in public to the browser roles by
  -- default. Reproduced here so that a migration which forgets to revoke is caught by the tests.
  alter default privileges in schema public grant all on tables to anon, authenticated, service_role;
  alter default privileges in schema public grant all on sequences to anon, authenticated, service_role;
  alter default privileges in schema public grant all on functions to anon, authenticated, service_role;

  create schema extensions;
  create schema auth;
  create schema storage;
  grant usage on schema extensions, auth, storage to anon, authenticated, service_role;

  create table auth.users (
    id uuid primary key default gen_random_uuid(),
    email text,
    email_confirmed_at timestamptz default now(),
    raw_user_meta_data jsonb not null default '{}'::jsonb
  );

  create function auth.uid() returns uuid language sql stable as $$
    select nullif(current_setting('request.jwt.claim.sub', true), '')::uuid
  $$;
  grant execute on function auth.uid() to anon, authenticated, service_role;

  create table storage.buckets (
    id text primary key,
    name text not null,
    public boolean not null default false,
    file_size_limit bigint,
    allowed_mime_types text[]
  );
  create table storage.objects (
    id uuid primary key default gen_random_uuid(),
    bucket_id text references storage.buckets (id),
    name text
  );
  alter table storage.objects enable row level security;
  grant select, insert, update, delete on storage.objects to authenticated;
`;

export type Db = PGlite;

export async function createDb(opts: { seed?: boolean } = {}): Promise<Db> {
  const db = new PGlite({ extensions: { pg_trgm } });
  await db.exec(SUPABASE_STUBS);

  const migrations = readdirSync(join(root, "migrations"))
    .filter((f) => f.endsWith(".sql"))
    .sort();
  for (const file of migrations) {
    await db.exec(readFileSync(join(root, "migrations", file), "utf8"));
  }
  if (opts.seed) {
    await db.exec(readFileSync(join(root, "seed.sql"), "utf8"));
  }
  return db;
}

/** Run a callback as a given database role / user, always restoring the superuser afterwards. */
export async function as<T>(
  db: Db,
  who: "anon" | "service" | { userId: string },
  fn: () => Promise<T>,
): Promise<T> {
  if (who === "anon") {
    await db.exec(`set role anon; select set_config('request.jwt.claim.sub', '', false);`);
  } else if (who === "service") {
    await db.exec(`set role service_role; select set_config('request.jwt.claim.sub', '', false);`);
  } else {
    await db.exec(
      `set role authenticated; select set_config('request.jwt.claim.sub', '${who.userId}', false);`,
    );
  }
  try {
    return await fn();
  } finally {
    await db.exec(`reset role; select set_config('request.jwt.claim.sub', '', false);`);
  }
}

export async function createUser(db: Db, email: string, meta: Record<string, unknown> = {}) {
  const res = await db.query<{ id: string }>(
    `insert into auth.users (email, raw_user_meta_data) values ($1, $2::jsonb) returning id`,
    [email, JSON.stringify(meta)],
  );
  return res.rows[0].id;
}

export async function makeAdmin(db: Db, userId: string) {
  await db.query(`update public.profiles set role = 'admin' where id = $1`, [userId]);
}

const HASH = "a".repeat(64);

export async function createOrder(
  db: Db,
  opts: { userId?: string | null; subtotal?: number; fee?: number } = {},
) {
  const subtotal = opts.subtotal ?? 2_000_000;
  const fee = opts.fee ?? 150_000;
  const res = await db.query<{ id: string }>(
    `insert into public.orders
       (user_id, access_token_hash, customer_name, customer_phone, delivery_zone_name,
        delivery_address, subtotal_minor, delivery_fee_minor, total_minor)
     values ($1, $2, 'Test Customer', '+2348012345678', 'Local delivery',
        '1 Test Street', $3, $4, $5)
     returning id`,
    [opts.userId ?? null, HASH, subtotal, fee, subtotal + fee],
  );
  return res.rows[0].id;
}
