-- =====================================================================================
-- JBizz core schema + Row Level Security   (ADDITIVE — creates new objects only)
-- Purpose      : Tenancy (organizations/memberships/invitations), CRM, sales, payments, expenses,
--                inventory ledger, audit log and JAI history/feedback, all RLS-protected.
-- Dependencies : A Supabase project (auth schema + auth.users + auth.uid()). No earlier JBizz migration.
-- Applied by   : THE OWNER, manually, in the Supabase SQL Editor. Never applied automatically.
-- Backward compat: Creates objects only; uses IF NOT EXISTS so a re-run is harmless. No drops, no data changes.
-- Mirrors      : src/db/schema.ts (Drizzle, used by the sandbox runtime) and src/server/permissions/matrix.ts.
-- Rollback     : supabase/rollbacks/20260101000000_jbizz_core_schema_and_rls.rollback.sql
-- =====================================================================================

-- ---- Preconditions ----------------------------------------------------------------
do $$
begin
  if to_regnamespace('auth') is null or to_regprocedure('auth.uid()') is null then
    raise exception 'This migration requires a Supabase project (auth schema / auth.uid() not found).';
  end if;
end $$;

create extension if not exists pg_trgm;
create extension if not exists citext;
create extension if not exists pgcrypto;

create schema if not exists private;
revoke all on schema private from public, anon;
grant usage on schema private to authenticated;

-- ---- Shared helpers ---------------------------------------------------------------
create or replace function private.set_updated_at() returns trigger
language plpgsql set search_path = '' as $$
begin new.updated_at = now(); return new; end $$;

create or replace function private.block_mutation() returns trigger
language plpgsql set search_path = '' as $$
begin raise exception 'Table % is append-only', tg_table_name using errcode = '42501'; end $$;

-- ---- Identity & tenancy -----------------------------------------------------------
create table if not exists public.profiles (
  id uuid primary key references auth.users(id) on delete cascade,
  name text not null default '',
  created_at timestamptz not null default now()
);

create table if not exists public.organizations (
  id uuid primary key default gen_random_uuid(),
  name text not null check (char_length(name) between 2 and 120),
  gstin text,
  state_code text not null default '27',
  address text,
  currency text not null default 'INR',
  timezone text not null default 'Asia/Kolkata',
  fy_start_month int not null default 4 check (fy_start_month between 1 and 12),
  default_gst_bp int not null default 1800 check (default_gst_bp between 0 and 2800),
  invoice_prefix text not null default 'INV',
  auto_deduct_stock boolean not null default false,
  allow_negative_stock boolean not null default false,
  plan text not null default 'free',
  created_at timestamptz not null default now()
);

create table if not exists public.memberships (
  id uuid primary key default gen_random_uuid(),
  org_id uuid not null references public.organizations(id) on delete cascade,
  user_id uuid not null references auth.users(id) on delete cascade,
  role text not null check (role in ('owner','admin','accountant','sales','staff','viewer')),
  created_at timestamptz not null default now(),
  unique (org_id, user_id)
);
create index if not exists memberships_user_idx on public.memberships (user_id);

-- Membership helpers (SECURITY DEFINER, empty search_path, executable by authenticated only).
create or replace function private.is_member(p_org uuid) returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (select 1 from public.memberships m where m.org_id = p_org and m.user_id = (select auth.uid()));
$$;
create or replace function private.has_role(p_org uuid, p_roles text[]) returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (select 1 from public.memberships m
                 where m.org_id = p_org and m.user_id = (select auth.uid()) and m.role = any (p_roles));
$$;
create or replace function private.has_role(p_org uuid, p_role text) returns boolean
language sql stable security definer set search_path = '' as $$
  select private.has_role(p_org, array[p_role]);
$$;
revoke all on function private.is_member(uuid), private.has_role(uuid, text[]), private.has_role(uuid, text) from public, anon;
grant execute on function private.is_member(uuid), private.has_role(uuid, text[]), private.has_role(uuid, text) to authenticated;

