-- Baseline snapshot of the Tappo application schema as it existed on 2026-08-14.
--
-- This migration intentionally records the legacy policies verbatim. The next
-- migration replaces them atomically with the hardened access model. Running
-- the complete migration chain produces the secure final state.

create schema if not exists extensions;
create extension if not exists pgcrypto with schema extensions;
create extension if not exists "uuid-ossp" with schema extensions;

create table if not exists public.users (
  id uuid default gen_random_uuid() not null,
  name text default 'имя пользователя'::text,
  email text default 'уникальный'::text,
  password text default 'хеш пароля'::text,
  created_at timestamptz default now() not null,
  constraint users_pkey primary key (id)
);

-- Legacy placeholder table. It has no columns in the live database.
create table if not exists public.pages ();

create table if not exists public.pages1 (
  id uuid default gen_random_uuid() not null,
  user_id uuid,
  title text,
  blocks jsonb,
  created_at timestamptz default now() not null,
  slug text default ''::text not null,
  description text,
  avatar_url text,
  banner_url text,
  data jsonb default '{}'::jsonb not null,
  constraint pages1_pkey primary key (id),
  constraint pages1_slug_key unique (slug)
);

create table if not exists public.nfc_tags (
  id uuid default gen_random_uuid() not null,
  code text not null,
  user_id uuid,
  page_id uuid,
  created_at timestamptz default now() not null,
  name text,
  is_locked boolean default false not null,
  delete_pin text,
  review_url text,
  review_provider text,
  place_title text,
  place_rating numeric,
  place_reviews_count integer,
  place_photo_url text,
  yandex_last_sync timestamptz,
  yandex_sync_status text,
  yandex_sync_error text,
  yandex_org_id text,
  place_photos text[],
  constraint nfc_tags_pkey primary key (id),
  constraint nfc_tags_code_key unique (code)
);

create table if not exists public.events (
  id uuid default gen_random_uuid() not null,
  created_at timestamptz default now() not null,
  user_id uuid not null,
  event_type text not null,
  nfc_tag_id uuid,
  page_id uuid,
  referrer text,
  user_agent text,
  block_id text,
  block_text text,
  block_url text,
  session_id uuid,
  block_type text,
  constraint events_pkey primary key (id)
);

create table if not exists public.leads (
  id uuid default gen_random_uuid() not null,
  created_at timestamptz default now() not null,
  product text not null,
  name text not null,
  company text not null,
  email text not null,
  phone text not null,
  telegram text,
  message text,
  consent boolean default false not null,
  source text default 'website'::text not null,
  constraint leads_pkey primary key (id)
);

create table if not exists public.review_snapshots (
  id uuid default gen_random_uuid() not null,
  user_id uuid not null,
  tag_id uuid not null,
  provider text default 'Yandex'::text not null,
  rating double precision,
  reviews_count integer,
  created_at timestamptz default now() not null,
  constraint review_snapshots_pkey primary key (id),
  constraint review_snapshots_tag_id_fkey
    foreign key (tag_id) references public.nfc_tags(id) on delete cascade,
  constraint review_snapshots_user_id_fkey
    foreign key (user_id) references auth.users(id) on delete cascade
);

create table if not exists public.taplink_blocks (
  id uuid default gen_random_uuid() not null,
  page_id uuid not null,
  type text not null,
  title text not null,
  value text,
  position integer default 0 not null,
  created_at timestamptz default now() not null,
  data jsonb default '{}'::jsonb not null,
  constraint taplink_blocks_pkey primary key (id),
  constraint taplink_blocks_page_id_fkey
    foreign key (page_id) references public.pages1(id) on delete cascade
);

create index if not exists events_session_idx
  on public.events using btree (session_id);
create index if not exists events_user_id_created_at_idx
  on public.events using btree (user_id, created_at desc);
create index if not exists events_user_id_type_created_at_idx
  on public.events using btree (user_id, event_type, created_at desc);
create index if not exists events_user_type_created_session_idx
  on public.events using btree (user_id, event_type, created_at desc);
create index if not exists leads_created_at_idx
  on public.leads using btree (created_at desc);
create index if not exists leads_email_idx
  on public.leads using btree (email);
create index if not exists leads_phone_idx
  on public.leads using btree (phone);
create index if not exists review_snapshots_tag_id_idx
  on public.review_snapshots using btree (tag_id);
create index if not exists review_snapshots_user_id_idx
  on public.review_snapshots using btree (user_id);

alter table public.users enable row level security;
alter table public.pages1 enable row level security;
alter table public.nfc_tags enable row level security;
alter table public.events enable row level security;
alter table public.review_snapshots enable row level security;
alter table public.taplink_blocks enable row level security;

