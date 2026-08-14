-- Run after all migrations. This test uses the two oldest Auth users, creates
-- fixtures inside a transaction, impersonates anon/user A, and rolls back.
-- It never leaves test data behind.

begin;

do $test$
begin
  if (select count(*) < 2 from auth.users) then
    raise exception 'RLS test requires at least two auth.users rows';
  end if;
end
$test$;

create temporary table rls_test_context as
select
  selected_ids[1] as user_a,
  selected_ids[2] as user_b,
  gen_random_uuid() as page_a,
  gen_random_uuid() as page_b,
  gen_random_uuid() as block_a,
  gen_random_uuid() as block_b,
  gen_random_uuid() as tag_a,
  gen_random_uuid() as tag_b
from (
  select array_agg(id order by created_at, id) as selected_ids
  from (select id, created_at from auth.users order by created_at, id limit 2) as selected_users
) as users;

grant select on rls_test_context to anon, authenticated;

create or replace function pg_temp.try_query(statement text)
returns boolean
language plpgsql
security invoker
set search_path = ''
as $function$
begin
  execute statement;
  return true;
exception when others then
  return false;
end
$function$;

create or replace function pg_temp.try_affected(statement text)
returns integer
language plpgsql
security invoker
set search_path = ''
as $function$
declare
  affected integer;
begin
  execute statement;
  get diagnostics affected = row_count;
  return affected;
exception when others then
  return -1;
end
$function$;

create temporary table rls_test_results (
  scenario text primary key,
  passed boolean not null
);

grant select, insert on rls_test_results to anon, authenticated;

insert into public.pages1 (id, user_id, title, slug, blocks)
select page_a, user_a, 'RLS A', 'rls-a-' || page_a::text, '[]'::jsonb
from rls_test_context
union all
select page_b, user_b, 'RLS B', 'rls-b-' || page_b::text, '[]'::jsonb
from rls_test_context;

insert into public.taplink_blocks (id, page_id, type, title, value, position)
select block_a, page_a, 'link', 'A', 'https://example.com/a', 0
from rls_test_context
union all
select block_b, page_b, 'link', 'B', 'https://example.com/b', 0
from rls_test_context;

insert into public.nfc_tags (id, code, user_id, page_id, delete_pin)
select tag_a, 'rls-a-' || tag_a::text, user_a, page_a, '111111'
from rls_test_context
union all
select tag_b, 'rls-b-' || tag_b::text, user_b, page_b, '222222'
from rls_test_context;

insert into public.events (user_id, event_type, page_id)
select user_a, 'page_view', page_a from rls_test_context
union all
select user_b, 'page_view', page_b from rls_test_context;

insert into public.review_snapshots (user_id, tag_id, rating, reviews_count)
select user_a, tag_a, 5, 10 from rls_test_context
union all
select user_b, tag_b, 4, 20 from rls_test_context;

insert into public.leads (product, name, company, email, phone, consent)
values ('test', 'RLS', 'RLS', 'rls@example.com', '+70000000000', true);

set local role anon;
select set_config('request.jwt.claim.sub', '', true);

insert into rls_test_results values
  ('guest can read public page fields', (
    select count(*) = 2
    from public.pages1
    where id in (select page_a from rls_test_context union all select page_b from rls_test_context)
  )),
  ('guest can read public block fields', (
    select count(*) = 2
    from public.taplink_blocks
    where id in (select block_a from rls_test_context union all select block_b from rls_test_context)
  )),
  ('guest can read NFC routing fields', (
    select count(*) = 2
    from public.nfc_tags
    where code like 'rls-a-%' or code like 'rls-b-%'
  )),
  ('guest cannot read page owner', not pg_temp.try_query('select user_id from public.pages1')),
  ('guest cannot read NFC delete PIN', not pg_temp.try_query('select delete_pin from public.nfc_tags')),
  ('guest cannot read leads', not pg_temp.try_query('select id from public.leads')),
  ('guest cannot read events', not pg_temp.try_query('select id from public.events')),
  ('guest cannot read review snapshots', not pg_temp.try_query('select id from public.review_snapshots')),
  ('guest cannot insert events', pg_temp.try_affected(
    'insert into public.events (user_id,event_type) values (gen_random_uuid(),''page_view'')'
  ) = -1),
  ('guest cannot update blocks', pg_temp.try_affected(
    'update public.taplink_blocks set title=''forbidden'''
  ) = -1),
  ('guest cannot delete NFC tags', pg_temp.try_affected(
    'delete from public.nfc_tags'
  ) = -1);

reset role;
set local role authenticated;
select set_config(
  'request.jwt.claim.sub',
  (select user_a::text from rls_test_context),
  true
);

insert into rls_test_results values
  ('user A sees only own dashboard pages', (select count(*) = 1 from public.pages1)),
  ('user A sees only own blocks', (select count(*) = 1 from public.taplink_blocks)),
  ('user A sees only own NFC tags', (select count(*) = 1 from public.nfc_tags)),
  ('user A sees only own events', (select count(*) = 1 from public.events)),
  ('user A sees only own review snapshots', (select count(*) = 1 from public.review_snapshots)),
  ('user A cannot update user B page', pg_temp.try_affected(
    'update public.pages1 set title=''forbidden'' where id=(select page_b from rls_test_context)'
  ) = 0),
  ('user A cannot delete user B block', pg_temp.try_affected(
    'delete from public.taplink_blocks where id=(select block_b from rls_test_context)'
  ) = 0),
  ('user A cannot spoof page ownership', pg_temp.try_affected(
    'insert into public.pages1 (user_id,title,slug) select user_b,''spoof'',''rls-spoof-''||gen_random_uuid() from rls_test_context'
  ) = -1),
  ('user A cannot transfer own page to B', pg_temp.try_affected(
    'update public.pages1 set user_id=(select user_b from rls_test_context) where id=(select page_a from rls_test_context)'
  ) = -1),
  ('user A cannot bind own NFC tag to B page', pg_temp.try_affected(
    'update public.nfc_tags set page_id=(select page_b from rls_test_context) where id=(select tag_a from rls_test_context)'
  ) = -1),
  ('user A can update own page', pg_temp.try_affected(
    'update public.pages1 set title=''allowed'' where id=(select page_a from rls_test_context)'
  ) = 1);

reset role;

do $test$
declare
  failures text;
begin
  select string_agg(scenario, '; ' order by scenario)
  into failures
  from rls_test_results
  where not passed;

  if failures is not null then
    raise exception 'RLS access matrix failed: %', failures;
  end if;
end
$test$;

select scenario, passed
from rls_test_results
order by scenario;

rollback;

