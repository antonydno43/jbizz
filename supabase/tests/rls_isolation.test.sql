-- RLS isolation tests for JBizz. Run in a DISPOSABLE Supabase/Postgres test database only (never your real project).
-- Requires pgTAP:  create extension if not exists pgtap;
-- Each test impersonates a user by setting the JWT claims and switching to the `authenticated` role.
-- Status: authored but NOT executed in this build environment (no Supabase/pgTAP available). See docs/SECURITY.md.
begin;
select plan(14);

-- fixtures (as the table owner, bypassing RLS)
insert into auth.users (id, email) values
  ('00000000-0000-0000-0000-0000000000a1', 'owner-a@test.local'),
  ('00000000-0000-0000-0000-0000000000b1', 'owner-b@test.local'),
  ('00000000-0000-0000-0000-0000000000a2', 'viewer-a@test.local'),
  ('00000000-0000-0000-0000-0000000000a3', 'staff-a@test.local');
insert into public.organizations (id, name) values
  ('aaaaaaaa-0000-0000-0000-000000000001', 'Org A'), ('bbbbbbbb-0000-0000-0000-000000000001', 'Org B');
insert into public.memberships (org_id, user_id, role) values
  ('aaaaaaaa-0000-0000-0000-000000000001', '00000000-0000-0000-0000-0000000000a1', 'owner'),
  ('aaaaaaaa-0000-0000-0000-000000000001', '00000000-0000-0000-0000-0000000000a2', 'viewer'),
  ('aaaaaaaa-0000-0000-0000-000000000001', '00000000-0000-0000-0000-0000000000a3', 'staff'),
  ('bbbbbbbb-0000-0000-0000-000000000001', '00000000-0000-0000-0000-0000000000b1', 'owner');
insert into public.contacts (id, org_id, name) values
  ('c0000000-0000-0000-0000-00000000000a', 'aaaaaaaa-0000-0000-0000-000000000001', 'A contact'),
  ('c0000000-0000-0000-0000-00000000000b', 'bbbbbbbb-0000-0000-0000-000000000001', 'B contact');

create or replace function pg_temp.as_user(uid uuid) returns void language plpgsql as $$
begin
  perform set_config('request.jwt.claims', json_build_object('sub', uid, 'role', 'authenticated')::text, true);
  execute 'set local role authenticated';
end $$;

-- 1. A cannot read B
select pg_temp.as_user('00000000-0000-0000-0000-0000000000a1');
select is((select count(*)::int from public.contacts where org_id = 'bbbbbbbb-0000-0000-0000-000000000001'), 0, 'Org A user cannot read Org B contacts');
select is((select count(*)::int from public.contacts), 1, 'Org A user sees only own contacts');
-- 2. A cannot insert into B
select throws_ok($$insert into public.contacts (org_id, name) values ('bbbbbbbb-0000-0000-0000-000000000001', 'x')$$, '42501', null, 'Org A user cannot insert into Org B');
-- 3. A cannot update B (0 rows affected)
select is((with u as (update public.contacts set name = 'hacked' where org_id = 'bbbbbbbb-0000-0000-0000-000000000001' returning 1) select count(*)::int from u), 0, 'Org A user cannot update Org B');
-- 4. A cannot delete B
select is((with d as (delete from public.contacts where org_id = 'bbbbbbbb-0000-0000-0000-000000000001' returning 1) select count(*)::int from d), 0, 'Org A user cannot delete Org B');
-- 5. Owner can write in own org
select lives_ok($$insert into public.contacts (org_id, name) values ('aaaaaaaa-0000-0000-0000-000000000001', 'ok')$$, 'Owner can insert in own org');

-- 6. Viewer cannot write
reset role; select pg_temp.as_user('00000000-0000-0000-0000-0000000000a2');
select throws_ok($$insert into public.contacts (org_id, name) values ('aaaaaaaa-0000-0000-0000-000000000001', 'nope')$$, '42501', null, 'Viewer cannot insert');
select is((select count(*)::int from public.contacts), 2, 'Viewer can still read own org');

-- 7. Staff cannot modify roles; 8. nobody can promote themselves
reset role; select pg_temp.as_user('00000000-0000-0000-0000-0000000000a3');
select is((with u as (update public.memberships set role = 'admin' where user_id = '00000000-0000-0000-0000-0000000000a3' returning 1) select count(*)::int from u), 0, 'Staff cannot promote self');
select is((with u as (update public.memberships set role = 'viewer' where user_id = '00000000-0000-0000-0000-0000000000a2' returning 1) select count(*)::int from u), 0, 'Staff cannot change another member role');
reset role; select pg_temp.as_user('00000000-0000-0000-0000-0000000000a1');
select is((with u as (update public.memberships set role = 'admin' where user_id = '00000000-0000-0000-0000-0000000000a1' returning 1) select count(*)::int from u), 0, 'Owner cannot edit own membership row');

-- 9. Unauthenticated (anon) has no access
reset role; set local role anon;
select throws_ok($$select * from public.contacts$$, '42501', null, 'anon cannot read private records');

-- 10. Append-only ledgers cannot be mutated even by owners
reset role; select pg_temp.as_user('00000000-0000-0000-0000-0000000000a1');
select throws_ok($$update public.audit_logs set action = 'x'$$, '42501', null, 'audit_logs is append-only');
select throws_ok($$delete from public.stock_movements$$, '42501', null, 'stock_movements is append-only');

select * from finish();
rollback;

-- NOT YET COVERED (no storage buckets or realtime publications exist in this release): storage object policies and realtime
-- tenant boundaries. Add tests with the migration that introduces them.
