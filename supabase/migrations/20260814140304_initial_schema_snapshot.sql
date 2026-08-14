-- Baseline snapshot of the Tappo application schema as it existed on 2026-08-14.
--
-- On an existing database this migration is deliberately non-destructive: it
-- does not grant privileges or recreate legacy policies. On a fresh database,
-- the next migration installs the complete hardened access model.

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

-- The legacy policies are recorded for audit in
-- supabase/snapshots/20260814_legacy_policies.sql. They are intentionally not
-- executable as part of the migration chain.

