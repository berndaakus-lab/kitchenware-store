-- Phase 5: payment confirmation.
-- Both functions are service-role only: the Paystack webhook and the return-page verification call them
-- after checking the payment with Paystack. They are idempotent, so a replayed webhook, a verify that
-- races a webhook, or a double click changes nothing the second time.

-- Result codes returned by confirm_payment:
--   confirmed          order marked paid, stock taken
--   already_confirmed  this payment was already confirmed earlier (replay): nothing changed
--   amount_mismatch    Paystack reports a different amount or currency: order flagged, not marked paid
--   duplicate_payment  the order was already paid by another payment: order flagged for a refund
--   order_not_payable  the order was cancelled before this payment arrived: order flagged
--   unknown_reference  no payment with this reference

create function public.confirm_payment(
  p_reference text,
  p_amount_minor integer,
  p_currency text,
  p_transaction_id text,
  p_gateway_response text,
  p_raw jsonb
)
returns table (out_result text, out_order_id uuid, out_order_number text, out_stock_changed boolean)
language plpgsql
security definer
set search_path = ''
as $$
declare
  pay public.payments%rowtype;
  ord public.orders%rowtype;
  line record;
  have integer;
  take integer;
  shortfall text := '';
begin
  select * into pay from public.payments where reference = p_reference for update;
  if not found then
    return query select 'unknown_reference'::text, null::uuid, null::text, false;
    return;
  end if;

  select * into ord from public.orders where id = pay.order_id for update;

  if pay.status = 'success' then
    return query select 'already_confirmed'::text, ord.id, ord.order_number, false;
    return;
  end if;

  -- The amount paid must be exactly what we asked for.
  if p_amount_minor is distinct from pay.amount_minor or upper(coalesce(p_currency, '')) <> pay.currency then
    update public.payments
       set status = 'failed',
           provider_transaction_id = coalesce(p_transaction_id, provider_transaction_id),
           gateway_response = 'Amount mismatch: Paystack reported ' || coalesce(p_amount_minor::text, '?') || ' '
             || coalesce(p_currency, '?') || ', expected ' || pay.amount_minor || ' ' || pay.currency,
           raw = p_raw
     where id = pay.id;
    -- Checked again on every verify, so the note is added only once per payment.
    update public.orders
       set needs_attention = true,
           admin_note = case when coalesce(admin_note, '') like '%' || p_reference || '%' then admin_note
             else concat_ws(E'\n', nullif(admin_note, ''),
               'Payment ' || p_reference || ' does not match the order total. Check Paystack before shipping.') end
     where id = ord.id;
    return query select 'amount_mismatch'::text, ord.id, ord.order_number, false;
    return;
  end if;

  -- Money has arrived. Record the payment whatever state the order is in.
  update public.payments
     set status = 'success',
         provider_transaction_id = coalesce(p_transaction_id, provider_transaction_id),
         gateway_response = p_gateway_response,
         raw = p_raw,
         paid_at = now()
   where id = pay.id;

  if ord.payment_status = 'paid' then
    update public.orders
       set needs_attention = true,
           admin_note = concat_ws(E'\n', nullif(admin_note, ''),
             'Paid twice: payment ' || p_reference || ' arrived after the order was already paid. Refund it in Paystack.')
     where id = ord.id;
    return query select 'duplicate_payment'::text, ord.id, ord.order_number, false;
    return;
  end if;

  if ord.status <> 'pending_payment' then
    update public.orders
       set needs_attention = true,
           admin_note = concat_ws(E'\n', nullif(admin_note, ''),
             'Payment ' || p_reference || ' arrived for an order that is ' || ord.status || '. Refund it in Paystack or reopen the order.')
     where id = ord.id;
    return query select 'order_not_payable'::text, ord.id, ord.order_number, false;
    return;
  end if;

  -- Take stock. Products are locked in id order so two payments never deadlock.
  for line in
    select oi.product_id, sum(oi.quantity)::integer as qty
      from public.order_items oi
     where oi.order_id = ord.id and oi.product_id is not null
     group by oi.product_id
     order by oi.product_id
  loop
    select p.stock_quantity into have
      from public.products p
     where p.id = line.product_id and p.track_inventory
     for update;
    if not found then continue; end if;  -- product removed or not tracked

    take := least(have, line.qty);
    if take < line.qty then
      shortfall := shortfall || E'\n' || 'Short on stock: wanted ' || line.qty || ', had ' || have
        || ' (product ' || line.product_id || ').';
    end if;
    if take > 0 then
      update public.products set stock_quantity = stock_quantity - take where id = line.product_id;
      insert into public.stock_movements (product_id, delta, reason, order_id, note)
      values (line.product_id, -take, 'sale', ord.id, 'Order ' || ord.order_number);
    end if;
  end loop;

  update public.orders
     set status = 'paid',
         payment_status = 'paid',
         needs_attention = needs_attention or shortfall <> '',
         admin_note = case when shortfall <> ''
           then concat_ws(E'\n', nullif(admin_note, ''), trim(both E'\n' from shortfall))
           else admin_note end
   where id = ord.id;

  return query select 'confirmed'::text, ord.id, ord.order_number, true;
