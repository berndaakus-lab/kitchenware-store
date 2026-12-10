-- "Track your order": a customer looks up an order with its number and the phone number used at checkout.
--
-- Read-only, no table or column changes. Callable only by the server (service role), which rate limits it;
-- browsers can't call it. Order numbers run in sequence, so the phone must match too, and a wrong number or a
-- wrong phone both return nothing. It returns only what the tracking page shows: never the address, items,
-- amounts, name or email. Delivery details appear only once the order has been sent out.
-- To undo: drop the function.

create function public.track_order(p_order_number text, p_phone text)
returns table (
  order_number text,
  status public.order_status,
  placed_at timestamptz,
  paid_at timestamptz,
  prepared_at timestamptz,
  dispatched_at timestamptz,
  delivered_at timestamptz,
  closed_at timestamptz,
  delivery_zone_name text,
  dispatch_details text
)
language sql
stable
set search_path = ''
as $$
  select
    o.order_number,
    o.status,
    o.created_at,
    o.paid_at,
    (select min(e.created_at) from public.order_events e where e.order_id = o.id and e.to_status = 'processing'),
    o.dispatched_at,
    o.delivered_at,
    (select max(e.created_at) from public.order_events e where e.order_id = o.id and e.to_status in ('cancelled', 'refunded')),
    o.delivery_zone_name,
    case when o.status in ('dispatched', 'delivered') then o.dispatch_details end
  from public.orders o
  where o.order_number = upper(btrim(coalesce(p_order_number, '')))
    and o.customer_phone = btrim(coalesce(p_phone, ''))
    and btrim(coalesce(p_phone, '')) <> '';
$$;

revoke all on function public.track_order(text, text) from public, anon, authenticated;
grant execute on function public.track_order(text, text) to service_role;
