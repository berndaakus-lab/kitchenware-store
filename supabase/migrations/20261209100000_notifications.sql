-- Phase 8: order notifications by SMS and WhatsApp.
--
-- Messages are queued by a trigger in the same transaction as the change they announce, so none is
-- lost and every path (checkout, payment webhook, admin screens) is covered. A unique key per order,
-- message and channel means a replayed event cannot queue a second copy. The app's sender claims due
-- rows, calls the provider and records the outcome; failures are retried with growing gaps.

-- The customer's choice at checkout, and a standing "stop" for a phone number.
alter table public.orders add column notify boolean not null default true;

create table public.notification_opt_outs (
  phone text primary key check (phone ~ '^\+[1-9][0-9]{7,14}$'),
  created_at timestamptz not null default now()
);
alter table public.notification_opt_outs enable row level security;
revoke all on public.notification_opt_outs from anon, authenticated;
grant select on public.notification_opt_outs to authenticated;
create policy notification_opt_outs_admin_select on public.notification_opt_outs
  for select to authenticated using (public.is_admin());

create index notifications_recipient_idx on public.notifications (recipient, template, created_at);

-- ---------------------------------------------------------------------------
-- Queueing
-- ---------------------------------------------------------------------------
-- recipient 'owner' stands for the shop owner; the sender fills in the number from its settings.
create function public.queue_notification(
  p_order_id uuid,
  p_template text,
  p_recipient text,
  p_channel public.notification_channel,
  p_delay interval default interval '0',
  p_skip_reason text default null
)
returns void
language sql
security definer
set search_path = ''
as $$
  insert into public.notifications (order_id, channel, template, recipient, idempotency_key, scheduled_at, status, last_error)
  values (
    p_order_id, p_channel, p_template, p_recipient,
    p_order_id::text || ':' || p_template || ':' || p_channel::text,
    now() + p_delay,
    case when p_skip_reason is null then 'pending' else 'skipped' end::public.notification_status,
    p_skip_reason
  )
  on conflict (idempotency_key) do nothing;
$$;

create function public.queue_order_notifications()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  template text;
  capped text;
  ch public.notification_channel;
begin
  if tg_op = 'INSERT' then
    -- Anyone can type any phone number into a checkout, so unpaid-order messages are capped per number.
    -- They also wait 15 minutes: someone who pays straight away only hears that the payment arrived.
    if (select count(*) from public.notifications n
         where n.recipient = new.customer_phone and n.template = 'order_received' and n.channel = 'sms'
           and n.status <> 'skipped' and n.created_at > now() - interval '24 hours') >= 3 then
      capped := 'Daily limit for this number';
    end if;
    foreach ch in array array['sms', 'whatsapp']::public.notification_channel[] loop
      perform public.queue_notification(new.id, 'order_received', new.customer_phone, ch, interval '15 minutes', capped);
    end loop;
    return null;
  end if;

  if new.status is distinct from old.status then
    template := case new.status
      when 'paid' then 'payment_confirmed'
      when 'processing' then 'processing'
      when 'dispatched' then 'dispatched'
      when 'delivered' then 'delivered'
    end;
    if template is not null then
      foreach ch in array array['sms', 'whatsapp']::public.notification_channel[] loop
        perform public.queue_notification(new.id, template, new.customer_phone, ch);
      end loop;
    end if;
  end if;

  if new.payment_status = 'paid' and old.payment_status is distinct from 'paid' then
    perform public.queue_notification(new.id, 'owner_new_order', 'owner', 'sms');
  end if;
  if new.needs_attention and not old.needs_attention then
    perform public.queue_notification(new.id, 'owner_attention', 'owner', 'sms');
  end if;
  return null;
end;
$$;

create trigger orders_queue_notifications after insert or update on public.orders
  for each row execute function public.queue_order_notifications();

-- ---------------------------------------------------------------------------
-- Sending
-- ---------------------------------------------------------------------------
-- Hands out due messages. Anything that should no longer go is closed with the reason first. A claimed
-- row is leased for five minutes, so a second run cannot take it, and a crashed run gives it back.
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
  out_dispatch_details text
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
         o.order_number, o.customer_name, o.total_minor, o.currency, o.dispatch_details
    from leased l
    join public.orders o on o.id = l.order_id;
