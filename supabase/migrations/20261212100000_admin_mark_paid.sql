-- Owner marks an order paid by hand when Paystack reported a different amount.
--
-- confirm_payment never marks such an order paid: it records the attempt as failed, flags the order and
-- leaves it for the owner. Until now the only way out was to cancel and refund. This function lets the
-- owner accept the payment after checking it in Paystack.
--
-- It is deliberately narrow:
--   * admin only (checked here, on top of the grants);
--   * only an unpaid order that has a payment recorded as an amount mismatch;
--   * a reason is required, and it is kept in the order history;
--   * it takes stock and sets paid exactly like confirm_payment, so everything downstream
--     (messages, dashboard, history) behaves as for any other paid order.
--
-- Raises: 42501 not an admin, P0002 no such order, NOT_PAYABLE (order is not awaiting payment),
-- NO_MISMATCH (no mismatched payment to accept), NOTE_REQUIRED.
-- Returns true when stock was taken.

create function public.admin_mark_paid(p_order_id uuid, p_note text)
returns boolean
language plpgsql
security definer
set search_path = ''
as $$
declare
  ord public.orders%rowtype;
  pay public.payments%rowtype;
  line record;
  have integer;
  take integer;
  shortfall text := '';
  note text := left(nullif(trim(coalesce(p_note, '')), ''), 500);
begin
  if not public.is_admin() then
    raise exception 'Not authorised' using errcode = '42501';
  end if;
  if note is null then
    raise exception 'NOTE_REQUIRED' using errcode = 'P0001';
  end if;

  select * into ord from public.orders where id = p_order_id for update;
  if not found then
    raise exception 'Order not found' using errcode = 'P0002';
  end if;
  if ord.status <> 'pending_payment' or ord.payment_status = 'paid' then
    raise exception 'NOT_PAYABLE' using errcode = 'P0001';
  end if;

  -- The newest payment that was refused for its amount.
  select * into pay
    from public.payments
   where order_id = ord.id and status = 'failed' and gateway_response like 'Amount mismatch%'
   order by created_at desc
   limit 1
   for update;
  if not found then
    raise exception 'NO_MISMATCH' using errcode = 'P0001';
  end if;

  update public.payments
     set status = 'success',
         paid_at = now(),
         gateway_response = pay.gateway_response || ' (accepted by the owner)'
   where id = pay.id;

  -- Take stock the same way confirm_payment does. Products are locked in id order so two payments never deadlock.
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
    if not found then continue; end if;

    take := least(have, line.qty);
    if take < line.qty then
      shortfall := shortfall || E'\n' || 'Short on stock: wanted ' || line.qty || ', had ' || have
        || ' (product ' || line.product_id || ').';
    end if;
    if take > 0 then
      update public.products set stock_quantity = stock_quantity - take where id = line.product_id;
      insert into public.stock_movements (product_id, delta, reason, order_id, actor_id, note)
      values (line.product_id, -take, 'sale', ord.id, (select auth.uid()), 'Order ' || ord.order_number);
    end if;
  end loop;

  -- The reason goes into the history row the status trigger writes.
  perform set_config('app.order_note', 'Marked paid by hand: ' || note, true);
  update public.orders
     set status = 'paid',
         payment_status = 'paid',
         needs_attention = shortfall <> '',
         admin_note = case when shortfall <> ''
           then concat_ws(E'\n', nullif(admin_note, ''), trim(both E'\n' from shortfall))
           else admin_note end
   where id = ord.id;
  perform set_config('app.order_note', '', true);

  return true;
end;
$$;

revoke all on function public.admin_mark_paid(uuid, text) from public, anon;
grant execute on function public.admin_mark_paid(uuid, text) to authenticated;
