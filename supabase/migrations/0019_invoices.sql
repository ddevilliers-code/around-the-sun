-- 0019_invoices.sql  ·  Around the Sun  ·  Batch F-0: a simple Invoices tab (Dave, 2 Dec 2026)
-- Your business details (branding), clients, invoices and their lines.
-- Row-level security on every new table: "only your own rows".
-- Only adds things. Safe to run more than once. Nothing here talks to anything outside the app.
--
-- House rules enforced by the database itself (not just the screens):
--   * Money is whole cents. Invoice numbers never repeat (per person).
--   * Only a DRAFT can be edited or deleted. Once sent, an invoice's content is frozen
--     (only its status can move: sent <-> paid, or cancelled), and your business and
--     client details are copied onto it, so changing your ABN later can't rewrite it.
--
-- TO UNDO (removes all invoices, clients and business details for good):
--   drop function if exists public.create_invoice(uuid, date, date);
--   drop function if exists public.invoice_guard() cascade;
--   drop table if exists public.invoice_lines, public.invoices, public.clients, public.business_profiles;
--   then re-run 0018_db_version.sql (puts the version back to 18).

-- =============================================================================
-- 1. Your business details (one row per person)
-- =============================================================================
create table if not exists public.business_profiles (
  user_id        uuid primary key default auth.uid() references auth.users (id) on delete cascade,
  name           text not null default '' check (char_length(name) <= 120),
  abn            text not null default '' check (char_length(abn) <= 20),
  address        text not null default '' check (char_length(address) <= 400),
  email          text not null default '' check (char_length(email) <= 200),
  phone          text not null default '' check (char_length(phone) <= 40),
  pay_details    text not null default '' check (char_length(pay_details) <= 600),
  -- A small PNG or JPEG, stored as a data address. Never SVG (it can carry scripts).
  logo           text check (logo is null or (
                   char_length(logo) <= 420000
                   and (logo like 'data:image/png;base64,%' or logo like 'data:image/jpeg;base64,%'))),
  accent         text not null default '#1e6fd9' check (accent ~ '^#[0-9a-fA-F]{6}$'),
  gst_registered boolean not null default false,
  prefix         text not null default 'INV-' check (char_length(prefix) <= 12),
  next_number    integer not null default 1 check (next_number between 1 and 999999),
  terms_days     smallint not null default 14 check (terms_days between 0 and 120),
  email_template text check (email_template is null or char_length(email_template) <= 2000),
  updated_at     timestamptz not null default now()
);

alter table public.business_profiles enable row level security;
alter table public.business_profiles force row level security;
revoke all on public.business_profiles from anon, authenticated;

drop policy if exists "business_profiles: read own"   on public.business_profiles;
drop policy if exists "business_profiles: insert own" on public.business_profiles;
drop policy if exists "business_profiles: update own" on public.business_profiles;
create policy "business_profiles: read own" on public.business_profiles
  for select to authenticated using ((select auth.uid()) = user_id);
create policy "business_profiles: insert own" on public.business_profiles
  for insert to authenticated with check ((select auth.uid()) = user_id);
create policy "business_profiles: update own" on public.business_profiles
  for update to authenticated
  using ((select auth.uid()) = user_id)
  with check ((select auth.uid()) = user_id);

grant select on public.business_profiles to authenticated;
grant insert (name, abn, address, email, phone, pay_details, logo, accent, gst_registered, prefix, next_number, terms_days, email_template)
  on public.business_profiles to authenticated;
grant update (name, abn, address, email, phone, pay_details, logo, accent, gst_registered, prefix, next_number, terms_days, email_template, updated_at)
  on public.business_profiles to authenticated;
grant select, insert, update, delete on public.business_profiles to service_role;

-- =============================================================================
-- 2. Clients (the people you bill)
-- =============================================================================
create table if not exists public.clients (
  id         uuid primary key default gen_random_uuid(),
  user_id    uuid not null default auth.uid() references auth.users (id) on delete cascade,
  name       text not null check (char_length(btrim(name)) between 1 and 120),
  email      text not null default '' check (char_length(email) <= 200),
  address    text not null default '' check (char_length(address) <= 400),
  abn        text not null default '' check (char_length(abn) <= 20),
  created_at timestamptz not null default now(),
  unique (id, user_id)
);

