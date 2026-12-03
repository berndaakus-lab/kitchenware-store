-- Phase 3: storefront catalogue queries.
-- catalogue_list: one function behind the shop page, category pages, homepage sections and related
-- products. It runs as the caller (security invoker), so RLS decides what is visible: anonymous
-- visitors only ever get active products.
-- best_sellers: ranks active products by units sold in paid orders and returns ids only,
-- so sales volumes are never exposed.

create function public.catalogue_list(
  p_query text default null,
  p_category_slug text default null,
  p_in_stock_only boolean default false,
  p_featured_only boolean default false,
  p_min_price integer default null,
  p_max_price integer default null,
  p_sort text default 'featured',
  p_exclude_id uuid default null,
  p_limit integer default 24,
  p_offset integer default 0
)
returns table (
  id uuid,
  slug text,
  name text,
  price_minor integer,
  compare_at_price_minor integer,
  stock_quantity integer,
  track_inventory boolean,
  is_available boolean,
  is_featured boolean,
  category_name text,
  category_slug text,
  cover_path text,
  cover_alt text,
  published_at timestamptz,
  total_count bigint
)
language plpgsql
stable
set search_path = ''
as $$
declare
  q text := nullif(btrim(coalesce(p_query, '')), '');
  tsq tsquery;
  lim integer := least(greatest(coalesce(p_limit, 24), 1), 100);
  skip integer := greatest(coalesce(p_offset, 0), 0);
begin
  if q is not null then
    q := left(q, 80);
    -- Prefix-match every word, so "fry pa" finds "Frying pan". Words are reduced to letters and
    -- digits first, which keeps the tsquery syntax safe.
    select to_tsquery('simple', string_agg(quote_literal(w) || ':*', ' & '))
      into tsq
      from regexp_split_to_table(lower(regexp_replace(q, '[^[:alnum:]\s]', ' ', 'g')), '\s+') as w
     where w <> '';
  end if;

  return query
  select
    p.id, p.slug, p.name, p.price_minor, p.compare_at_price_minor,
    p.stock_quantity, p.track_inventory, p.is_available, p.is_featured,
    c.name, c.slug, img.storage_path, img.alt,
    p.published_at,
    count(*) over ()
  from public.products p
  left join public.categories c on c.id = p.category_id
  left join public.categories pc on pc.id = c.parent_id
  left join lateral (
    select pi.storage_path, pi.alt
      from public.product_images pi
     where pi.product_id = p.id
     order by pi.position, pi.created_at
     limit 1
  ) img on true
  where (q is null
         or p.search @@ tsq
         or extensions.word_similarity(q, p.name) >= 0.4
         or extensions.similarity(q, p.name) >= 0.3)
    and (p_category_slug is null or c.slug = p_category_slug or pc.slug = p_category_slug)
    and (not p_in_stock_only or (p.is_available and (not p.track_inventory or p.stock_quantity > 0)))
    and (not p_featured_only or p.is_featured)
    and (p_min_price is null or p.price_minor >= p_min_price)
    and (p_max_price is null or p.price_minor <= p_max_price)
    and (p_exclude_id is null or p.id <> p_exclude_id)
  order by
    -- Default view: things you can buy come first.
    case when p_sort = 'featured'
          and (not p.is_available or (p.track_inventory and p.stock_quantity = 0)) then 1 else 0 end,
    case when p_sort = 'price_asc' then p.price_minor end asc,
    case when p_sort = 'price_desc' then p.price_minor end desc,
    case when p_sort = 'newest' then p.published_at end desc nulls last,
    case when p_sort = 'name' then p.name end asc,
    case when p_sort = 'relevance' then
      greatest(ts_rank(p.search, tsq), extensions.word_similarity(q, p.name))
    end desc nulls last,
    p.is_featured desc,
    p.created_at desc,
    p.id
  limit lim offset skip;
end;
$$;

create function public.best_sellers(p_limit integer default 8)
returns setof uuid
language sql
stable
security definer
set search_path = ''
as $$
  select oi.product_id
    from public.order_items oi
    join public.orders o on o.id = oi.order_id
    join public.products p on p.id = oi.product_id and p.status = 'active'
   where o.status in ('paid', 'processing', 'dispatched', 'delivered')
     and oi.product_id is not null
   group by oi.product_id
   order by sum(oi.quantity) desc, oi.product_id
   limit least(greatest(coalesce(p_limit, 8), 1), 24);
$$;

revoke all on function public.catalogue_list(text, text, boolean, boolean, integer, integer, text, uuid, integer, integer) from public;
grant execute on function public.catalogue_list(text, text, boolean, boolean, integer, integer, text, uuid, integer, integer) to anon, authenticated;
revoke all on function public.best_sellers(integer) from public;
grant execute on function public.best_sellers(integer) to anon, authenticated;
