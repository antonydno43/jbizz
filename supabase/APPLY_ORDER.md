# Supabase migration apply order

> **Nothing here is applied automatically.** Apply each file yourself in the Supabase SQL Editor
> (development → staging → production, in that order, never skipping a verification step).
> Never edit or rename a migration after it has been applied; add a new, later file instead.

| # | Timestamp | File | Description | Depends on |
|---|-----------|------|-------------|-----------|
| 1 | `20260101000000` | `migrations/20260101000000_jbizz_core_schema_and_rls.sql` | Tenancy, CRM, inventory ledger, sales, payments, expenses, audit, JAI tables; helper functions `private.is_member` / `private.has_role`; forced RLS and policies; append-only triggers; invoice status guard; `create_organization` and `next_invoice_number` RPCs | A Supabase project (`auth.users`, `auth.uid()`) |

## Application sequence for migration 1
1. Take a backup (Database → Backups) of the target project.
2. Open **SQL Editor → New query**, paste the full contents of the file, **Run**.
3. Run the verification queries below and compare with the expected result.

### Verification queries & expected results
```sql
-- 1) every public table has RLS enabled AND forced → expect 0 rows
select c.relname from pg_class c join pg_namespace n on n.oid=c.relnamespace
where n.nspname='public' and c.relkind='r' and not (c.relrowsecurity and c.relforcerowsecurity);

-- 2) 17 tables exist → expect 17
select count(*) from information_schema.tables where table_schema='public'
  and table_name in ('profiles','organizations','memberships','invitations','contacts','leads','tasks','items','stock_movements',
                     'invoice_counters','invoices','invoice_items','payments','expenses','audit_logs','engine_command_history','engine_feedback');

-- 3) anon has no table privileges → expect 0 rows
select table_name, privilege_type from information_schema.role_table_grants where grantee='anon' and table_schema='public';

-- 4) helper functions exist and are executable by authenticated only → expect 3 rows, authenticated = true, anon = false
select p.proname, has_function_privilege('authenticated', p.oid, 'execute') as authenticated,
       has_function_privilege('anon', p.oid, 'execute') as anon
from pg_proc p join pg_namespace n on n.oid=p.pronamespace where n.nspname='private' and p.proname in ('is_member','has_role');

-- 5) policies exist → expect > 40
select count(*) from pg_policies where schemaname='public';
```

### Optional: run the RLS test-suite
On a **disposable** test database only: `create extension pgtap;` then run `supabase/tests/rls_isolation.test.sql`.
Expected: `14/14` passing. (Not executed in the build environment — see `docs/SECURITY.md`.)

## Rollback
| Migration | Rollback file | Instructions |
|-----------|---------------|--------------|
| 1 | `rollbacks/20260101000000_jbizz_core_schema_and_rls.rollback.sql` | **Destructive.** Drops all JBizz tables. Aborts if any table has rows unless you first run `select set_config('jbizz.allow_data_loss','yes',false);`. Always back up first. Rolling back cannot restore deleted data. |

## Important notes
* The sandbox runtime of this repository uses **Drizzle + local PostgreSQL** (`src/db/schema.ts`) with its own `users`/`sessions`
  tables. This migration is the Supabase-targeted equivalent (`profiles` → `auth.users`). See `docs/DECISIONS.md` (D-001).
* Tables **not yet created** (future additive migrations): plans/subscriptions/usage_counters, payment_events/refunds, messages/conversations/consents/suppression_list,
  jobs/job_attempts, rollup tables, notifications, platform-admin tables, quotes/sales_orders/credit_notes, suppliers/purchases/locations.
