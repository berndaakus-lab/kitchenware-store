-- Delivery details: every order arrives with what the shop needs to send it, however it goes.
--
-- 1. Each delivery option says how it is sent: by a rider to the door, by a station (bus, VIP, STC,
--    trotro) to another town, or picked up at the shop. Existing options become "rider".
-- 2. Orders keep the extra answers from checkout. Every new column is optional and empty on old orders;
--    no existing column changes.
-- 3. create_order saves those answers. Prices, fees, totals, stock and payment are worked out exactly as
--    before: only the delivery answers are new.
-- 4. claim_notifications also hands out how and where an order goes, so messages can say "sent to
--    Kumasi" or "ready for collection". track_order also returns the delivery type and town (never the
--    address, station or phone numbers).

create type public.delivery_kind as enum ('rider', 'station', 'pickup');

alter table public.delivery_zones
  add column kind public.delivery_kind not null default 'rider';

alter table public.orders
  add column delivery_kind public.delivery_kind not null default 'rider',
  add column delivery_town text check (delivery_town is null or length(btrim(delivery_town)) between 1 and 80),
  add column delivery_station text check (delivery_station is null or length(btrim(delivery_station)) between 1 and 80),
  -- Ghana Post digital address, stored as GA-123-4567.
  add column delivery_digital_address text
    check (delivery_digital_address is null or delivery_digital_address ~ '^[A-Z]{2}-[0-9]{3,4}-[0-9]{3,4}$'),
  -- A map pin, only when the customer tapped "Use my current location".
  add column delivery_lat double precision check (delivery_lat is null or delivery_lat between -90 and 90),
  add column delivery_lng double precision check (delivery_lng is null or delivery_lng between -180 and 180),
  add column recipient_name text check (recipient_name is null or length(btrim(recipient_name)) between 1 and 120),
  add column recipient_phone text check (recipient_phone is null or recipient_phone ~ '^\+[1-9][0-9]{7,14}$'),
  add column alt_phone text check (alt_phone is null or alt_phone ~ '^\+[1-9][0-9]{7,14}$'),
  add column delivery_window text check (delivery_window is null or delivery_window in ('morning', 'afternoon', 'evening')),
  add constraint orders_delivery_pin_check check ((delivery_lat is null) = (delivery_lng is null)),
  add constraint orders_station_details_check
    check (delivery_kind <> 'station' or (delivery_town is not null and delivery_station is not null));

-- ---------------------------------------------------------------------------
-- create_order, now saving the delivery answers. Everything else is unchanged from 20261209100000.
--
-- p_delivery is an object with any of: kind, town, station, digital_address, lat, lng, recipient_name,
-- recipient_phone, alt_phone, window. The server checks each one first; the table checks above are the
-- backstop. "kind" is what the customer saw at checkout: if the shop changed the option since, the
-- order is refused with DELIVERY_CHANGED so the customer can look again.
-- ---------------------------------------------------------------------------
drop function public.create_order(jsonb, uuid, text, text, text, text, text, text, text, uuid, boolean);

create function public.create_order(
  p_items jsonb,
  p_zone_id uuid,
  p_customer_name text,
  p_customer_phone text,
  p_customer_email text,
  p_address text,
  p_instructions text,
  p_access_token_hash text,
  p_currency text default 'NGN',
  p_user_id uuid default null,
  p_notify boolean default true,
  p_delivery jsonb default '{}'::jsonb
)
returns table (
  out_id uuid,
  out_order_number text,
  out_subtotal_minor integer,
  out_delivery_fee_minor integer,
  out_total_minor integer
)
language plpgsql
security definer
set search_path = ''
as $$
declare
  line record;
  prod record;
  zone record;
  subtotal bigint := 0;
  fee integer;
  new_id uuid;
  new_number text;
  d jsonb := coalesce(p_delivery, '{}'::jsonb);
  d_town text;
  d_station text;