alter table public.clients enable row level security;
alter table public.clients force row level security;
revoke all on public.clients from anon, authenticated;

drop policy if exists "clients: read own"   on public.clients;
drop policy if exists "clients: insert own" on public.clients;
drop policy if exists "clients: update own" on public.clients;
drop policy if exists "clients: delete own" on public.clients;
create policy "clients: read own" on public.clients
  for select to authenticated using ((select auth.uid()) = user_id);
create policy "clients: insert own" on public.clients
  for insert to authenticated with check ((select auth.uid()) = user_id);
create policy "clients: update own" on public.clients
  for update to authenticated
  using ((select auth.uid()) = user_id)
  with check ((select auth.uid()) = user_id);
create policy "clients: delete own" on public.clients
  for delete to authenticated using ((select auth.uid()) = user_id);

grant select, delete on public.clients to authenticated;
grant insert (name, email, address, abn) on public.clients to authenticated;
grant update (name, email, address, abn) on public.clients to authenticated;
grant select, insert, update, delete on public.clients to service_role;

-- =============================================================================
-- 3. Invoices
-- =============================================================================
create table if not exists public.invoices (
  id         uuid primary key default gen_random_uuid(),
  user_id    uuid not null default auth.uid() references auth.users (id) on delete cascade,
  number     text not null check (char_length(number) between 1 and 24),
  client_id  uuid not null,
  issue_date date not null,
  due_date   date not null,
  status     text not null default 'draft' check (status in ('draft', 'sent', 'paid', 'cancelled')),
  gst        boolean not null default false,
  notes      text not null default '' check (char_length(notes) <= 1000),
  -- Your business and client details as they were when it was sent (frozen).
  snapshot   jsonb,
  sent_at    timestamptz,
  paid_at    timestamptz,
  created_at timestamptz not null default now(),
  unique (id, user_id),
  unique (user_id, number),         -- an invoice number never repeats
  check (due_date >= issue_date),
  -- A client who has invoices can't be deleted (keeps old invoices whole).
  foreign key (client_id, user_id) references public.clients (id, user_id) on delete restrict
);
create index if not exists invoices_user_created on public.invoices (user_id, created_at desc);

alter table public.invoices enable row level security;
alter table public.invoices force row level security;
revoke all on public.invoices from anon, authenticated;

drop policy if exists "invoices: read own"          on public.invoices;
drop policy if exists "invoices: insert own"        on public.invoices;
drop policy if exists "invoices: update own"        on public.invoices;
drop policy if exists "invoices: delete own drafts" on public.invoices;
create policy "invoices: read own" on public.invoices
  for select to authenticated using ((select auth.uid()) = user_id);
create policy "invoices: insert own" on public.invoices
  for insert to authenticated with check ((select auth.uid()) = user_id and status = 'draft');
create policy "invoices: update own" on public.invoices
  for update to authenticated
  using ((select auth.uid()) = user_id)
  with check ((select auth.uid()) = user_id);
-- Only a draft can be deleted. A sent invoice can only be marked cancelled.
create policy "invoices: delete own drafts" on public.invoices
  for delete to authenticated using ((select auth.uid()) = user_id and status = 'draft');

grant select, delete on public.invoices to authenticated;
grant insert (number, client_id, issue_date, due_date, gst, notes) on public.invoices to authenticated;
grant update (client_id, issue_date, due_date, gst, notes, status) on public.invoices to authenticated;
grant select, insert, update, delete on public.invoices to service_role;

-- The guard: a sent invoice's content can't change; status moves only along allowed paths;
-- sending copies your business and client details onto the invoice.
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
        'business', (select to_jsonb(b) - 'logo' - 'email_template' - 'next_number'
                       from public.business_profiles b where b.user_id = new.user_id),
        'client',   (select to_jsonb(c) from public.clients c where c.id = new.client_id and c.user_id = new.user_id));
    end if;
    new.paid_at := case when new.status = 'paid' then now() else null end;
  end if;
  return new;