create table if not exists public.invitations (
  id uuid primary key default gen_random_uuid(),
  org_id uuid not null references public.organizations(id) on delete cascade,
  email citext not null,
  role text not null check (role in ('admin','accountant','sales','staff','viewer')),
  token_hash text not null unique,
  invited_by uuid not null references auth.users(id),
  expires_at timestamptz not null,
  accepted_at timestamptz,
  revoked_at timestamptz,
  created_at timestamptz not null default now()
);
create index if not exists invitations_org_idx on public.invitations (org_id);

-- ---- CRM ----------------------------------------------------------------------------
create table if not exists public.contacts (
  id uuid primary key default gen_random_uuid(),
  org_id uuid not null references public.organizations(id) on delete cascade,
  name text not null, email citext, phone text, company_name text, gstin text, state_code text, notes text,
  created_at timestamptz not null default now()
);
create index if not exists contacts_org_name_idx on public.contacts (org_id, name);
create index if not exists contacts_name_trgm_idx on public.contacts using gin (name gin_trgm_ops);

create table if not exists public.leads (
  id uuid primary key default gen_random_uuid(),
  org_id uuid not null references public.organizations(id) on delete cascade,
  title text not null, contact_name text not null, email citext, phone text,
  source text not null default 'manual',
  stage text not null default 'new' check (stage in ('new','qualification','contacted','interested','proposal','negotiation','converted','lost')),
  score int not null default 0 check (score between 0 and 100),
  value_minor bigint not null default 0 check (value_minor >= 0),
  next_follow_up_on date,
  contact_id uuid references public.contacts(id) on delete set null,
  notes text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index if not exists leads_org_stage_idx on public.leads (org_id, stage);
drop trigger if exists leads_updated_at on public.leads;
create trigger leads_updated_at before update on public.leads for each row execute function private.set_updated_at();

create table if not exists public.tasks (
  id uuid primary key default gen_random_uuid(),
  org_id uuid not null references public.organizations(id) on delete cascade,
  title text not null, due_on date, done boolean not null default false,
  lead_id uuid references public.leads(id) on delete set null,
  contact_id uuid references public.contacts(id) on delete set null,
  created_by uuid references auth.users(id) on delete set null,
  created_at timestamptz not null default now()
);
create index if not exists tasks_org_due_idx on public.tasks (org_id, done, due_on);

-- ---- Inventory ----------------------------------------------------------------------
create table if not exists public.items (
  id uuid primary key default gen_random_uuid(),
  org_id uuid not null references public.organizations(id) on delete cascade,
  sku text not null, name text not null, hsn text, unit text not null default 'pcs',
  price_minor bigint not null default 0 check (price_minor >= 0),
  cost_minor bigint not null default 0 check (cost_minor >= 0),
  gst_rate_bp int not null default 1800 check (gst_rate_bp between 0 and 2800),
  reorder_level int not null default 0 check (reorder_level >= 0),
  lead_time_days int not null default 7,
  stock_qty int not null default 0,   -- cache of SUM(stock_movements.qty_delta)
  created_at timestamptz not null default now(),
  unique (org_id, sku)
);
create index if not exists items_org_name_idx on public.items (org_id, name);

create table if not exists public.stock_movements (   -- APPEND-ONLY ledger
  id uuid primary key default gen_random_uuid(),
  org_id uuid not null references public.organizations(id) on delete cascade,
  item_id uuid not null references public.items(id) on delete restrict,
  qty_delta int not null check (qty_delta <> 0),
  unit_cost_minor bigint,
  reason text not null check (reason in ('purchase','sale','adjustment','opening','transfer')),
  ref_type text, ref_id uuid, note text,
  created_by uuid references auth.users(id) on delete set null,
  created_at timestamptz not null default now()
);
create index if not exists stock_movements_org_item_idx on public.stock_movements (org_id, item_id, created_at desc);
drop trigger if exists stock_movements_append_only on public.stock_movements;
create trigger stock_movements_append_only before update or delete on public.stock_movements for each row execute function private.block_mutation();

-- ---- Sales & payments ---------------------------------------------------------------
create table if not exists public.invoice_counters (
  org_id uuid not null references public.organizations(id) on delete cascade,
  fy text not null, last_number int not null default 0,
  primary key (org_id, fy)
);

create table if not exists public.invoices (
  id uuid primary key default gen_random_uuid(),
  org_id uuid not null references public.organizations(id) on delete cascade,
  number text not null,
  contact_id uuid not null references public.contacts(id) on delete restrict,
  status text not null default 'draft' check (status in ('draft','sent','partially_paid','paid','overdue','void')),
  issue_date date not null, due_date date not null,
  place_of_supply text not null, reverse_charge boolean not null default false,
  subtotal_minor bigint not null default 0, discount_minor bigint not null default 0, taxable_minor bigint not null default 0,
  cgst_minor bigint not null default 0, sgst_minor bigint not null default 0, igst_minor bigint not null default 0,
  round_off_minor bigint not null default 0, total_minor bigint not null default 0, paid_minor bigint not null default 0,
  notes text, created_by uuid references auth.users(id) on delete set null,
  created_at timestamptz not null default now(),
  unique (org_id, number),
  check (paid_minor >= 0 and paid_minor <= total_minor and total_minor >= 0),
  check (due_date >= issue_date)
);
create index if not exists invoices_org_status_idx on public.invoices (org_id, status, due_date);
create index if not exists invoices_org_issue_idx on public.invoices (org_id, issue_date);
create index if not exists invoices_org_contact_idx on public.invoices (org_id, contact_id);

-- Status transitions mirror src/server/domain/invoice-status.ts
create or replace function private.guard_invoice_status() returns trigger
language plpgsql set search_path = '' as $$
begin
  if new.status is distinct from old.status then
    if not ((old.status = 'draft'          and new.status in ('sent','void'))
         or (old.status = 'sent'           and new.status in ('partially_paid','paid','overdue','void'))
         or (old.status = 'partially_paid' and new.status in ('partially_paid','paid','overdue'))
         or (old.status = 'overdue'        and new.status in ('partially_paid','paid','void'))) then
      raise exception 'Invalid invoice status transition % -> %', old.status, new.status using errcode = '23514';
    end if;
  end if;
  return new;
end $$;
drop trigger if exists invoices_status_guard on public.invoices;
create trigger invoices_status_guard before update on public.invoices for each row execute function private.guard_invoice_status();

create table if not exists public.invoice_items (
  id uuid primary key default gen_random_uuid(),
  org_id uuid not null references public.organizations(id) on delete cascade,
  invoice_id uuid not null references public.invoices(id) on delete cascade,
  item_id uuid references public.items(id) on delete set null,
  description text not null, hsn text, qty int not null check (qty > 0),
  unit_price_minor bigint not null default 0, discount_minor bigint not null default 0,
  gst_rate_bp int not null, taxable_minor bigint not null default 0,
  cgst_minor bigint not null default 0, sgst_minor bigint not null default 0, igst_minor bigint not null default 0,
  total_minor bigint not null default 0
);
create index if not exists invoice_items_invoice_idx on public.invoice_items (org_id, invoice_id);

create table if not exists public.payments (
  id uuid primary key default gen_random_uuid(),
  org_id uuid not null references public.organizations(id) on delete cascade,
  invoice_id uuid not null references public.invoices(id) on delete restrict,
  amount_minor bigint not null check (amount_minor > 0),
  method text not null, reference text, received_on date not null,
  created_by uuid references auth.users(id) on delete set null,
  created_at timestamptz not null default now()
);
create unique index if not exists payments_org_reference_uq on public.payments (org_id, reference);
create index if not exists payments_org_received_idx on public.payments (org_id, received_on);

create table if not exists public.expenses (
  id uuid primary key default gen_random_uuid(),
  org_id uuid not null references public.organizations(id) on delete cascade,
  category text not null, vendor text, description text,
  amount_minor bigint not null check (amount_minor > 0), tax_minor bigint not null default 0,
  payment_method text not null default 'cash',
  status text not null default 'pending' check (status in ('pending','approved','rejected')),
  expense_date date not null,
  created_by uuid references auth.users(id) on delete set null,
  created_at timestamptz not null default now()
);
create index if not exists expenses_org_date_idx on public.expenses (org_id, expense_date);

-- ---- Audit & JAI ----------------------------------------------------------------------
create table if not exists public.audit_logs (   -- APPEND-ONLY
  id uuid primary key default gen_random_uuid(),
  org_id uuid references public.organizations(id) on delete cascade,
  user_id uuid references auth.users(id) on delete set null,
  action text not null, entity_type text, entity_id text,
  metadata jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default now()
);
create index if not exists audit_logs_org_created_idx on public.audit_logs (org_id, created_at desc);
drop trigger if exists audit_logs_append_only on public.audit_logs;
create trigger audit_logs_append_only before update or delete on public.audit_logs for each row execute function private.block_mutation();

create table if not exists public.engine_command_history (
  id uuid primary key default gen_random_uuid(),
  org_id uuid not null references public.organizations(id) on delete cascade,
  user_id uuid not null references auth.users(id) on delete cascade,
  text text not null, language text not null default 'en', intent text not null,
  confidence real not null, status text not null, proposal jsonb, result_summary text,
  model_version text not null, created_at timestamptz not null default now()
);
create index if not exists engine_history_org_idx on public.engine_command_history (org_id, created_at desc);

create table if not exists public.engine_feedback (
  id uuid primary key default gen_random_uuid(),
  org_id uuid not null references public.organizations(id) on delete cascade,
  user_id uuid not null references auth.users(id) on delete cascade,
  command_id uuid references public.engine_command_history(id) on delete set null,
  original_text text not null, predicted_intent text not null,
  feedback_type text not null check (feedback_type in ('accepted','edited','rejected','helpful','unhelpful')),
  edited_text text, model_version text not null, created_at timestamptz not null default now()
);
create index if not exists engine_feedback_org_idx on public.engine_feedback (org_id, created_at desc);

-- ---- Privileges: deny by default --------------------------------------------------------
revoke all on all tables in schema public from anon, public;
grant select, insert, update, delete on all tables in schema public to authenticated;  -- RLS is the gate
revoke update, delete on public.stock_movements, public.audit_logs from authenticated;

-- ---- RLS: enable + force on EVERY table -------------------------------------------------
do $$
declare t text;
begin
  foreach t in array array['profiles','organizations','memberships','invitations','contacts','leads','tasks','items','stock_movements',
                           'invoice_counters','invoices','invoice_items','payments','expenses','audit_logs','engine_command_history','engine_feedback']
  loop
    execute format('alter table public.%I enable row level security', t);
    execute format('alter table public.%I force row level security', t);
  end loop;
end $$;

-- ---- Policies --------------------------------------------------------------------------
-- Generic org-scoped tables: any member may read; writes require a role (mirrors permission matrix).
do $$
declare
  r record;
  specs jsonb := '{
    "contacts":      ["owner","admin","sales","staff"],
    "leads":         ["owner","admin","sales","staff"],
    "tasks":         ["owner","admin","sales","staff"],
    "items":         ["owner","admin","staff"],
    "invoices":      ["owner","admin","accountant","sales"],
    "invoice_items": ["owner","admin","accountant","sales"],
    "payments":      ["owner","admin","accountant"],
    "expenses":      ["owner","admin","accountant","staff"]
  }';
