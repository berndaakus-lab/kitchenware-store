-- Read-only figures for the admin Overview and Inventory screens: the daily sales trend, how this period
-- compares with the one before it, best sellers, recent order activity and recent stock changes.
--
-- Nothing here changes a table or a column. Every function follows admin_dashboard():
--   * it returns rows only to a signed-in admin (the `where public.is_admin()` gate; anyone else gets nothing),
--   * it is not callable by visitors (revoked from public and anon),
--   * "sales" means money received for orders that were not cancelled or refunded,
--   * days are Ghana days.
-- To undo: drop the five functions. Nothing else depends on them.

-- One row per Ghana day, oldest first, including days with no sales (they show as zero).
create function public.admin_sales_daily(p_days integer default 30)
returns table (day date, paid_orders bigint, sales_minor bigint)
language sql
stable
set search_path = ''
as $$
  with bounds as (
    select least(greatest(coalesce(p_days, 30), 1), 90) as n,
           (now() at time zone 'Africa/Accra')::date as today
  ),
  days as (
    select (b.today - g)::date as d
      from bounds b, generate_series(0, b.n - 1) as g
  ),
  sales as (
    select (o.paid_at at time zone 'Africa/Accra')::date as d, o.total_minor
      from public.orders o
     where o.payment_status = 'paid'
       and o.status not in ('cancelled', 'refunded')
       and o.paid_at is not null
  )
  select days.d, count(sales.d)::bigint, coalesce(sum(sales.total_minor), 0)::bigint
    from days
    left join sales on sales.d = days.d
   where public.is_admin()
   group by days.d
   order by days.d;
$$;

-- What to compare today, the last 7 days and the last 30 days against. Today is compared with the same
-- weekday last week up to the same time of day, so a quiet morning is not judged against a whole day.
create function public.admin_sales_change()
returns table (prev_today_minor bigint, prev_7d_minor bigint, prev_30d_minor bigint)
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
    (select coalesce(sum(total_minor), 0)::bigint from sales, day
      where paid_at >= day.today - interval '7 days' and paid_at < now() - interval '7 days'),
    (select coalesce(sum(total_minor), 0)::bigint from sales, day
      where paid_at >= day.today - interval '13 days' and paid_at < day.today - interval '6 days'),
    (select coalesce(sum(total_minor), 0)::bigint from sales, day
      where paid_at >= day.today - interval '59 days' and paid_at < day.today - interval '29 days')
  where public.is_admin();
$$;

-- Best sellers over the last p_days Ghana days, by units sold. Grouped by the name saved on the order, so a
-- product that was later removed still counts. Revenue is item totals only (delivery fees are left out).
create function public.admin_best_sellers(p_days integer default 30, p_limit integer default 5)
returns table (product_name text, units bigint, revenue_minor bigint)
language sql
stable
set search_path = ''
as $$
  with day as (
    select date_trunc('day', now() at time zone 'Africa/Accra') at time zone 'Africa/Accra' as today
  )
  select i.product_name, sum(i.quantity)::bigint, sum(i.line_total_minor)::bigint
    from public.order_items i
    join public.orders o on o.id = i.order_id
    cross join day
   where public.is_admin()
     and o.payment_status = 'paid'
     and o.status not in ('cancelled', 'refunded')
     and o.paid_at >= day.today - ((least(greatest(coalesce(p_days, 30), 1), 90) - 1) * interval '1 day')
   group by i.product_name
   order by sum(i.quantity) desc, sum(i.line_total_minor) desc, i.product_name
   limit least(greatest(coalesce(p_limit, 5), 1), 20);
$$;

-- The newest order events across the shop. by_staff is true when a signed-in person made the change, false
-- when it happened automatically (an order placed, a payment confirmed).
create function public.admin_recent_activity(p_limit integer default 8)
returns table (
  at timestamptz,
  order_id uuid,
  order_number text,
  customer_name text,
  to_status public.order_status,
  by_staff boolean
)
language sql
stable
set search_path = ''
as $$
  select e.created_at, o.id, o.order_number, o.customer_name, e.to_status, (e.actor_id is not null)
    from public.order_events e
    join public.orders o on o.id = e.order_id
   where public.is_admin()
   order by e.created_at desc
   limit least(greatest(coalesce(p_limit, 8), 1), 30);
$$;

-- The newest stock changes across all products (the product page only shows the last few for one product).
create function public.admin_recent_stock_changes(p_limit integer default 10)
returns table (at timestamptz, product_id uuid, product_name text, delta integer, reason text, note text)
language sql
stable
set search_path = ''
as $$
  select m.created_at, p.id, p.name, m.delta, m.reason::text, m.note
    from public.stock_movements m
    join public.products p on p.id = m.product_id
   where public.is_admin()
   order by m.created_at desc
   limit least(greatest(coalesce(p_limit, 10), 1), 50);
$$;

revoke all on function public.admin_sales_daily(integer) from public, anon;
revoke all on function public.admin_sales_change() from public, anon;
revoke all on function public.admin_best_sellers(integer, integer) from public, anon;
revoke all on function public.admin_recent_activity(integer) from public, anon;
revoke all on function public.admin_recent_stock_changes(integer) from public, anon;
grant execute on function public.admin_sales_daily(integer) to authenticated;
grant execute on function public.admin_sales_change() to authenticated;
grant execute on function public.admin_best_sellers(integer, integer) to authenticated;
grant execute on function public.admin_recent_activity(integer) to authenticated;
grant execute on function public.admin_recent_stock_changes(integer) to authenticated;
