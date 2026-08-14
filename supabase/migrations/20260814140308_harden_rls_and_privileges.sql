-- Harden Tappo authorization while preserving the current public page flows.
-- Client getSession/getUser checks remain UX guards; these policies and the
-- server-only service role are the actual authorization boundary.

-- Remove every legacy policy on the tables in scope, including duplicate and
-- public write policies, before installing one explicit policy per operation.
do $migration$
declare
  item record;
begin
  for item in
    select schemaname, tablename, policyname
    from pg_policies
    where schemaname = 'public'
      and tablename in (
        'pages', 'pages1', 'taplink_blocks', 'leads',
        'events', 'nfc_tags', 'review_snapshots'
      )
  loop
    execute format(
      'drop policy if exists %I on %I.%I',
      item.policyname,
      item.schemaname,
      item.tablename
    );
  end loop;
end
$migration$;

alter table public.pages enable row level security;
alter table public.pages1 enable row level security;
alter table public.taplink_blocks enable row level security;
alter table public.leads enable row level security;
alter table public.events enable row level security;
alter table public.nfc_tags enable row level security;
alter table public.review_snapshots enable row level security;

-- Start from no Data API privileges. service_role remains the only server-side
-- writer for leads and events and continues to bypass RLS by design.
revoke all on table public.pages, public.pages1, public.taplink_blocks,
  public.leads, public.events, public.nfc_tags, public.review_snapshots
  from public, anon, authenticated;

grant all on table public.pages, public.pages1, public.taplink_blocks,
  public.leads, public.events, public.nfc_tags, public.review_snapshots
  to service_role;

-- Public link pages: expose only columns used by the public routes. In
-- particular, user_id and created_at are not available through the anon key.
grant select (id, title, description, slug, avatar_url, banner_url, data)
  on public.pages1 to anon;
grant select, insert, update, delete on public.pages1 to authenticated;

create policy pages1_public_read
  on public.pages1 for select to anon
  using (true);

create policy pages1_owner_read
  on public.pages1 for select to authenticated
  using ((select auth.uid()) = user_id);

create policy pages1_owner_insert
  on public.pages1 for insert to authenticated
  with check ((select auth.uid()) = user_id);

create policy pages1_owner_update
  on public.pages1 for update to authenticated
  using ((select auth.uid()) = user_id)
  with check ((select auth.uid()) = user_id);

create policy pages1_owner_delete
  on public.pages1 for delete to authenticated
  using ((select auth.uid()) = user_id);

-- Blocks inherit ownership from their parent page. Public readers receive only
-- renderable block fields; authenticated writers must own the parent page.
grant select (id, page_id, type, title, value, position, data)
  on public.taplink_blocks to anon;
grant select, insert, update, delete on public.taplink_blocks to authenticated;

create policy taplink_blocks_public_read
  on public.taplink_blocks for select to anon
  using (
    exists (
      select 1
      from public.pages1 as page
      where page.id = taplink_blocks.page_id
    )
  );

create policy taplink_blocks_owner_read
  on public.taplink_blocks for select to authenticated
  using (
    exists (
      select 1
      from public.pages1 as page
      where page.id = taplink_blocks.page_id
        and page.user_id = (select auth.uid())
    )
  );

create policy taplink_blocks_owner_insert
  on public.taplink_blocks for insert to authenticated
  with check (
    exists (
      select 1
      from public.pages1 as page
      where page.id = taplink_blocks.page_id
        and page.user_id = (select auth.uid())
    )
  );

create policy taplink_blocks_owner_update
  on public.taplink_blocks for update to authenticated
  using (
    exists (
      select 1
      from public.pages1 as page
      where page.id = taplink_blocks.page_id
        and page.user_id = (select auth.uid())
    )
  )
  with check (
    exists (
      select 1
      from public.pages1 as page
      where page.id = taplink_blocks.page_id
        and page.user_id = (select auth.uid())
    )
  );

create policy taplink_blocks_owner_delete
  on public.taplink_blocks for delete to authenticated
  using (
    exists (
      select 1
      from public.pages1 as page
      where page.id = taplink_blocks.page_id
        and page.user_id = (select auth.uid())
    )
  );

-- NFC public routing needs only code + page_id. Sensitive values such as
-- delete_pin and review synchronization details remain owner-only.
grant select (code, page_id) on public.nfc_tags to anon;
grant select, insert, update, delete on public.nfc_tags to authenticated;

create policy nfc_tags_public_route_read
  on public.nfc_tags for select to anon
  using (true);

create policy nfc_tags_owner_read
  on public.nfc_tags for select to authenticated
  using ((select auth.uid()) = user_id);

create policy nfc_tags_owner_insert
  on public.nfc_tags for insert to authenticated
  with check (
    (select auth.uid()) = user_id
    and (
      page_id is null
      or exists (
        select 1
        from public.pages1 as page
        where page.id = nfc_tags.page_id
          and page.user_id = (select auth.uid())
      )
    )
  );

create policy nfc_tags_owner_update
  on public.nfc_tags for update to authenticated
  using ((select auth.uid()) = user_id)
  with check (
    (select auth.uid()) = user_id
    and (
      page_id is null
      or exists (
        select 1
        from public.pages1 as page
        where page.id = nfc_tags.page_id
          and page.user_id = (select auth.uid())
      )
    )
  );

create policy nfc_tags_owner_delete
  on public.nfc_tags for delete to authenticated
  using ((select auth.uid()) = user_id);

-- Events are written only by /api/events with service_role. Dashboard users
-- can read only their own analytics rows.
grant select on public.events to authenticated;

create policy events_owner_read
  on public.events for select to authenticated
  using ((select auth.uid()) = user_id);

-- Review snapshots are server-managed. Owners may read their own history.
grant select on public.review_snapshots to authenticated;

create policy review_snapshots_owner_read
  on public.review_snapshots for select to authenticated
  using ((select auth.uid()) = user_id);

-- pages is a legacy empty table. leads is written only by /api/leads. Neither
-- table has an anon/authenticated policy or privilege.

create index if not exists pages1_user_id_idx
  on public.pages1 using btree (user_id);
create index if not exists taplink_blocks_page_id_idx
  on public.taplink_blocks using btree (page_id);
create index if not exists nfc_tags_user_id_idx
  on public.nfc_tags using btree (user_id);
create index if not exists nfc_tags_page_id_idx
  on public.nfc_tags using btree (page_id);

-- The live schema had two byte-for-byte equivalent analytics indexes.
drop index if exists public.events_user_type_created_session_idx;

