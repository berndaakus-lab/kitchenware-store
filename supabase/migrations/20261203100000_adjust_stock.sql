-- Phase 2: atomic stock adjustment with an audit trail.
-- Runs as the caller (security invoker), so RLS still applies, and checks is_admin() itself.
-- Raises (and rolls back) if the new quantity would go below zero.

create function public.adjust_stock(
  p_product_id uuid,
  p_delta integer,
  p_reason public.stock_movement_reason,
  p_note text default null
)
returns integer
language plpgsql
set search_path = ''
as $$
declare
  new_quantity integer;
begin
  if not public.is_admin() then
    raise exception 'Not authorised' using errcode = '42501';
  end if;
  if p_delta = 0 then
    raise exception 'Adjustment must not be zero' using errcode = '22023';
  end if;

  update public.products
     set stock_quantity = stock_quantity + p_delta
   where id = p_product_id
  returning stock_quantity into new_quantity;

  if not found then
    raise exception 'Product not found' using errcode = 'P0002';
  end if;

  insert into public.stock_movements (product_id, delta, reason, actor_id, note)
  values (p_product_id, p_delta, p_reason, (select auth.uid()), nullif(trim(p_note), ''));

  return new_quantity;
end;
$$;

revoke all on function public.adjust_stock(uuid, integer, public.stock_movement_reason, text) from public, anon;
grant execute on function public.adjust_stock(uuid, integer, public.stock_movement_reason, text) to authenticated;
