-- SAMPLE DATA for local development and previews only. Do not run in production.
-- Prices are minor units (e.g. 2450000 = 24,500.00). Replace zones and fees with the client's real ones.

insert into public.categories (slug, name, description, position) values
  ('cookware',        'Cookware',          'Pots, pans and skillets for everyday cooking.', 1),
  ('bakeware',        'Bakeware',          'Trays, tins and moulds for baking.',            2),
  ('knives',          'Knives and boards', 'Cutting tools and boards.',                     3),
  ('tableware',       'Tableware',         'Plates, bowls and serving pieces.',             4),
  ('kitchen-tools',   'Kitchen tools',     'Utensils and gadgets.',                         5),
  ('storage',         'Storage',           'Containers and organisers.',                    6)
on conflict (slug) do nothing;

insert into public.delivery_zones (name, fee_minor, free_over_minor, position) values
  ('Local delivery',  150000, 5000000, 1),
  ('Nearby towns',    350000, null,    2),
  ('Store pickup',    0,      null,    3)
on conflict (name) do nothing;

insert into public.products
  (category_id, slug, name, description, specs, sku, price_minor, compare_at_price_minor,
   stock_quantity, status, is_featured, published_at)
select c.id, p.slug, p.name, p.description, p.specs::jsonb, p.sku, p.price_minor, p.compare_at,
       p.stock, 'active', p.featured, now()
from (values
  ('cookware',      'sample-frying-pan-28',     'Frying pan, 28 cm',        'Sample product. Heavy-bottomed non-stick pan.',        '{"diameter":"28 cm","material":"Aluminium"}',  'SMP-001', 2450000, 2900000, 24, true),
  ('cookware',      'sample-stock-pot-6l',      'Stock pot, 6 litre',       'Sample product. Stainless steel pot with lid.',        '{"capacity":"6 L","material":"Stainless steel"}','SMP-002', 3850000, null,    12, true),
  ('bakeware',      'sample-baking-tray-set',   'Baking tray set of 3',     'Sample product. Carbon steel trays, three sizes.',     '{"pieces":"3","material":"Carbon steel"}',     'SMP-003', 1650000, null,    40, false),
  ('knives',        'sample-chef-knife-20',     'Chef knife, 20 cm',        'Sample product. Forged blade, full tang.',             '{"blade":"20 cm","material":"High-carbon steel"}','SMP-004', 2950000, null,   8, true),
  ('knives',        'sample-chopping-board',    'Hardwood chopping board',  'Sample product. Reversible board with juice groove.',  '{"size":"40 x 30 cm","material":"Acacia"}',    'SMP-005', 1450000, null,    0, false),
  ('tableware',     'sample-dinner-plates-6',   'Dinner plates, set of 6',  'Sample product. Glazed stoneware.',                    '{"pieces":"6","diameter":"27 cm"}',            'SMP-006', 3200000, 3600000, 15, false),
  ('kitchen-tools', 'sample-utensil-set',       'Utensil set of 5',         'Sample product. Silicone heads, wooden handles.',      '{"pieces":"5"}',                               'SMP-007', 1250000, null,    30, false),
  ('storage',       'sample-glass-jars-4',      'Glass storage jars, 4',    'Sample product. Airtight lids.',                       '{"pieces":"4","capacity":"1 L each"}',         'SMP-008', 1850000, null,    22, false)
) as p(category_slug, slug, name, description, specs, sku, price_minor, compare_at, stock, featured)
join public.categories c on c.slug = p.category_slug
on conflict (slug) do nothing;
