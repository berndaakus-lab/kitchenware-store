-- Phase 10: homepage content the owner can edit.
--
-- homepage_content is a single row (the headline, text, buttons and photo at the top of the homepage).
-- Every column is optional: an empty column means "use the standard wording", so the homepage works
-- before anything is saved. homepage_collections are the tiles under it.
-- Photos live in the existing product-images bucket under site/, so no new storage rules are needed.
--
-- Links are paths inside the shop (they must start with one "/"), never full web addresses, so a
-- link on the homepage can only ever lead somewhere in this shop.

create table public.homepage_content (
  id boolean primary key default true check (id),
  headline text check (headline is null or length(trim(headline)) between 1 and 80),
  subheadline text check (subheadline is null or length(trim(subheadline)) between 1 and 240),
  hero_image_path text check (hero_image_path is null or hero_image_path ~ '^site/[0-9a-f-]{36}\.(webp|jpg)$'),
  hero_image_alt text check (hero_image_alt is null or length(hero_image_alt) <= 200),
  primary_label text check (primary_label is null or length(trim(primary_label)) between 1 and 30),
  primary_href text check (primary_href is null or primary_href ~ '^/([A-Za-z0-9_?=&.%-][A-Za-z0-9/_?=&.%-]*)?$'),
  secondary_label text check (secondary_label is null or length(trim(secondary_label)) between 1 and 30),
  secondary_href text check (secondary_href is null or secondary_href ~ '^/([A-Za-z0-9_?=&.%-][A-Za-z0-9/_?=&.%-]*)?$'),
  updated_at timestamptz not null default now(),
  -- A button needs both its words and its destination.
  constraint homepage_primary_pair check ((primary_label is null) = (primary_href is null)),
  constraint homepage_secondary_pair check ((secondary_label is null) = (secondary_href is null)),
  -- A photo needs a description for screen readers.
  constraint homepage_hero_alt check (hero_image_path is null or length(trim(coalesce(hero_image_alt, ''))) > 0)
);

create table public.homepage_collections (
  id uuid primary key default gen_random_uuid(),
  title text not null check (length(trim(title)) between 1 and 60),
  description text check (description is null or length(description) <= 160),
  image_path text check (image_path is null or image_path ~ '^site/[0-9a-f-]{36}\.(webp|jpg)$'),
  image_alt text check (image_alt is null or length(image_alt) <= 200),
  href text not null check (href ~ '^/([A-Za-z0-9_?=&.%-][A-Za-z0-9/_?=&.%-]*)?$'),
  position integer not null default 0,
  is_active boolean not null default true,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint collections_image_alt check (image_path is null or length(trim(coalesce(image_alt, ''))) > 0)
);

create trigger homepage_content_set_updated_at before update on public.homepage_content
  for each row execute function public.set_updated_at();
create trigger homepage_collections_set_updated_at before update on public.homepage_collections
  for each row execute function public.set_updated_at();

alter table public.homepage_content enable row level security;
alter table public.homepage_collections enable row level security;

-- Supabase grants new tables to the browser roles by default: start from zero, then grant what is needed.
revoke all on public.homepage_content, public.homepage_collections from anon, authenticated;
grant select on public.homepage_content, public.homepage_collections to anon, authenticated;
grant insert, update on public.homepage_content to authenticated;
grant insert, update, delete on public.homepage_collections to authenticated;

create policy homepage_content_public_read on public.homepage_content
  for select to anon, authenticated using (true);
create policy homepage_content_admin_insert on public.homepage_content
  for insert to authenticated with check (public.is_admin());
create policy homepage_content_admin_update on public.homepage_content
  for update to authenticated using (public.is_admin()) with check (public.is_admin());

-- Visitors see shown collections; admins see and change all of them.
create policy homepage_collections_public_read on public.homepage_collections
  for select to anon, authenticated using (is_active);
create policy homepage_collections_admin_all on public.homepage_collections
  for all to authenticated using (public.is_admin()) with check (public.is_admin());