begin
  for r in select key as t, value as roles from jsonb_each(specs) loop
    execute format('drop policy if exists %1$s_select on public.%1$I', r.t);
    execute format('drop policy if exists %1$s_insert on public.%1$I', r.t);
    execute format('drop policy if exists %1$s_update on public.%1$I', r.t);
    execute format('drop policy if exists %1$s_delete on public.%1$I', r.t);
    execute format('create policy %1$s_select on public.%1$I for select to authenticated using (private.is_member(org_id))', r.t);
    execute format('create policy %1$s_insert on public.%1$I for insert to authenticated with check (private.has_role(org_id, %2$L::text[]))', r.t, (select array_agg(x) from jsonb_array_elements_text(r.roles) x));
    execute format('create policy %1$s_update on public.%1$I for update to authenticated using (private.has_role(org_id, %2$L::text[])) with check (private.has_role(org_id, %2$L::text[]))', r.t, (select array_agg(x) from jsonb_array_elements_text(r.roles) x));
    execute format('create policy %1$s_delete on public.%1$I for delete to authenticated using (private.has_role(org_id, array[''owner'',''admin'']))', r.t);
  end loop;
end $$;

-- Stock ledger: read by members, insert by inventory writers; update/delete impossible (privileges + trigger).
drop policy if exists stock_movements_select on public.stock_movements;
drop policy if exists stock_movements_insert on public.stock_movements;
create policy stock_movements_select on public.stock_movements for select to authenticated using (private.is_member(org_id));
create policy stock_movements_insert on public.stock_movements for insert to authenticated with check (private.has_role(org_id, array['owner','admin','staff','accountant','sales']));

