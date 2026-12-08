-- Phase 6: the owner's order handling, customers and dashboard figures.
--
-- Until now an admin could update any column of an order directly. That includes totals and
-- payment_status, which only the payment functions should ever set. Direct updates are now
-- removed: every change goes through the functions below, which check is_admin() themselves,
-- allow only sensible status moves and keep the history.

revoke update on public.orders from authenticated;
drop policy orders_admin_update on public.orders;

-- History rows can now carry the owner's note. The note is passed for one transaction only.
create or replace function public.log_order_status()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  if tg_op = 'INSERT' then
    insert into public.order_events (order_id, actor_id, from_status, to_status)
    values (new.id, (select auth.uid()), null, new.status);
  elsif new.status is distinct from old.status then
    insert into public.order_events (order_id, actor_id, from_status, to_status, note)
    values (new.id, (select auth.uid()), old.status, new.status,
            nullif(current_setting('app.order_note', true), ''));
  end if;
  return null;
end;
$$;

-- Move an order to its next status. Raises:
--   42501 not an admin, P0002 no such order, BAD_TRANSITION, NOTE_REQUIRED (cancelling or
--   refunding an order that has been paid needs a reason).
-- Returns true when items were put back into stock.
create function public.admin_set_order_status(
  p_order_id uuid,
  p_to public.order_status,
  p_note text default null,
  p_dispatch_details text default null,
  p_restock boolean default false
)
returns boolean
language plpgsql
security definer
set search_path = ''
as $$
declare
  ord public.orders%rowtype;
  item record;
  allowed boolean;
  restocked boolean := false;
  note text := nullif(trim(coalesce(p_note, '')), '');
begin
  if not public.is_admin() then
    raise exception 'Not authorised' using errcode = '42501';
  end if;

  select * into ord from public.orders where id = p_order_id for update;
  if not found then
    raise exception 'Order not found' using errcode = 'P0002';
  end if;

  -- "paid" is never set here: only a verified Paystack payment can do that.
  allowed := case ord.status
    when 'pending_payment' then p_to = 'cancelled'
    when 'paid'            then p_to in ('processing', 'dispatched', 'cancelled', 'refunded')
    when 'processing'      then p_to in ('dispatched', 'cancelled', 'refunded')
    when 'dispatched'      then p_to in ('delivered', 'refunded')
    when 'delivered'       then p_to = 'refunded'
    when 'cancelled'       then p_to = 'refunded' and ord.payment_status = 'paid'
    else false
  end;
  if not coalesce(allowed, false) then
    raise exception 'BAD_TRANSITION' using errcode = 'P0001';
  end if;
  if p_to in ('cancelled', 'refunded') and ord.payment_status = 'paid' and note is null then
    raise exception 'NOTE_REQUIRED' using errcode = 'P0001';
  end if;

  perform set_config('app.order_note', coalesce(left(note, 500), ''), true);
  update public.orders
     set status = p_to,
         payment_status = case when p_to = 'refunded' then 'refunded'::public.order_payment_status else payment_status end,
         dispatch_details = coalesce(left(nullif(trim(coalesce(p_dispatch_details, '')), ''), 500), dispatch_details),
         needs_attention = case when p_to = 'refunded' then false else needs_attention end
   where id = ord.id;
  perform set_config('app.order_note', '', true);

  -- Reverse exactly what the sale took, and only once.
  if p_restock and p_to in ('cancelled', 'refunded')
     and not exists (select 1 from public.stock_movements m where m.order_id = ord.id and m.reason = 'return')
  then
    for item in
      select m.product_id, (-sum(m.delta))::integer as qty
        from public.stock_movements m
       where m.order_id = ord.id and m.reason = 'sale'
       group by m.product_id
       order by m.product_id
    loop
      update public.products set stock_quantity = stock_quantity + item.qty where id = item.product_id;
      insert into public.stock_movements (product_id, delta, reason, order_id, actor_id, note)
      values (item.product_id, item.qty, 'return', ord.id, (select auth.uid()), 'Order ' || ord.order_number || ' ' || p_to);
      restocked := true;
    end loop;
  end if;

  return restocked;
end;
$$;