end;
$$;

-- Records how a claimed message went. 'retry' waits 1, 5, 30 then 120 minutes and gives up after 5 attempts.
create function public.finish_notification(p_id uuid, p_result text, p_message_id text default null, p_error text default null)
returns void
language sql
security definer
set search_path = ''
as $$
  update public.notifications n
     set status = case
                    when p_result in ('sent', 'skipped', 'failed') then p_result
                    when n.attempts >= 5 then 'failed'
                    else 'pending'
                  end::public.notification_status,
         scheduled_at = case when p_result = 'retry'
                             then now() + case n.attempts when 1 then interval '1 minute' when 2 then interval '5 minutes'
                                                          when 3 then interval '30 minutes' else interval '2 hours' end
                             else n.scheduled_at end,
         sent_at = case when p_result = 'sent' then now() end,
         provider_message_id = p_message_id,
         last_error = left(p_error, 300)
   where n.id = p_id and n.status = 'pending';
$$;

-- ---------------------------------------------------------------------------
-- Opting out
-- ---------------------------------------------------------------------------
-- From the customer's order page: the server has already checked they may act on the order.
create function public.stop_order_messages(p_order_number text, p_token_hash text)
returns boolean
language plpgsql
security definer
set search_path = ''
as $$
declare
  number_to_stop text;
begin
  select o.customer_phone into number_to_stop from public.orders o
   where o.order_number = p_order_number and o.access_token_hash = p_token_hash;
  if number_to_stop is null then
    return false;
  end if;
  insert into public.notification_opt_outs (phone) values (number_to_stop) on conflict do nothing;
  return true;
end;
$$;

-- Only the owner can turn messages back on, so nobody can re-enable them for someone else's number.
create function public.admin_set_opt_out(p_phone text, p_opted_out boolean)
returns void
language plpgsql
security definer
set search_path = ''
as $$
begin
  if not public.is_admin() then
    raise exception 'Not authorised' using errcode = '42501';
  end if;
  if p_opted_out then
    insert into public.notification_opt_outs (phone) values (p_phone) on conflict do nothing;
  else
    delete from public.notification_opt_outs where phone = p_phone;
  end if;
end;
$$;

revoke all on function public.queue_notification(uuid, text, text, public.notification_channel, interval, text) from public, anon, authenticated;
revoke all on function public.queue_order_notifications() from public, anon, authenticated;
revoke all on function public.claim_notifications(integer) from public, anon, authenticated;
revoke all on function public.finish_notification(uuid, text, text, text) from public, anon, authenticated;
revoke all on function public.stop_order_messages(text, text) from public, anon, authenticated;
revoke all on function public.admin_set_opt_out(text, boolean) from public, anon;
grant execute on function public.claim_notifications(integer) to service_role;
grant execute on function public.finish_notification(uuid, text, text, text) to service_role;
grant execute on function public.stop_order_messages(text, text) to service_role;
grant execute on function public.admin_set_opt_out(text, boolean) to authenticated;

-- ---------------------------------------------------------------------------
-- create_order again, now recording the customer's choice about messages. Otherwise unchanged.
-- ---------------------------------------------------------------------------
drop function public.create_order(jsonb, uuid, text, text, text, text, text, text, text, uuid);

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
  p_notify boolean default true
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
    currency, subtotal_minor, delivery_fee_minor, total_minor, notify
  ) values (
    p_user_id, p_access_token_hash, btrim(p_customer_name), p_customer_phone, nullif(btrim(p_customer_email), ''),
    zone.id, zone.name, btrim(p_address), nullif(btrim(p_instructions), ''),
    p_currency, subtotal::integer, fee, subtotal::integer + fee, coalesce(p_notify, true)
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

revoke all on function public.create_order(jsonb, uuid, text, text, text, text, text, text, text, uuid, boolean) from public, anon, authenticated;
grant execute on function public.create_order(jsonb, uuid, text, text, text, text, text, text, text, uuid, boolean) to service_role;