end;
$$;

drop trigger if exists invoice_guard on public.invoices;
create trigger invoice_guard before update on public.invoices
  for each row execute function public.invoice_guard();

-- Making an invoice takes the next number in one step, so two can never share one.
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
  v_id     uuid;
begin
  update public.business_profiles
     set next_number = next_number + 1
   where user_id = (select auth.uid())
  returning prefix, next_number - 1, gst_registered into v_prefix, v_n, v_gst;
  if not found then raise exception 'Fill in your business details first.'; end if;

  insert into public.invoices (number, client_id, issue_date, due_date, gst)
  values (v_prefix || lpad(v_n::text, 4, '0'), p_client, p_issue, p_due, v_gst)
  returning id into v_id;
  return v_id;
end;
$$;
revoke execute on function public.create_invoice(uuid, date, date) from public, anon;
grant execute on function public.create_invoice(uuid, date, date) to authenticated;

-- =============================================================================
-- 4. Invoice lines (only changeable while the invoice is a draft)
-- =============================================================================
create table if not exists public.invoice_lines (
  id          uuid primary key default gen_random_uuid(),
  user_id     uuid not null default auth.uid() references auth.users (id) on delete cascade,
  invoice_id  uuid not null,
  position    smallint not null default 0,
  description text not null check (char_length(btrim(description)) between 1 and 300),
  quantity    numeric(10, 2) not null default 1 check (quantity > 0 and quantity <= 100000),
  unit_cents  bigint not null check (unit_cents between 0 and 100000000),
  created_at  timestamptz not null default now(),
  foreign key (invoice_id, user_id) references public.invoices (id, user_id) on delete cascade
);
create index if not exists invoice_lines_invoice on public.invoice_lines (invoice_id, position);

alter table public.invoice_lines enable row level security;
alter table public.invoice_lines force row level security;
revoke all on public.invoice_lines from anon, authenticated;

drop policy if exists "invoice_lines: read own"          on public.invoice_lines;
drop policy if exists "invoice_lines: insert own draft"  on public.invoice_lines;
drop policy if exists "invoice_lines: update own draft"  on public.invoice_lines;
drop policy if exists "invoice_lines: delete own draft"  on public.invoice_lines;
create policy "invoice_lines: read own" on public.invoice_lines
  for select to authenticated using ((select auth.uid()) = user_id);
create policy "invoice_lines: insert own draft" on public.invoice_lines
  for insert to authenticated with check (
    (select auth.uid()) = user_id
    and exists (select 1 from public.invoices i where i.id = invoice_id and i.user_id = (select auth.uid()) and i.status = 'draft'));
create policy "invoice_lines: update own draft" on public.invoice_lines
  for update to authenticated
  using (
    (select auth.uid()) = user_id
    and exists (select 1 from public.invoices i where i.id = invoice_id and i.user_id = (select auth.uid()) and i.status = 'draft'))
  with check ((select auth.uid()) = user_id);
create policy "invoice_lines: delete own draft" on public.invoice_lines
  for delete to authenticated using (
    (select auth.uid()) = user_id
    and exists (select 1 from public.invoices i where i.id = invoice_id and i.user_id = (select auth.uid()) and i.status = 'draft'));

grant select, delete on public.invoice_lines to authenticated;
grant insert (invoice_id, position, description, quantity, unit_cents) on public.invoice_lines to authenticated;
grant update (position, description, quantity, unit_cents) on public.invoice_lines to authenticated;
grant select, insert, update, delete on public.invoice_lines to service_role;

-- =============================================================================
-- 5. The database version (see 0018): this update is number 19
-- =============================================================================
create or replace function public.app_db_version()
returns integer
language sql
immutable
security invoker
set search_path = ''
as $$
  select 19;
$$;
revoke execute on function public.app_db_version() from public, anon;
grant execute on function public.app_db_version() to authenticated, service_role;
