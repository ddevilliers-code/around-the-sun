-- 0020_invoicing_more.sql  ·  Around the Sun  ·  Batch F-1: invoicing, properly (Dave, 2 Dec 2026)
-- Clients get first name, last name and company. Saved services and rates. Lines get an
-- optional date, unit and the shift (work block) they bill. Paid date. Default notes and
-- due-date choices. Only adds things. Safe to run more than once.
-- Nothing here talks to anything outside the app.
--
-- House rules enforced by the database itself:
--   * A shift can be on only one invoice at a time (a cancelled invoice frees it again),
--     and only YOUR OWN shifts can be billed.
--   * The paid date is only kept while the invoice is paid.
--
-- TO UNDO:
--   drop trigger if exists invoice_line_shift on public.invoice_lines;
--   drop function if exists public.invoice_line_shift();
--   drop trigger if exists client_name on public.clients;
--   drop function if exists public.client_name();
--   drop table if exists public.services;
--   alter table public.invoice_lines drop column if exists day, drop column if exists unit, drop column if exists block_id;
--   alter table public.invoices drop column if exists paid_on;
--   alter table public.clients drop column if exists first_name, drop column if exists last_name, drop column if exists company;
--   alter table public.business_profiles drop column if exists default_notes, drop column if exists terms_rule;
--   then re-run 0019_invoices.sql (puts invoice_guard, create_invoice and the version back to 19).

-- =============================================================================
-- 1. Clients: first name, last name, company
-- =============================================================================
alter table public.clients add column if not exists first_name text not null default '' check (char_length(first_name) <= 60);
alter table public.clients add column if not exists last_name  text not null default '' check (char_length(last_name) <= 60);
alter table public.clients add column if not exists company    text not null default '' check (char_length(company) <= 120);

-- Move existing clients across once: "Jane Citizen" -> first + last; anything else -> company.
update public.clients
   set first_name = split_part(btrim(name), ' ', 1),
       last_name  = split_part(btrim(name), ' ', 2)
 where first_name = '' and last_name = '' and company = ''
   and btrim(name) ~ '^\S+\s\S+$';
update public.clients
   set company = btrim(name)
 where first_name = '' and last_name = '' and company = '';

-- "name" stays (old invoices and backups use it) and is now built from the new fields:
-- the company if there is one, otherwise "First Last".
create or replace function public.client_name()
returns trigger
language plpgsql
security invoker
set search_path = ''
as $$
begin
  new.first_name := btrim(new.first_name);
  new.last_name  := btrim(new.last_name);
  new.company    := btrim(new.company);
  -- An old backup (before this update) has only "name": keep it as it is.
  if new.first_name <> '' or new.last_name <> '' or new.company <> '' then
    new.name := case when new.company <> '' then new.company
                     else btrim(new.first_name || ' ' || new.last_name) end;
  end if;
  return new;
end;
$$;
drop trigger if exists client_name on public.clients;
create trigger client_name before insert or update on public.clients
  for each row execute function public.client_name();

grant insert (name, email, address, abn, first_name, last_name, company) on public.clients to authenticated;
grant update (name, email, address, abn, first_name, last_name, company) on public.clients to authenticated;

-- =============================================================================
-- 2. Business details: default notes, due-date choice
-- =============================================================================
alter table public.business_profiles add column if not exists default_notes text not null default '' check (char_length(default_notes) <= 1000);
-- 'days' = terms_days after the invoice date; 'month_end' = end of that month; 'next_month_end' = end of next month.
alter table public.business_profiles add column if not exists terms_rule text not null default 'days'
  check (terms_rule in ('days', 'month_end', 'next_month_end'));
grant insert (default_notes, terms_rule) on public.business_profiles to authenticated;
grant update (default_notes, terms_rule) on public.business_profiles to authenticated;

-- =============================================================================
-- 3. Saved services and rates
-- =============================================================================
create table if not exists public.services (
  id         uuid primary key default gen_random_uuid(),
  user_id    uuid not null default auth.uid() references auth.users (id) on delete cascade,
  name       text not null check (char_length(btrim(name)) between 1 and 80),
  unit       text not null default 'hour' check (char_length(unit) between 1 and 12),
  unit_cents bigint not null check (unit_cents between 0 and 100000000),
  created_at timestamptz not null default now()
);
create index if not exists services_user on public.services (user_id, name);

alter table public.services enable row level security;
alter table public.services force row level security;
revoke all on public.services from anon, authenticated;

drop policy if exists "services: read own"   on public.services;
drop policy if exists "services: insert own" on public.services;
drop policy if exists "services: update own" on public.services;
drop policy if exists "services: delete own" on public.services;
create policy "services: read own" on public.services
  for select to authenticated using ((select auth.uid()) = user_id);
create policy "services: insert own" on public.services
  for insert to authenticated with check ((select auth.uid()) = user_id);
create policy "services: update own" on public.services
  for update to authenticated
  using ((select auth.uid()) = user_id)
  with check ((select auth.uid()) = user_id);
create policy "services: delete own" on public.services
  for delete to authenticated using ((select auth.uid()) = user_id);

grant select, delete on public.services to authenticated;
grant insert (name, unit, unit_cents) on public.services to authenticated;
grant update (name, unit, unit_cents) on public.services to authenticated;
grant select, insert, update, delete on public.services to service_role;