grant all on table public.users, public.pages, public.pages1,
  public.nfc_tags, public.events, public.leads,
  public.review_snapshots, public.taplink_blocks
  to anon, authenticated, service_role;

drop policy if exists "Auth insert own events" on public.events;
create policy "Auth insert own events" on public.events
  for insert to authenticated
  with check (
    auth.uid() = user_id
    and event_type = any (array['nfc_touch', 'page_view', 'review_click', 'button_click']::text[])
  );
drop policy if exists "Public insert events" on public.events;
create policy "Public insert events" on public.events
  for insert to anon
  with check (
    event_type = any (array['nfc_touch', 'page_view', 'review_click', 'button_click']::text[])
    and user_id is not null
  );
drop policy if exists "Read own events" on public.events;
create policy "Read own events" on public.events
  for select to authenticated using (auth.uid() = user_id);

drop policy if exists "Allow delete own nfc tags" on public.nfc_tags;
create policy "Allow delete own nfc tags" on public.nfc_tags
  for delete to authenticated using (auth.uid() = user_id);
drop policy if exists "Allow insert own tags" on public.nfc_tags;
create policy "Allow insert own tags" on public.nfc_tags
  for insert to authenticated with check (auth.uid() = user_id);
drop policy if exists "Allow read own tags" on public.nfc_tags;
create policy "Allow read own tags" on public.nfc_tags
  for select to authenticated using (auth.uid() = user_id);
drop policy if exists "Allow update own tags" on public.nfc_tags;
create policy "Allow update own tags" on public.nfc_tags
  for update to authenticated
  using (auth.uid() = user_id) with check (auth.uid() = user_id);
drop policy if exists "Public read nfc tags" on public.nfc_tags;
create policy "Public read nfc tags" on public.nfc_tags
  for select to anon using (true);

drop policy if exists "Allow delete own pages" on public.pages1;
create policy "Allow delete own pages" on public.pages1
  for delete to authenticated using (auth.uid() = user_id);
drop policy if exists "Allow users to read their own pages" on public.pages1;
create policy "Allow users to read their own pages" on public.pages1
  for select to authenticated using (auth.uid() = user_id);
drop policy if exists "Allow users to update their own pages" on public.pages1;
create policy "Allow users to update their own pages" on public.pages1
  for update to authenticated
  using (auth.uid() = user_id) with check (auth.uid() = user_id);
drop policy if exists "Enable insert for authenticated users only" on public.pages1;
create policy "Enable insert for authenticated users only" on public.pages1
  for insert to authenticated with check (true);
drop policy if exists "Public read pages" on public.pages1;
create policy "Public read pages" on public.pages1
  for select to anon using (true);
drop policy if exists pages1_select_all on public.pages1;
create policy pages1_select_all on public.pages1
  for select to public using (true);

drop policy if exists snapshots_delete_own on public.review_snapshots;
create policy snapshots_delete_own on public.review_snapshots
  for delete to public using (auth.uid() = user_id);
drop policy if exists snapshots_insert_own on public.review_snapshots;
create policy snapshots_insert_own on public.review_snapshots
  for insert to public with check (auth.uid() = user_id);
drop policy if exists snapshots_select_own on public.review_snapshots;
create policy snapshots_select_own on public.review_snapshots
  for select to public using (auth.uid() = user_id);

drop policy if exists blocks_delete on public.taplink_blocks;
create policy blocks_delete on public.taplink_blocks
  for delete to public using (true);
drop policy if exists blocks_insert on public.taplink_blocks;
create policy blocks_insert on public.taplink_blocks
  for insert to public with check (true);
drop policy if exists blocks_select on public.taplink_blocks;
create policy blocks_select on public.taplink_blocks
  for select to public using (true);
drop policy if exists blocks_update on public.taplink_blocks;
create policy blocks_update on public.taplink_blocks
  for update to public using (true);
drop policy if exists taplink_blocks_delete_auth on public.taplink_blocks;
create policy taplink_blocks_delete_auth on public.taplink_blocks
  for delete to public using (auth.uid() is not null);
drop policy if exists taplink_blocks_select_all on public.taplink_blocks;
create policy taplink_blocks_select_all on public.taplink_blocks
  for select to public using (true);
drop policy if exists taplink_blocks_update_auth on public.taplink_blocks;
create policy taplink_blocks_update_auth on public.taplink_blocks
  for update to public using (auth.uid() is not null);
drop policy if exists taplink_blocks_write_auth on public.taplink_blocks;
create policy taplink_blocks_write_auth on public.taplink_blocks
  for insert to public with check (auth.uid() is not null);

