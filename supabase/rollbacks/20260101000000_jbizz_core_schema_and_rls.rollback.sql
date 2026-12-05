-- ROLLBACK for 20260101000000_jbizz_core_schema_and_rls.sql
-- ⚠ DESTRUCTIVE: this drops the JBizz tables created by that migration and everything stored in them.
-- It is NOT a data-preserving rollback. Take a backup first (Supabase → Database → Backups) and
-- export any data you need. It refuses to run if business data exists unless you explicitly opt in:
--     select set_config('jbizz.allow_data_loss', 'yes', false);   -- run this in the same session first

do $$
declare n bigint := 0; t text;
begin
  foreach t in array array['contacts','leads','tasks','items','stock_movements','invoices','invoice_items','payments','expenses','audit_logs','engine_command_history','engine_feedback','organizations'] loop
    if to_regclass('public.' || t) is not null then
      execute format('select count(*) from public.%I', t) into n;
      if n > 0 and coalesce(current_setting('jbizz.allow_data_loss', true), 'no') <> 'yes' then
        raise exception 'Table % contains % rows. Rollback aborted to protect data. See instructions at the top of this file.', t, n;
      end if;
    end if;
  end loop;
end $$;

drop function if exists public.next_invoice_number(uuid, text);
drop function if exists public.create_organization(text, text, text);
drop table if exists public.engine_feedback, public.engine_command_history, public.audit_logs, public.expenses, public.payments,
  public.invoice_items, public.invoices, public.invoice_counters, public.stock_movements, public.items, public.tasks, public.leads,
  public.contacts, public.invitations, public.memberships, public.organizations, public.profiles cascade;
drop function if exists private.guard_invoice_status();
drop function if exists private.block_mutation();
drop function if exists private.set_updated_at();
drop function if exists private.has_role(uuid, text);
drop function if exists private.has_role(uuid, text[]);
drop function if exists private.is_member(uuid);
-- The private schema and extensions (pg_trgm, citext, pgcrypto) are intentionally left in place.