-- invoice_counters: no direct client access; written only by the SECURITY DEFINER function below.
-- (RLS is forced and no policy exists, so authenticated users cannot read or write it.)

-- Audit log: owners/admins/accountants read; nobody writes directly (use private.write_audit via the service role / definer functions).
drop policy if exists audit_logs_select on public.audit_logs;
create policy audit_logs_select on public.audit_logs for select to authenticated using (private.has_role(org_id, array['owner','admin','accountant']));

-- Organizations
drop policy if exists organizations_select on public.organizations;
drop policy if exists organizations_update on public.organizations;
drop policy if exists organizations_delete on public.organizations;
create policy organizations_select on public.organizations for select to authenticated using (private.is_member(id));
create policy organizations_update on public.organizations for update to authenticated using (private.has_role(id, array['owner','admin'])) with check (private.has_role(id, array['owner','admin']));
create policy organizations_delete on public.organizations for delete to authenticated using (private.has_role(id, 'owner'));
-- (no INSERT policy: organizations are created through public.create_organization below)

-- Memberships: members read; owners/admins manage. Nobody can change their OWN row (no self-promotion);
-- only owners can create/modify/remove owners.
drop policy if exists memberships_select on public.memberships;
drop policy if exists memberships_insert on public.memberships;
drop policy if exists memberships_update on public.memberships;
drop policy if exists memberships_delete on public.memberships;
create policy memberships_select on public.memberships for select to authenticated using (private.is_member(org_id));
create policy memberships_insert on public.memberships for insert to authenticated
  with check (user_id <> (select auth.uid()) and private.has_role(org_id, array['owner','admin']) and (role <> 'owner' or private.has_role(org_id, 'owner')));
