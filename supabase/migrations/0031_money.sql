-- 0031_money.sql  ·  Around the Sun  ·  Batch D-1: the Money section (Dave's plan v2, 9 Dec 2026)
-- 1. Accounts (your 5 bank accounts, each with a job), budget lines, bills.
-- 2. Transactions (typed, statement CSV or the bank feed), splits, category rules.
-- 3. Money settings (allowance, tax buffer, Medicare levy) and tax brackets (preset from the
--    ATO page, or fetched by AI and used only after you approve them).
-- 4. The bank connection (which service, whether you approved the daily read, last sync).
--    NO bank logins or keys are ever stored: the read-only BankSync key lives only in
--    Vercel's encrypted settings.
-- 5. "Not a bill" for spotted bills (the existing suggestion_dismissals list gets a new kind).
-- 6. The section wheel may hold Money as a favourite.
-- 7. Database version 31, and 31 on the update list.
-- Money is stored as whole cents. Every table: row-level security, only your own rows.
-- Only adds things (new tables; two checks replaced by wider ones). Safe to run more than once.
--
-- TO UNDO (removes data: needs Dave's separate OK):
--   drop table if exists public.transaction_splits, public.transactions, public.bills,
--     public.budget_lines, public.money_rules, public.tax_brackets, public.money_settings,
--     public.bank_connections, public.money_accounts;
--   then re-run the "database version" part of 0030_m0.sql, and:
--   delete from public.db_updates where n = 31;
--   (the two widened checks can stay: they only allow more.)

-- =============================================================================
-- 1. Accounts, budget lines, bills
-- =============================================================================
create table if not exists public.money_accounts (
  id            uuid primary key default gen_random_uuid(),
  user_id       uuid not null default auth.uid() references auth.users (id) on delete cascade,
  name          text not null check (char_length(name) between 1 and 60),
  bank          text not null default '' check (char_length(bank) <= 40),
  job           text not null default 'other' check (job in ('business', 'bills', 'tax', 'spending', 'savings', 'other')),
  area          text not null default 'personal' check (area in ('personal', 'business')),
  buffer_cents  bigint not null default 0 check (buffer_cents between 0 and 100000000000),
  balance_cents bigint check (balance_cents between -100000000000 and 100000000000),
  balance_at    timestamptz,
  balance_from  text not null default 'typed' check (balance_from in ('typed', 'bank')),
  source_ref    text check (char_length(source_ref) <= 200),
  position      smallint not null default 0,
  created_at    timestamptz not null default now(),
  unique (id, user_id)
);

create table if not exists public.budget_lines (
  id           uuid primary key default gen_random_uuid(),
  user_id      uuid not null default auth.uid() references auth.users (id) on delete cascade,
  area         text not null default 'personal' check (area in ('personal', 'business')),
  flow         text not null default 'expense' check (flow in ('income', 'expense', 'transfer')),
  category     text not null default '' check (char_length(category) <= 40),
  item         text not null check (char_length(item) between 1 and 80),
  amount_cents bigint not null check (amount_cents between 1 and 100000000000),
  frequency    text not null default 'monthly' check (frequency in ('weekly', 'fortnightly', 'monthly', 'quarterly', 'yearly')),
  essential    boolean not null default false,
  account_id   uuid,
  notes        text not null default '' check (char_length(notes) <= 200),
  position     smallint not null default 0,
  created_at   timestamptz not null default now(),
  unique (id, user_id),
  foreign key (account_id, user_id) references public.money_accounts (id, user_id) on delete set null (account_id)
);

create table if not exists public.bills (
  id             uuid primary key default gen_random_uuid(),
  user_id        uuid not null default auth.uid() references auth.users (id) on delete cascade,
  name           text not null check (char_length(name) between 1 and 80),
  payee          text not null default '' check (char_length(payee) <= 80),
  match          text not null default '' check (char_length(match) <= 80),
  account_id     uuid,
  frequency      text not null default 'monthly' check (frequency in ('weekly', 'fortnightly', 'monthly', 'quarterly', 'yearly')),
  amount_cents   bigint not null check (amount_cents between 1 and 100000000000),
  next_due       date,
  active         boolean not null default true,
  variable       boolean not null default false,
  budget_line_id uuid,
  created_at     timestamptz not null default now(),
  unique (id, user_id),
  foreign key (account_id, user_id) references public.money_accounts (id, user_id) on delete set null (account_id),
  foreign key (budget_line_id, user_id) references public.budget_lines (id, user_id) on delete set null (budget_line_id)
);

-- =============================================================================
-- 2. Transactions, splits, rules
-- =============================================================================
create table if not exists public.transactions (
  id              uuid primary key default gen_random_uuid(),
  user_id         uuid not null default auth.uid() references auth.users (id) on delete cascade,
  account_id      uuid not null,
  posted_on       date not null,
  amount_cents    bigint not null check (amount_cents between -100000000000 and 100000000000 and amount_cents <> 0),
  description     text not null default '' check (char_length(description) <= 300),
  category        text not null default '' check (char_length(category) <= 40),
  kind            text not null default 'normal' check (kind in ('normal', 'transfer')),
  kind_by_hand    boolean not null default false,
  transfer_pair   uuid,
  income_type     text check (income_type in ('employee', 'sole_trader')),
  source          text not null default 'typed' check (source in ('typed', 'csv', 'banksync', 'pretend')),
  bank_id         text check (char_length(bank_id) <= 200),
  dedupe_key      text not null check (char_length(dedupe_key) <= 400),
  pending         boolean not null default false,
  created_at      timestamptz not null default now(),
  unique (id, user_id),
  -- One duplicate check for every source: the same transaction never lands twice.
  unique (user_id, account_id, dedupe_key),
  foreign key (account_id, user_id) references public.money_accounts (id, user_id) on delete cascade
);
create index if not exists transactions_by_day on public.transactions (user_id, posted_on desc);

create table if not exists public.transaction_splits (
  id             uuid primary key default gen_random_uuid(),
  user_id        uuid not null default auth.uid() references auth.users (id) on delete cascade,
  transaction_id uuid not null,
  category       text not null check (char_length(category) between 1 and 40),
  amount_cents   bigint not null check (amount_cents between -100000000000 and 100000000000 and amount_cents <> 0),
  created_at     timestamptz not null default now(),
  foreign key (transaction_id, user_id) references public.transactions (id, user_id) on delete cascade
);
create index if not exists transaction_splits_tx on public.transaction_splits (transaction_id);

create table if not exists public.money_rules (
  id          uuid primary key default gen_random_uuid(),
  user_id     uuid not null default auth.uid() references auth.users (id) on delete cascade,
  match       text not null check (char_length(match) between 2 and 80),
  category    text not null default '' check (char_length(category) <= 40),
  income_type text check (income_type in ('employee', 'sole_trader')),
  created_at  timestamptz not null default now(),
  unique (user_id, match)
);

-- =============================================================================
-- 3. Money settings and tax brackets
-- =============================================================================
create table if not exists public.money_settings (
  user_id           uuid primary key default auth.uid() references auth.users (id) on delete cascade,
  allowance_cents   bigint not null default 0 check (allowance_cents between 0 and 100000000000),
  set_aside_cents   bigint not null default 0 check (set_aside_cents between 0 and 100000000000),
  tax_buffer_pct    smallint not null default 10 check (tax_buffer_pct in (5, 10, 20)),
  medicare          boolean not null default true,
  created_at        timestamptz not null default now()
);

create table if not exists public.tax_brackets (
  id          uuid primary key default gen_random_uuid(),
  user_id     uuid not null default auth.uid() references auth.users (id) on delete cascade,
  fy          smallint not null check (fy between 2020 and 2100),
  rows        jsonb not null check (jsonb_typeof(rows) = 'array' and jsonb_array_length(rows) between 1 and 10),
  source_url  text not null default '' check (char_length(source_url) <= 300),
  source_date text not null default '' check (char_length(source_date) <= 40),
  origin      text not null default 'ai' check (origin in ('ai', 'preset')),
  status      text not null default 'pending' check (status in ('pending', 'active', 'replaced', 'rejected')),
  decided_at  timestamptz,
  created_at  timestamptz not null default now()
);
create index if not exists tax_brackets_by_year on public.tax_brackets (user_id, fy, status);

-- =============================================================================
-- 4. The bank connection (no logins, no keys)
-- =============================================================================
create table if not exists public.bank_connections (
  user_id       uuid primary key default auth.uid() references auth.users (id) on delete cascade,
  provider      text not null check (provider in ('banksync', 'pretend')),
  approved_at   timestamptz,
  last_sync_at  timestamptz,
  last_result   text not null default '' check (char_length(last_result) <= 300),
  -- The bank's account list from the last sync (ref, name), so you can link each to one of yours.
  found         jsonb not null default '[]' check (jsonb_typeof(found) = 'array' and jsonb_array_length(found) <= 30),
  created_at    timestamptz not null default now()
);

-- =============================================================================
-- Row-level security: each person reads and writes only their own rows
-- =============================================================================
do $$
declare t text;
begin
  foreach t in array array['money_accounts', 'budget_lines', 'bills', 'transactions', 'transaction_splits',
                           'money_rules', 'money_settings', 'tax_brackets', 'bank_connections'] loop
    execute format('alter table public.%I enable row level security', t);
    execute format('alter table public.%I force row level security', t);
    execute format('revoke all on public.%I from anon, authenticated', t);
    execute format('drop policy if exists "%s: own rows" on public.%I', t, t);
    execute format('create policy "%s: own rows" on public.%I for all to authenticated using ((select auth.uid()) = user_id) with check ((select auth.uid()) = user_id)', t, t);
    execute format('grant select, insert, update, delete on public.%I to authenticated', t);
    execute format('grant select, insert, update, delete on public.%I to service_role', t);
  end loop;
end $$;

-- =============================================================================
-- 5. "Not a bill": a new kind on the existing dismissals list
-- =============================================================================
alter table public.suggestion_dismissals drop constraint if exists suggestion_dismissals_kind_check;
alter table public.suggestion_dismissals add constraint suggestion_dismissals_kind_check
  check (kind in ('habit_pattern', 'duplicate', 'bill'));

-- =============================================================================
-- 6. Money in the section wheel favourites
-- =============================================================================
alter table public.profiles drop constraint if exists profiles_wheel_favourites_check;
alter table public.profiles add constraint profiles_wheel_favourites_check
  check (cardinality(wheel_favourites) <= 3
         and wheel_favourites <@ array['/today', '/plan', '/calendar', '/habits', '/goals', '/food', '/money', '/invoices']::text[]);

-- =============================================================================
-- 7. Database version
-- =============================================================================
create or replace function public.app_db_version()
returns integer
language sql
immutable
security invoker
set search_path = ''
as $$
  select 31;
$$;
revoke execute on function public.app_db_version() from public, anon;
grant execute on function public.app_db_version() to authenticated, service_role;

insert into public.db_updates (n) values (31) on conflict (n) do nothing;
