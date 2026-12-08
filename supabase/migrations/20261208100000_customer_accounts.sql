-- Phase 7: customer accounts.
--
-- Until now a signed-in customer could SELECT their own order rows. That includes the owner's private
-- note, the "needs attention" flag, the token hash and the notes written in the order history. With
-- public sign-up that matters, so customers get no direct access to the order tables at all. Dropping
-- the policy also closes order_items and order_events, whose policies follow the order's visibility.
-- Admins keep their own policy. The account pages read through my_orders() and the server.

drop policy orders_select_own on public.orders;

-- Attach guest orders to the signed-in customer. Matched on the CONFIRMED email address only: phone
-- numbers are never verified, so matching on them would show strangers each other's orders.
-- This relies on "Confirm email" being switched on in Supabase Auth (see docs/setup.md).
create function public.claim_my_orders()
returns integer
language plpgsql
security definer
set search_path = ''
as $$
declare
  me uuid := (select auth.uid());
  my_email text;
  claimed integer;
begin
  if me is null then
    raise exception 'Not signed in' using errcode = '42501';
  end if;

  select lower(u.email) into my_email
    from auth.users u
   where u.id = me and u.email_confirmed_at is not null;
  if my_email is null then
    return 0;
  end if;

  update public.orders
     set user_id = me
   where user_id is null and lower(customer_email) = my_email;
  get diagnostics claimed = row_count;
  return claimed;
end;
$$;

-- The signed-in customer's order history: only what the list shows, newest first.
create function public.my_orders()
returns table (
  order_number text,
  status public.order_status,
  total_minor integer,
  created_at timestamptz,
  first_item text,
  line_count integer
)
language sql
stable
security definer
set search_path = ''
as $$
  select o.order_number, o.status, o.total_minor, o.created_at,
         (select i.product_name from public.order_items i
           where i.order_id = o.id order by i.created_at, i.id limit 1),
         (select count(*)::integer from public.order_items i where i.order_id = o.id)
    from public.orders o
   where o.user_id = (select auth.uid())
   order by o.created_at desc
   limit 100;
$$;

revoke all on function public.claim_my_orders() from public, anon;
revoke all on function public.my_orders() from public, anon;
grant execute on function public.claim_my_orders() to authenticated;
grant execute on function public.my_orders() to authenticated;