-- The owner's private note, the delivery details the customer sees, and clearing the "needs attention" flag.
create function public.admin_update_order(
  p_order_id uuid,
  p_admin_note text,
  p_dispatch_details text,
  p_resolve boolean default false
)
returns void
language plpgsql
security definer
set search_path = ''
as $$
begin
  if not public.is_admin() then
    raise exception 'Not authorised' using errcode = '42501';
  end if;
  update public.orders
     set admin_note = left(nullif(trim(coalesce(p_admin_note, '')), ''), 2000),
         dispatch_details = left(nullif(trim(coalesce(p_dispatch_details, '')), ''), 500),
         needs_attention = case when p_resolve then false else needs_attention end
   where id = p_order_id;
  if not found then
    raise exception 'Order not found' using errcode = 'P0002';
  end if;
end;
$$;

-- Customers are the phone numbers that have ordered (accounts arrive in Phase 7). Runs as the caller,
-- so Row Level Security applies on top of the explicit admin check.
create function public.admin_customers(p_query text default null, p_limit integer default 25, p_offset integer default 0)
returns table (
  latest_order_id uuid,
  name text,
  phone text,
  email text,
  order_count bigint,
  spent_minor bigint,
  last_order_at timestamptz,
  total_count bigint
)
language sql
stable
set search_path = ''
as $$
  with c as (
    select (array_agg(o.id order by o.created_at desc))[1] as latest_order_id,
           (array_agg(o.customer_name order by o.created_at desc))[1] as name,
           o.customer_phone as phone,
           (array_agg(o.customer_email order by o.created_at desc) filter (where o.customer_email is not null))[1] as email,
           count(*) as order_count,
           coalesce(sum(o.total_minor) filter (where o.payment_status = 'paid' and o.status not in ('cancelled', 'refunded')), 0)::bigint as spent_minor,
           max(o.created_at) as last_order_at
      from public.orders o
     where public.is_admin()
     group by o.customer_phone
  )
  select c.*, count(*) over () as total_count
    from c
   where nullif(trim(coalesce(p_query, '')), '') is null
      or strpos(lower(c.name), lower(trim(p_query))) > 0
      or strpos(lower(coalesce(c.email, '')), lower(trim(p_query))) > 0
      or (regexp_replace(p_query, '[^0-9]', '', 'g') <> ''
          and strpos(c.phone, ltrim(regexp_replace(p_query, '[^0-9]', '', 'g'), '0')) > 0)
   order by c.last_order_at desc
   limit least(greatest(coalesce(p_limit, 25), 1), 100)
  offset greatest(coalesce(p_offset, 0), 0);
$$;

-- Dashboard figures. "Sales" is money received for orders that were not cancelled or refunded.
-- Days are Ghana days.
create function public.admin_dashboard()
returns table (
  to_fulfil bigint,
  awaiting_payment bigint,
  needs_attention bigint,
  on_the_way bigint,
  sales_today_minor bigint,
  sales_7d_minor bigint,
  sales_30d_minor bigint,
  paid_orders_30d bigint,
  customers bigint
)
language sql
stable
set search_path = ''
as $$
  with day as (
    select date_trunc('day', now() at time zone 'Africa/Accra') at time zone 'Africa/Accra' as today
  ),
  sales as (
    select o.total_minor, o.paid_at
      from public.orders o
     where o.payment_status = 'paid' and o.status not in ('cancelled', 'refunded')
  )
  select
    (select count(*) from public.orders where status in ('paid', 'processing')),
    (select count(*) from public.orders where status = 'pending_payment'),
    (select count(*) from public.orders where needs_attention),
    (select count(*) from public.orders where status = 'dispatched'),
    (select coalesce(sum(total_minor), 0)::bigint from sales, day where paid_at >= day.today),
    (select coalesce(sum(total_minor), 0)::bigint from sales, day where paid_at >= day.today - interval '6 days'),
    (select coalesce(sum(total_minor), 0)::bigint from sales, day where paid_at >= day.today - interval '29 days'),
    (select count(*) from sales, day where paid_at >= day.today - interval '29 days'),
    (select count(distinct customer_phone) from public.orders)
  where public.is_admin();
$$;

revoke all on function public.admin_set_order_status(uuid, public.order_status, text, text, boolean) from public, anon;
revoke all on function public.admin_update_order(uuid, text, text, boolean) from public, anon;
revoke all on function public.admin_customers(text, integer, integer) from public, anon;
revoke all on function public.admin_dashboard() from public, anon;
grant execute on function public.admin_set_order_status(uuid, public.order_status, text, text, boolean) to authenticated;
grant execute on function public.admin_update_order(uuid, text, text, boolean) to authenticated;
grant execute on function public.admin_customers(text, integer, integer) to authenticated;
grant execute on function public.admin_dashboard() to authenticated;
