-- SAMPLE DATA for local development and previews only. Do not run in production.
--
-- Safe to run again at any time: every statement is an upsert keyed on the row's slug or name, so a
-- second run adds nothing twice and puts the sample rows back to the values below (prices, stock,
-- zones). It never touches rows with other slugs or names, so your own products are left alone.
--
-- Prices are in pesewas (GHS minor units): 24500 = GH₵245.00.
-- Delivery is not charged on the site: the customer pays for it separately when the order is ready
-- to be sent out, so every zone has no fee here. (The fee columns still exist if that ever changes.)

insert into public.categories (slug, name, description, position) values
  ('cookware',        'Cookware',          'Pots, pans and skillets for everyday cooking.', 1),
  ('bakeware',        'Bakeware',          'Trays, tins and moulds for baking.',            2),
  ('knives',          'Knives and boards', 'Cutting tools and boards.',                     3),
  ('tableware',       'Tableware',         'Plates, bowls and serving pieces.',             4),
  ('kitchen-tools',   'Kitchen tools',     'Utensils and gadgets.',                         5),
  ('storage',         'Storage',           'Containers and organisers.',                    6)
on conflict (slug) do update
  set name = excluded.name,
      description = excluded.description,
      position = excluded.position,
      is_active = true;

insert into public.delivery_zones (name, fee_minor, free_over_minor, position, kind) values
  ('Local delivery',  0, null, 1, 'rider'),
  ('Nearby towns',    0, null, 2, 'rider'),
  ('Store pickup',    0, null, 3, 'pickup')
on conflict (name) do update
  set fee_minor = excluded.fee_minor,
      free_over_minor = excluded.free_over_minor,
      position = excluded.position,
      is_active = true;

insert into public.products
  (category_id, slug, name, description, specs, sku, price_minor, compare_at_price_minor,
   stock_quantity, status, is_featured, published_at)
select c.id, p.slug, p.name, p.description, p.specs::jsonb, p.sku, p.price_minor, p.compare_at,
       p.stock, 'active', p.featured, now()
from (values
  ('cookware',      'sample-frying-pan-28',     'Frying pan, 28 cm',        'Sample product. Heavy-bottomed non-stick pan.',        '{"diameter":"28 cm","material":"Aluminium"}',  'SMP-001', 24500, 29000, 24, true),
  ('cookware',      'sample-stock-pot-6l',      'Stock pot, 6 litre',       'Sample product. Stainless steel pot with lid.',        '{"capacity":"6 L","material":"Stainless steel"}','SMP-002', 38500, null,  12, true),
  ('bakeware',      'sample-baking-tray-set',   'Baking tray set of 3',     'Sample product. Carbon steel trays, three sizes.',     '{"pieces":"3","material":"Carbon steel"}',     'SMP-003', 16500, null,  40, false),
  ('knives',        'sample-chef-knife-20',     'Chef knife, 20 cm',        'Sample product. Forged blade, full tang.',             '{"blade":"20 cm","material":"High-carbon steel"}','SMP-004', 29500, null, 8, true),
  ('knives',        'sample-chopping-board',    'Hardwood chopping board',  'Sample product. Reversible board with juice groove.',  '{"size":"40 x 30 cm","material":"Acacia"}',    'SMP-005', 14500, null,  0, false),
  ('tableware',     'sample-dinner-plates-6',   'Dinner plates, set of 6',  'Sample product. Glazed stoneware.',                    '{"pieces":"6","diameter":"27 cm"}',            'SMP-006', 32000, 36000, 15, false),
  ('kitchen-tools', 'sample-utensil-set',       'Utensil set of 5',         'Sample product. Silicone heads, wooden handles.',      '{"pieces":"5"}',                               'SMP-007', 12500, null,  30, false),
  ('storage',       'sample-glass-jars-4',      'Glass storage jars, 4',    'Sample product. Airtight lids.',                       '{"pieces":"4","capacity":"1 L each"}',         'SMP-008', 18500, null,  22, false)
) as p(category_slug, slug, name, description, specs, sku, price_minor, compare_at, stock, featured)
join public.categories c on c.slug = p.category_slug
on conflict (slug) do update
  set category_id = excluded.category_id,
      name = excluded.name,
      description = excluded.description,
      specs = excluded.specs,
      sku = excluded.sku,
      price_minor = excluded.price_minor,
      compare_at_price_minor = excluded.compare_at_price_minor,
      stock_quantity = excluded.stock_quantity,
      status = 'active',
      is_available = true,
      is_featured = excluded.is_featured;
-- published_at is deliberately left as it was on a rerun, so the "newest first" order doesn't shuffle.