-- =============================================================================
-- 4. Lines: optional date, unit, and the shift they bill
-- =============================================================================
alter table public.invoice_lines add column if not exists day      date;
alter table public.invoice_lines add column if not exists unit     text not null default '' check (char_length(unit) <= 12);
alter table public.invoice_lines add column if not exists block_id uuid;
-- Only YOUR OWN work blocks can be billed (the pair must match a block of yours).
-- Blocks are normally only hidden, never removed; if one is removed for good, the
-- invoice line stays and just forgets which block it came from.
alter table public.invoice_lines drop constraint if exists invoice_lines_block_own;
alter table public.invoice_lines add constraint invoice_lines_block_own
  foreign key (block_id, user_id) references public.work_blocks (id, user_id) on delete set null (block_id);
create index if not exists invoice_lines_block on public.invoice_lines (block_id) where block_id is not null;

grant insert (day, unit, block_id) on public.invoice_lines to authenticated;
grant update (day, unit, block_id) on public.invoice_lines to authenticated;

-- A shift can't be on two invoices (unless the other one was cancelled).
create or replace function public.invoice_line_shift()
returns trigger
language plpgsql
security invoker
set search_path = ''
as $$
begin
  if new.block_id is not null and exists (
       select 1 from public.invoice_lines l
         join public.invoices i on i.id = l.invoice_id and i.user_id = l.user_id
        where l.block_id = new.block_id and l.id <> new.id and i.status <> 'cancelled') then
    raise exception 'That shift is already on another invoice.' using errcode = '23505';
  end if;
  return new;
end;
$$;
drop trigger if exists invoice_line_shift on public.invoice_lines;
create trigger invoice_line_shift before insert or update of block_id on public.invoice_lines
  for each row execute function public.invoice_line_shift();

-- =============================================================================
-- 5. Invoices: the date the money arrived
-- =============================================================================
alter table public.invoices add column if not exists paid_on date;
update public.invoices set paid_on = (paid_at at time zone 'Australia/Adelaide')::date
 where status = 'paid' and paid_on is null and paid_at is not null;
grant update (paid_on) on public.invoices to authenticated;

-- The guard from 0019, plus: the paid date is only kept while paid (today if not given).
create or replace function public.invoice_guard()
returns trigger
language plpgsql
security invoker
set search_path = ''
as $$
begin
  if old.status <> 'draft' and (
       new.number is distinct from old.number or new.client_id is distinct from old.client_id
    or new.issue_date is distinct from old.issue_date or new.due_date is distinct from old.due_date
    or new.gst is distinct from old.gst or new.notes is distinct from old.notes
    or new.snapshot is distinct from old.snapshot) then
    raise exception 'A sent invoice can''t be changed. Mark it cancelled and make a new one.';
  end if;

  if new.status is distinct from old.status then
    if not ((old.status = 'draft' and new.status = 'sent')
         or (old.status = 'sent'  and new.status in ('paid', 'cancelled'))
         or (old.status = 'paid'  and new.status = 'sent')) then
      raise exception 'An invoice can''t go from % to %.', old.status, new.status;
    end if;
    if new.status = 'sent' and old.status = 'draft' then
      new.sent_at := now();
      new.snapshot := jsonb_build_object(
        'business', (select to_jsonb(b) - 'logo' - 'email_template' - 'next_number' - 'default_notes'
                       from public.business_profiles b where b.user_id = new.user_id),
        'client',   (select to_jsonb(c) from public.clients c where c.id = new.client_id and c.user_id = new.user_id));
    end if;
    new.paid_at := case when new.status = 'paid' then now() else null end;
  end if;

  if new.status = 'paid' then
    new.paid_on := coalesce(new.paid_on, current_date);
  else
    new.paid_on := null;
  end if;
  return new;
end;
$$;

-- Making an invoice: the next number in one step (as 0019), now with your default notes.
create or replace function public.create_invoice(p_client uuid, p_issue date, p_due date)
returns uuid
language plpgsql
security invoker
set search_path = ''
as $$
declare
  v_prefix text;
  v_n      integer;
  v_gst    boolean;
  v_notes  text;
  v_id     uuid;
begin
  update public.business_profiles
     set next_number = next_number + 1
   where user_id = (select auth.uid())
  returning prefix, next_number - 1, gst_registered, default_notes into v_prefix, v_n, v_gst, v_notes;
  if not found then raise exception 'Fill in your business details first.'; end if;

  insert into public.invoices (number, client_id, issue_date, due_date, gst, notes)
  values (v_prefix || lpad(v_n::text, 4, '0'), p_client, p_issue, p_due, v_gst, coalesce(v_notes, ''))
  returning id into v_id;
  return v_id;
end;
$$;
revoke execute on function public.create_invoice(uuid, date, date) from public, anon;
grant execute on function public.create_invoice(uuid, date, date) to authenticated;

-- =============================================================================
-- 6. The database version (see 0018): this update is number 20
-- =============================================================================
create or replace function public.app_db_version()
returns integer
language sql
immutable
security invoker
set search_path = ''
as $$
  select 20;
$$;
revoke execute on function public.app_db_version() from public, anon;
grant execute on function public.app_db_version() to authenticated, service_role;
