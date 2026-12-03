-- Phase 1: core schema.
-- Money is stored as integer minor units (kobo, pesewas, cents) in one store currency.
-- Rows never reference product names/prices directly from orders: order_items keeps snapshots.

create extension if not exists pg_trgm with schema extensions;

-- ---------------------------------------------------------------------------
-- Enums
-- ---------------------------------------------------------------------------
create type public.user_role as enum ('customer', 'admin');
create type public.product_status as enum ('draft', 'active', 'archived');
create type public.order_status as enum (
  'pending_payment', 'paid', 'processing', 'dispatched', 'delivered', 'cancelled', 'refunded'
);
create type public.order_payment_status as enum ('unpaid', 'paid', 'failed', 'refunded');
create type public.payment_attempt_status as enum ('pending', 'success', 'failed', 'abandoned');
create type public.notification_channel as enum ('whatsapp', 'sms');
create type public.notification_status as enum ('pending', 'sent', 'failed', 'skipped');
create type public.stock_movement_reason as enum ('sale', 'restock', 'adjustment', 'return', 'correction');

-- ---------------------------------------------------------------------------
-- Profiles (one per auth user; created by trigger)
-- ---------------------------------------------------------------------------
create table public.profiles (
  id uuid primary key references auth.users (id) on delete cascade,
  full_name text,
  phone text check (phone is null or phone ~ '^\+[1-9][0-9]{7,14}$'),
  role public.user_role not null default 'customer',
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

-- ---------------------------------------------------------------------------
-- Catalogue
-- ---------------------------------------------------------------------------
create table public.categories (
  id uuid primary key default gen_random_uuid(),
  parent_id uuid references public.categories (id) on delete set null,
  slug text not null unique check (slug ~ '^[a-z0-9]+(-[a-z0-9]+)*$'),
  name text not null check (length(trim(name)) > 0),
  description text,
  image_path text,
  position integer not null default 0,
  is_active boolean not null default true,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table public.products (
  id uuid primary key default gen_random_uuid(),
  category_id uuid references public.categories (id) on delete set null,
  slug text not null unique check (slug ~ '^[a-z0-9]+(-[a-z0-9]+)*$'),
  name text not null check (length(trim(name)) > 0),
  description text,
  specs jsonb not null default '{}'::jsonb check (jsonb_typeof(specs) = 'object'),
  sku text unique,
  price_minor integer not null check (price_minor >= 0),
  compare_at_price_minor integer check (compare_at_price_minor is null or compare_at_price_minor > price_minor),
  stock_quantity integer not null default 0 check (stock_quantity >= 0),
  track_inventory boolean not null default true,
  status public.product_status not null default 'draft',
  is_available boolean not null default true,
  is_featured boolean not null default false,
  published_at timestamptz,
  search tsvector generated always as (
    setweight(to_tsvector('simple', coalesce(name, '')), 'A') ||
    setweight(to_tsvector('simple', coalesce(description, '')), 'B')
  ) stored,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table public.product_images (
  id uuid primary key default gen_random_uuid(),
  product_id uuid not null references public.products (id) on delete cascade,
  storage_path text not null,
  alt text,
  position integer not null default 0,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table public.delivery_zones (
  id uuid primary key default gen_random_uuid(),
  name text not null unique check (length(trim(name)) > 0),
  fee_minor integer not null check (fee_minor >= 0),
  free_over_minor integer check (free_over_minor is null or free_over_minor > 0),
  position integer not null default 0,
  is_active boolean not null default true,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

-- ---------------------------------------------------------------------------
-- Orders
-- ---------------------------------------------------------------------------
create sequence public.order_number_seq start 1001;

create table public.orders (
  id uuid primary key default gen_random_uuid(),
  order_number text not null unique
    default ('KW-' || lpad(nextval('public.order_number_seq')::text, 6, '0')),
  user_id uuid references auth.users (id) on delete set null,
  -- Guests never see an order id; they hold a token whose sha256 hash is stored here.
  access_token_hash text not null check (length(access_token_hash) = 64),

  customer_name text not null check (length(trim(customer_name)) > 0),
  customer_phone text not null check (customer_phone ~ '^\+[1-9][0-9]{7,14}$'),
  customer_email text check (customer_email is null or customer_email ~* '^[^@\s]+@[^@\s]+\.[^@\s]+$'),

  delivery_zone_id uuid references public.delivery_zones (id) on delete set null,
  delivery_zone_name text not null,
  delivery_address text not null check (length(trim(delivery_address)) > 0),
  delivery_instructions text,
  dispatch_details text,

  currency text not null default 'NGN' check (currency ~ '^[A-Z]{3}$'),
  subtotal_minor integer not null check (subtotal_minor >= 0),
  delivery_fee_minor integer not null default 0 check (delivery_fee_minor >= 0),
  total_minor integer not null check (total_minor >= 0),

  status public.order_status not null default 'pending_payment',
  payment_status public.order_payment_status not null default 'unpaid',
  admin_note text,
  needs_attention boolean not null default false,

  paid_at timestamptz,
  dispatched_at timestamptz,
  delivered_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),

  constraint orders_total_matches check (total_minor = subtotal_minor + delivery_fee_minor)
);

create table public.order_items (
  id uuid primary key default gen_random_uuid(),
  order_id uuid not null references public.orders (id) on delete cascade,
  -- Nullable so a product can be removed later without touching order history.
  product_id uuid references public.products (id) on delete set null,
  product_name text not null,
  sku text,
  image_path text,
  unit_price_minor integer not null check (unit_price_minor >= 0),
  quantity integer not null check (quantity > 0),
  line_total_minor integer generated always as (unit_price_minor * quantity) stored,
  created_at timestamptz not null default now()
);

create table public.order_events (
  id uuid primary key default gen_random_uuid(),
  order_id uuid not null references public.orders (id) on delete cascade,
  actor_id uuid references auth.users (id) on delete set null,
  from_status public.order_status,
  to_status public.order_status not null,
  note text,
  created_at timestamptz not null default now()
);

-- ---------------------------------------------------------------------------
-- Payments
-- ---------------------------------------------------------------------------
create table public.payments (
  id uuid primary key default gen_random_uuid(),
  order_id uuid not null references public.orders (id) on delete restrict,
  provider text not null default 'paystack',
  reference text not null unique,
  amount_minor integer not null check (amount_minor > 0),
  currency text not null check (currency ~ '^[A-Z]{3}$'),
  status public.payment_attempt_status not null default 'pending',
  provider_transaction_id text,
  gateway_response text,
  raw jsonb,
  paid_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

-- Replay protection: one row per distinct provider event.
create table public.webhook_events (
  id uuid primary key default gen_random_uuid(),
  provider text not null,
  event_key text not null,
  event_type text not null,
  payload jsonb not null,
  received_at timestamptz not null default now(),
  processed_at timestamptz,
  unique (provider, event_key)
);

-- ---------------------------------------------------------------------------
-- Notifications outbox
-- ---------------------------------------------------------------------------
create table public.notifications (
  id uuid primary key default gen_random_uuid(),
  order_id uuid not null references public.orders (id) on delete cascade,
  channel public.notification_channel not null,
  template text not null,
  recipient text not null,
  payload jsonb not null default '{}'::jsonb,
  status public.notification_status not null default 'pending',
  attempts integer not null default 0 check (attempts >= 0),
  last_error text,
  provider_message_id text,
  -- e.g. "<order_id>:payment_confirmed:whatsapp" so a replayed event cannot queue twice.
  idempotency_key text not null unique,
  scheduled_at timestamptz not null default now(),
  sent_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

-- ---------------------------------------------------------------------------
-- Inventory audit and marketing
-- ---------------------------------------------------------------------------
create table public.stock_movements (
  id uuid primary key default gen_random_uuid(),
  product_id uuid not null references public.products (id) on delete cascade,
  delta integer not null check (delta <> 0),
  reason public.stock_movement_reason not null,
  order_id uuid references public.orders (id) on delete set null,
  actor_id uuid references auth.users (id) on delete set null,
  note text,
  created_at timestamptz not null default now()
);

create table public.newsletter_subscribers (
  id uuid primary key default gen_random_uuid(),
  email text not null check (email ~* '^[^@\s]+@[^@\s]+\.[^@\s]+$'),
  source text,
  confirmed_at timestamptz,
  created_at timestamptz not null default now()
);
create unique index newsletter_subscribers_email_key on public.newsletter_subscribers (lower(email));

-- ---------------------------------------------------------------------------
-- Indexes (foreign keys and the queries the storefront and admin will run)
-- ---------------------------------------------------------------------------
create index categories_parent_id_idx on public.categories (parent_id);
create index products_category_id_idx on public.products (category_id);
create index products_status_featured_idx on public.products (status, is_featured);
create index products_created_at_idx on public.products (created_at desc);
create index products_search_idx on public.products using gin (search);
create index products_name_trgm_idx on public.products using gin (name extensions.gin_trgm_ops);
create index product_images_product_idx on public.product_images (product_id, position);
create index orders_user_id_idx on public.orders (user_id);
create index orders_status_created_idx on public.orders (status, created_at desc);
create index orders_customer_phone_idx on public.orders (customer_phone);
create index orders_customer_email_idx on public.orders (lower(customer_email));
create index orders_delivery_zone_idx on public.orders (delivery_zone_id);
create index order_items_order_idx on public.order_items (order_id);
create index order_items_product_idx on public.order_items (product_id);
create index order_events_order_idx on public.order_events (order_id, created_at);
create index payments_order_idx on public.payments (order_id);
create index notifications_order_idx on public.notifications (order_id);
create index notifications_pending_idx on public.notifications (scheduled_at) where status = 'pending';
create index stock_movements_product_idx on public.stock_movements (product_id, created_at desc);
