-- Phase 1: Row Level Security and explicit grants.
-- Default stance: nothing is readable or writable by the browser unless granted here.
-- The server-only service-role key bypasses RLS; it is used for guest order creation,
-- payment webhooks and notification sending, and never reaches client code.

alter table public.profiles enable row level security;
alter table public.categories enable row level security;
alter table public.products enable row level security;
alter table public.product_images enable row level security;
alter table public.delivery_zones enable row level security;
alter table public.orders enable row level security;
alter table public.order_items enable row level security;
alter table public.order_events enable row level security;
alter table public.payments enable row level security;
alter table public.webhook_events enable row level security;
alter table public.notifications enable row level security;
alter table public.stock_movements enable row level security;
alter table public.newsletter_subscribers enable row level security;

-- Start from zero, then grant only what is needed.
revoke all on all tables in schema public from anon, authenticated;
revoke all on all sequences in schema public from anon, authenticated;
revoke all on all functions in schema public from public;
grant execute on function public.is_admin() to anon, authenticated;

grant usage on schema public to anon, authenticated;

-- Public catalogue reads
grant select on public.categories, public.products, public.product_images, public.delivery_zones
  to anon, authenticated;

-- Signed-in users
grant select on public.profiles to authenticated;
-- role is deliberately absent: a user cannot promote themselves.
grant update (full_name, phone) on public.profiles to authenticated;

-- Admin-only writes (RLS below restricts these to is_admin())
grant insert, update, delete on public.categories, public.products, public.product_images, public.delivery_zones
  to authenticated;
grant select, update on public.orders to authenticated;
grant select on public.order_items, public.order_events, public.payments, public.notifications
  to authenticated;
grant select, insert on public.stock_movements to authenticated;

-- webhook_events and newsletter_subscribers: no grants. Server (service role) only.

-- ---------------------------------------------------------------------------
-- Policies
-- ---------------------------------------------------------------------------

-- profiles
create policy profiles_select_own_or_admin on public.profiles
  for select to authenticated
  using (id = (select auth.uid()) or public.is_admin());
create policy profiles_update_own on public.profiles
  for update to authenticated
  using (id = (select auth.uid()))
  with check (id = (select auth.uid()));

-- categories
create policy categories_public_read on public.categories
  for select to anon, authenticated using (is_active);
create policy categories_admin_all on public.categories
  for all to authenticated using (public.is_admin()) with check (public.is_admin());

-- products
create policy products_public_read on public.products
  for select to anon, authenticated using (status = 'active');
create policy products_admin_all on public.products
  for all to authenticated using (public.is_admin()) with check (public.is_admin());

-- product_images (visible when the parent product is visible to the caller)
create policy product_images_public_read on public.product_images
  for select to anon, authenticated
  using (exists (select 1 from public.products p where p.id = product_id and p.status = 'active'));
create policy product_images_admin_all on public.product_images
  for all to authenticated using (public.is_admin()) with check (public.is_admin());

-- delivery_zones
create policy delivery_zones_public_read on public.delivery_zones
  for select to anon, authenticated using (is_active);
create policy delivery_zones_admin_all on public.delivery_zones
  for all to authenticated using (public.is_admin()) with check (public.is_admin());

-- orders: customers read their own; admins read and update all. Creation is server-only.
create policy orders_select_own on public.orders
  for select to authenticated using (user_id = (select auth.uid()));
create policy orders_admin_select on public.orders
  for select to authenticated using (public.is_admin());
create policy orders_admin_update on public.orders
  for update to authenticated using (public.is_admin()) with check (public.is_admin());

-- order_items and order_events follow the visibility of their order.
create policy order_items_via_order on public.order_items
  for select to authenticated
  using (exists (select 1 from public.orders o where o.id = order_id));
create policy order_events_via_order on public.order_events
  for select to authenticated
  using (exists (select 1 from public.orders o where o.id = order_id));

-- payments, notifications: admin read only
create policy payments_admin_select on public.payments
  for select to authenticated using (public.is_admin());
create policy notifications_admin_select on public.notifications
  for select to authenticated using (public.is_admin());

-- stock_movements: admin read and insert
create policy stock_movements_admin_select on public.stock_movements
  for select to authenticated using (public.is_admin());
create policy stock_movements_admin_insert on public.stock_movements
  for insert to authenticated with check (public.is_admin());
