-- Phase 4: atomic guest checkout.
-- create_order is the only way an order comes into existence. It prices everything itself from
-- the catalogue: the caller supplies product ids, quantities and a delivery zone, never prices,
-- fees or totals, so a tampered request cannot change what is charged.
--
-- Stock is checked here and decremented when payment is confirmed (Phase 5), so an unpaid order
-- never holds stock. Everything happens in one transaction: any failure leaves no partial rows.
-- Execution is limited to the service role (the server); browsers cannot call it.
--
-- Failures raise errors whose message is a stable code the server maps to friendly text:
--   EMPTY_CART, TOO_MANY_LINES, BAD_ITEM, BAD_QUANTITY, ITEM_UNAVAILABLE, INSUFFICIENT_STOCK,
--   BAD_ZONE, BAD_INPUT, ORDER_TOO_LARGE. DETAIL carries the product id where one applies,
--   and HINT carries the quantity still available for INSUFFICIENT_STOCK.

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
  p_user_id uuid default null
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
     or coalesce(length(p_access_token_hash), 0) <> 64 then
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
  select z.id, z.name, z.fee_minor, z.free_over_minor
    into zone
    from public.delivery_zones z
   where z.id = p_zone_id and z.is_active;
  if not found then
    raise exception 'BAD_ZONE' using errcode = 'P0001';
  end if;
  fee := case when zone.free_over_minor is not null and subtotal >= zone.free_over_minor
              then 0 else zone.fee_minor end;

  -- The order and its snapshots ------------------------------------------------------------
  insert into public.orders as o (
    user_id, access_token_hash, customer_name, customer_phone, customer_email,
    delivery_zone_id, delivery_zone_name, delivery_address, delivery_instructions,
    currency, subtotal_minor, delivery_fee_minor, total_minor
  ) values (
    p_user_id, p_access_token_hash, btrim(p_customer_name), p_customer_phone, nullif(btrim(p_customer_email), ''),
    zone.id, zone.name, btrim(p_address), nullif(btrim(p_instructions), ''),
    p_currency, subtotal::integer, fee, subtotal::integer + fee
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

revoke all on function public.create_order(jsonb, uuid, text, text, text, text, text, text, text, uuid) from public, anon, authenticated;
grant execute on function public.create_order(jsonb, uuid, text, text, text, text, text, text, text, uuid) to service_role;