begin
  -- Shape of the request ----------------------------------------------------------------
  if jsonb_typeof(p_items) is distinct from 'array' or jsonb_array_length(p_items) = 0 then
    raise exception 'EMPTY_CART' using errcode = 'P0001';
  end if;
  if jsonb_array_length(p_items) > 50 then
    raise exception 'TOO_MANY_LINES' using errcode = 'P0001';
  end if;

  if exists (
    select 1 from jsonb_array_elements(p_items) e
     where jsonb_typeof(e) is distinct from 'object'
        or coalesce(e->>'product_id', '') !~* '^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$'
  ) then
    raise exception 'BAD_ITEM' using errcode = 'P0001';
  end if;

  if exists (
    select 1 from jsonb_array_elements(p_items) e
     where case when coalesce(e->>'quantity', '') ~ '^[0-9]{1,3}$'
                then (e->>'quantity')::integer not between 1 and 99
                else true end
  ) then
    raise exception 'BAD_QUANTITY' using errcode = 'P0001';
  end if;

  if coalesce(length(btrim(p_customer_name)), 0) not between 1 and 120
     or coalesce(length(btrim(p_address)), 0) not between 1 and 500
     or length(coalesce(p_instructions, '')) > 500
     or coalesce(length(p_access_token_hash), 0) <> 64
     or jsonb_typeof(d) is distinct from 'object' then
    raise exception 'BAD_INPUT' using errcode = 'P0001';
  end if;

  -- Lines: duplicates merged, each product checked and locked against changes ----------------
  for line in
    select (e->>'product_id')::uuid as product_id, sum((e->>'quantity')::integer)::integer as qty
      from jsonb_array_elements(p_items) e
     group by 1
     order by 1
  loop
    if line.qty > 99 then
      raise exception 'BAD_QUANTITY' using errcode = 'P0001', detail = line.product_id::text;
    end if;

    select p.price_minor, p.stock_quantity, p.track_inventory, p.is_available
      into prod
      from public.products p
     where p.id = line.product_id and p.status = 'active'
       for share;

    if not found or not prod.is_available then
      raise exception 'ITEM_UNAVAILABLE' using errcode = 'P0001', detail = line.product_id::text;
    end if;
    if prod.track_inventory and prod.stock_quantity < line.qty then
      raise exception 'INSUFFICIENT_STOCK' using errcode = 'P0001',
        detail = line.product_id::text, hint = greatest(prod.stock_quantity, 0)::text;
    end if;

    subtotal := subtotal + prod.price_minor::bigint * line.qty;
  end loop;

  if subtotal > 1000000000 then
    raise exception 'ORDER_TOO_LARGE' using errcode = 'P0001';
  end if;

  -- Delivery ---------------------------------------------------------------------------
  select z.id, z.name, z.fee_minor, z.free_over_minor, z.kind
    into zone
    from public.delivery_zones z
   where z.id = p_zone_id and z.is_active;
  if not found then
    raise exception 'BAD_ZONE' using errcode = 'P0001';
  end if;
  if d ? 'kind' and d->>'kind' is distinct from zone.kind::text then
    raise exception 'DELIVERY_CHANGED' using errcode = 'P0001';
  end if;
  fee := case when zone.free_over_minor is not null and subtotal >= zone.free_over_minor
              then 0 else zone.fee_minor end;

  -- Only the answers that belong to this way of sending are kept.
  d_town := case when zone.kind = 'station' then nullif(btrim(d->>'town'), '') end;
  d_station := case when zone.kind = 'station' then nullif(btrim(d->>'station'), '') end;
  if zone.kind = 'station' and (d_town is null or d_station is null) then
    raise exception 'BAD_DELIVERY' using errcode = 'P0001';
  end if;

  -- The order and its snapshots ------------------------------------------------------------
  insert into public.orders as o (
    user_id, access_token_hash, customer_name, customer_phone, customer_email,
    delivery_zone_id, delivery_zone_name, delivery_address, delivery_instructions,
    currency, subtotal_minor, delivery_fee_minor, total_minor, notify,
    delivery_kind, delivery_town, delivery_station, delivery_digital_address, delivery_lat, delivery_lng,
    recipient_name, recipient_phone, alt_phone, delivery_window
  ) values (
    p_user_id, p_access_token_hash, btrim(p_customer_name), p_customer_phone, nullif(btrim(p_customer_email), ''),
    zone.id, zone.name, btrim(p_address), nullif(btrim(p_instructions), ''),
    p_currency, subtotal::integer, fee, subtotal::integer + fee, coalesce(p_notify, true),
    zone.kind, d_town, d_station,
    case when zone.kind = 'rider' then nullif(btrim(d->>'digital_address'), '') end,
    case when zone.kind = 'rider' and d ? 'lat' and d ? 'lng' then (d->>'lat')::double precision end,
    case when zone.kind = 'rider' and d ? 'lat' and d ? 'lng' then (d->>'lng')::double precision end,
    nullif(btrim(d->>'recipient_name'), ''),
    nullif(btrim(d->>'recipient_phone'), ''),
    nullif(btrim(d->>'alt_phone'), ''),
    case when zone.kind = 'rider' then nullif(btrim(d->>'window'), '') end
  )
  returning o.id, o.order_number into new_id, new_number;

  insert into public.order_items (order_id, product_id, product_name, sku, image_path, unit_price_minor, quantity)
  select new_id, p.id, p.name, p.sku,
         (select pi.storage_path from public.product_images pi
           where pi.product_id = p.id order by pi.position, pi.created_at limit 1),
         p.price_minor, l.qty
    from (
      select (e->>'product_id')::uuid as product_id, sum((e->>'quantity')::integer)::integer as qty
        from jsonb_array_elements(p_items) e group by 1
    ) l
    join public.products p on p.id = l.product_id;

  return query select new_id, new_number, subtotal::integer, fee, subtotal::integer + fee;