create policy memberships_update on public.memberships for update to authenticated
  using (user_id <> (select auth.uid()) and private.has_role(org_id, array['owner','admin']) and (role <> 'owner' or private.has_role(org_id, 'owner')))
  with check (user_id <> (select auth.uid()) and private.has_role(org_id, array['owner','admin']) and (role <> 'owner' or private.has_role(org_id, 'owner')));
create policy memberships_delete on public.memberships for delete to authenticated
  using (user_id <> (select auth.uid()) and private.has_role(org_id, array['owner','admin']) and (role <> 'owner' or private.has_role(org_id, 'owner')));

-- Invitations: owners/admins only.
drop policy if exists invitations_all on public.invitations;
create policy invitations_all on public.invitations for all to authenticated
  using (private.has_role(org_id, array['owner','admin'])) with check (private.has_role(org_id, array['owner','admin']));

-- Profiles: own row, plus people who share an organization with you (read-only).
drop policy if exists profiles_select on public.profiles;
drop policy if exists profiles_insert on public.profiles;
drop policy if exists profiles_update on public.profiles;
create policy profiles_select on public.profiles for select to authenticated using (
  id = (select auth.uid()) or exists (select 1 from public.memberships a join public.memberships b on a.org_id = b.org_id
                                       where a.user_id = (select auth.uid()) and b.user_id = profiles.id));