end;
$$;

-- A payment attempt that did not go through (declined, abandoned). The order stays unpaid so the
-- customer can try again. Never touches a payment that already succeeded.
create function public.fail_payment(
  p_reference text,
  p_status public.payment_attempt_status,
  p_gateway_response text,
  p_raw jsonb
)
returns boolean
language plpgsql
security definer
set search_path = ''
as $$
begin
  if p_status not in ('failed', 'abandoned') then
    raise exception 'fail_payment only records failed or abandoned attempts' using errcode = '22023';
  end if;
  update public.payments
     set status = p_status, gateway_response = p_gateway_response, raw = p_raw
   where reference = p_reference and status = 'pending';
  return found;
end;
$$;

revoke all on function public.confirm_payment(text, integer, text, text, text, jsonb) from public, anon, authenticated;
revoke all on function public.fail_payment(text, public.payment_attempt_status, text, jsonb) from public, anon, authenticated;
grant execute on function public.confirm_payment(text, integer, text, text, text, jsonb) to service_role;
grant execute on function public.fail_payment(text, public.payment_attempt_status, text, jsonb) to service_role;

-- ---------------------------------------------------------------------------
-- Starting and checking a payment from the order page. The guest proves they own the order with the
-- secret token (only its hash is stored), exactly like the order page itself.
-- ---------------------------------------------------------------------------

-- Creates a pending payment for the order's full total. Raises ORDER_NOT_FOUND or NOT_PAYABLE.
-- Also re-checks stock first, so nobody is sent to pay for something that sold out after they ordered:
-- raises ITEM_UNAVAILABLE or INSUFFICIENT_STOCK, with DETAIL = the product name on the order and
-- HINT = how many are left. Nothing is written in that case.
create function public.begin_payment(p_order_number text, p_token_hash text, p_reference text)
returns table (out_order_id uuid, out_amount_minor integer, out_currency text, out_email text)
language plpgsql
security definer
set search_path = ''
as $$
declare
  ord public.orders%rowtype;
  line record;
  prod record;
begin
  select * into ord from public.orders
   where order_number = p_order_number and access_token_hash = p_token_hash;
  if not found then
    raise exception 'ORDER_NOT_FOUND' using errcode = 'P0002';
  end if;
  if ord.status <> 'pending_payment' or ord.payment_status <> 'unpaid' or ord.total_minor <= 0 then
    raise exception 'NOT_PAYABLE' using errcode = 'P0001';
  end if;

  for line in
    select oi.product_id, min(oi.product_name) as name, sum(oi.quantity)::integer as qty
      from public.order_items oi
     where oi.order_id = ord.id
     group by oi.product_id
     order by oi.product_id
  loop
    select p.stock_quantity, p.track_inventory, p.is_available into prod
      from public.products p
     where p.id = line.product_id and p.status = 'active'
       for share;
    if not found or not prod.is_available then
      raise exception 'ITEM_UNAVAILABLE' using errcode = 'P0001', detail = line.name;
    end if;
    if prod.track_inventory and prod.stock_quantity < line.qty then
      raise exception 'INSUFFICIENT_STOCK' using errcode = 'P0001', detail = line.name, hint = prod.stock_quantity::text;
    end if;
  end loop;

  insert into public.payments (order_id, reference, amount_minor, currency)
  values (ord.id, p_reference, ord.total_minor, ord.currency);

  -- Earlier attempts that were never finished are closed so the page shows one live attempt.
  update public.payments set status = 'abandoned'
   where order_id = ord.id and status = 'pending' and reference <> p_reference;

  return query select ord.id, ord.total_minor, ord.currency, ord.customer_email;
end;
$$;

-- Recent payments for an order that are not confirmed yet, newest first. The return page asks Paystack about
-- each one. 'failed' is included on purpose: on Paystack's page a customer can fail one card and succeed with
-- another on the same payment, so a failed attempt can still turn into money.
create function public.unfinished_payment_references(p_order_number text, p_token_hash text)
returns text[]
language sql
stable
security definer
set search_path = ''
as $$
  select coalesce(array_agg(r.reference order by r.created_at desc), '{}')
    from (
      select p.reference, p.created_at
        from public.payments p
        join public.orders o on o.id = p.order_id
       where o.order_number = p_order_number and o.access_token_hash = p_token_hash
         and p.status <> 'success'
       order by p.created_at desc
       limit 5
    ) r;
$$;

revoke all on function public.begin_payment(text, text, text) from public, anon, authenticated;
revoke all on function public.unfinished_payment_references(text, text) from public, anon, authenticated;
grant execute on function public.begin_payment(text, text, text) to service_role;
grant execute on function public.unfinished_payment_references(text, text) to service_role;
