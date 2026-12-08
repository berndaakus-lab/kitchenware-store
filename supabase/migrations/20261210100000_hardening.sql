-- Phase 9: rate limiting and clearing out abandoned orders.

-- Counters live in the database because serverless instances share no memory. Keys are hashes,
-- so no network addresses or email addresses are stored.
create table public.rate_limits (
  key text not null,
  window_start timestamptz not null,
  hits integer not null default 1,
  primary key (key, window_start)
);
alter table public.rate_limits enable row level security;
revoke all on public.rate_limits from anon, authenticated;

-- Counts one attempt and says whether it is within the limit for the current fixed window.
create function public.hit_rate_limit(p_key text, p_limit integer, p_window_seconds integer)
returns boolean
language sql
security definer
set search_path = ''
as $$
  insert into public.rate_limits as r (key, window_start)
  values (p_key, to_timestamp(floor(extract(epoch from now()) / p_window_seconds) * p_window_seconds))
  on conflict (key, window_start) do update set hits = r.hits + 1
  returning hits <= p_limit;
$$;

-- Orders nobody paid for are cancelled after a few days, so "awaiting payment" stays meaningful.
-- An order with recent payment activity, or one the owner needs to look at, is left alone. If money
-- still arrives for a cancelled order, confirm_payment flags it and the owner is alerted.
create function public.expire_unpaid_orders(p_days integer default 3)
returns integer
language plpgsql
security definer
set search_path = ''
as $$
declare
  expired integer;
begin
  perform set_config('app.order_note', 'Cancelled automatically: not paid', true);
  update public.orders o
     set status = 'cancelled'
   where o.status = 'pending_payment'
     and o.payment_status <> 'paid'
     and not o.needs_attention
     and o.created_at < now() - make_interval(days => greatest(p_days, 1))
     and not exists (
       select 1 from public.payments p
        where p.order_id = o.id and (p.status = 'success' or p.updated_at > now() - interval '24 hours')
     );
  get diagnostics expired = row_count;
  perform set_config('app.order_note', '', true);

  delete from public.rate_limits where window_start < now() - interval '2 days';
  return expired;
end;
$$;

revoke all on function public.hit_rate_limit(text, integer, integer) from public, anon, authenticated;
revoke all on function public.expire_unpaid_orders(integer) from public, anon, authenticated;
grant execute on function public.hit_rate_limit(text, integer, integer) to service_role;
grant execute on function public.expire_unpaid_orders(integer) to service_role;