create policy profiles_insert on public.profiles for insert to authenticated with check (id = (select auth.uid()));
create policy profiles_update on public.profiles for update to authenticated using (id = (select auth.uid())) with check (id = (select auth.uid()));

-- JAI history/feedback: private to the user inside the organization (never mixed across tenants).
drop policy if exists engine_history_select on public.engine_command_history;
drop policy if exists engine_history_insert on public.engine_command_history;
drop policy if exists engine_feedback_select on public.engine_feedback;
drop policy if exists engine_feedback_insert on public.engine_feedback;
create policy engine_history_select on public.engine_command_history for select to authenticated using (private.is_member(org_id) and (user_id = (select auth.uid()) or private.has_role(org_id, array['owner','admin'])));
create policy engine_history_insert on public.engine_command_history for insert to authenticated with check (private.is_member(org_id) and user_id = (select auth.uid()));
create policy engine_feedback_select on public.engine_feedback for select to authenticated using (private.is_member(org_id) and (user_id = (select auth.uid()) or private.has_role(org_id, array['owner','admin'])));
create policy engine_feedback_insert on public.engine_feedback for insert to authenticated with check (private.is_member(org_id) and user_id = (select auth.uid()));

-- ---- RPCs (SECURITY DEFINER, empty search_path) --------------------------------------------
-- Atomic org creation: organization + owner membership for the caller.
create or replace function public.create_organization(p_name text, p_state_code text default '27', p_gstin text default null)
returns uuid language plpgsql security definer set search_path = '' as $$
declare v_org uuid;
begin
  if (select auth.uid()) is null then raise exception 'Not authenticated' using errcode = '28000'; end if;
  insert into public.organizations (name, state_code, gstin) values (p_name, p_state_code, p_gstin) returning id into v_org;
  insert into public.memberships (org_id, user_id, role) values (v_org, (select auth.uid()), 'owner');
  insert into public.audit_logs (org_id, user_id, action, entity_type, entity_id) values (v_org, (select auth.uid()), 'org.created', 'organization', v_org::text);
  return v_org;
end $$;

-- Gapless per-org/per-FY numbering. Call inside the same transaction that inserts the invoice.
create or replace function public.next_invoice_number(p_org uuid, p_fy text)
returns int language plpgsql security definer set search_path = '' as $$
declare v int;
begin
  if not private.has_role(p_org, array['owner','admin','accountant','sales']) then raise exception 'Not permitted' using errcode = '42501'; end if;
  insert into public.invoice_counters (org_id, fy, last_number) values (p_org, p_fy, 1)
  on conflict (org_id, fy) do update set last_number = public.invoice_counters.last_number + 1
  returning last_number into v;
  return v;
end $$;

revoke all on function public.create_organization(text, text, text), public.next_invoice_number(uuid, text) from public, anon;
grant execute on function public.create_organization(text, text, text), public.next_invoice_number(uuid, text) to authenticated;

-- ---- Post-checks: fail loudly if any table lacks forced RLS ----------------------------------
do $$
declare bad text;
begin
  select string_agg(c.relname, ', ') into bad
  from pg_class c join pg_namespace n on n.oid = c.relnamespace
  where n.nspname = 'public' and c.relkind = 'r' and not (c.relrowsecurity and c.relforcerowsecurity);
  if bad is not null then raise exception 'Tables without forced RLS: %', bad; end if;
end $$;