end;
$$;

revoke all on function public.create_order(jsonb, uuid, text, text, text, text, text, text, text, uuid, boolean, jsonb) from public, anon, authenticated;
grant execute on function public.create_order(jsonb, uuid, text, text, text, text, text, text, text, uuid, boolean, jsonb) to service_role;

-- ---------------------------------------------------------------------------
-- claim_notifications, now also handing out how and where the order goes. Otherwise unchanged.
-- ---------------------------------------------------------------------------
drop function public.claim_notifications(integer);

create function public.claim_notifications(p_limit integer default 20)
returns table (
  out_id uuid,
  out_channel public.notification_channel,
  out_template text,
  out_recipient text,
  out_order_number text,
  out_customer_name text,
  out_total_minor integer,
  out_currency text,
  out_dispatch_details text,
  out_delivery_kind public.delivery_kind,
  out_delivery_town text,
  out_delivery_station text
)
language plpgsql
security definer
set search_path = ''
as $$
begin
  update public.notifications n
     set status = 'failed', last_error = coalesce(n.last_error, 'Gave up after 5 attempts')
   where n.status = 'pending' and n.scheduled_at <= now() and n.attempts >= 5;

  update public.notifications n
     set status = 'skipped', last_error = s.reason
    from (
      select m.id,
             case
               when m.scheduled_at < now() - interval '24 hours' or m.created_at < now() - interval '48 hours' then 'Too old to send'
               when m.recipient <> 'owner' and not o.notify then 'Customer asked for no messages'
               when m.recipient <> 'owner' and exists (select 1 from public.notification_opt_outs x where x.phone = m.recipient)
                 then 'Number opted out'
               when m.recipient <> 'owner' and o.status in ('cancelled', 'refunded') then 'Order cancelled or refunded'
               when m.template = 'order_received' and o.status <> 'pending_payment' then 'Already paid'
               when m.template = 'processing' and o.status in ('dispatched', 'delivered') then 'Overtaken by a later update'
             end as reason
        from public.notifications m
        join public.orders o on o.id = m.order_id
       where m.status = 'pending' and m.scheduled_at <= now()
    ) s
   where s.id = n.id and s.reason is not null;

  return query
  with due as (
    select n.id from public.notifications n
     where n.status = 'pending' and n.scheduled_at <= now()
     order by n.scheduled_at
     limit least(greatest(coalesce(p_limit, 20), 1), 50)
       for update skip locked
  ), leased as (
    update public.notifications n
       set attempts = n.attempts + 1, scheduled_at = now() + interval '5 minutes'
      from due
     where n.id = due.id
    returning n.id, n.order_id, n.channel, n.template, n.recipient
  )
  select l.id, l.channel, l.template, l.recipient,
         o.order_number, o.customer_name, o.total_minor, o.currency, o.dispatch_details,
         o.delivery_kind, o.delivery_town, o.delivery_station
    from leased l
    join public.orders o on o.id = l.order_id;
end;
$$;

revoke all on function public.claim_notifications(integer) from public, anon, authenticated;
grant execute on function public.claim_notifications(integer) to service_role;

-- ---------------------------------------------------------------------------
-- track_order, now also returning the delivery type and town. Otherwise unchanged from 20261213100000.
-- ---------------------------------------------------------------------------
drop function public.track_order(text, text);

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
  dispatch_details text,
  delivery_kind public.delivery_kind,
  delivery_town text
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
    case when o.status in ('dispatched', 'delivered') then o.dispatch_details end,
    o.delivery_kind,
    o.delivery_town
  from public.orders o
  where o.order_number = upper(btrim(coalesce(p_order_number, '')))
    and o.customer_phone = btrim(coalesce(p_phone, ''))
    and btrim(coalesce(p_phone, '')) <> '';
$$;

revoke all on function public.track_order(text, text) from public, anon, authenticated;
grant execute on function public.track_order(text, text) to service_role;
