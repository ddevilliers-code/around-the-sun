-- 0033_money_currencies.sql  ·  Around the Sun  ·  Batch D-3: Wise, Revolut and other currencies (Dave, 10 Dec 2026)
-- Everything comes through BankSync (Dave: "just get the bank sync data"). No exchange-rate service:
-- money in another currency shows in its own currency and is left out of the Australian-dollar totals.
-- 1. Each money account has a currency (three-letter code, e.g. AUD, ZAR, EUR). Australian dollars unless set.
-- 2. Each money account remembers when the bank feed last read it, so a read can work through many
--    accounts in batches (BankSync allows 10 requests a minute).
-- 3. The bank's account list from the last read may hold up to 60 accounts (was 30).
-- 4. Database version 33, and 33 on the update list.
-- Only adds things (two new columns; one check replaced by a wider one). Safe to run more than once.
--
-- TO UNDO (removes the currencies: needs Dave's separate OK):
--   alter table public.money_accounts drop column if exists currency, drop column if exists bank_read_at;
--   then re-run the "database version" part of 0032_account_nicknames.sql, and:
--   delete from public.db_updates where n = 33;
--   (the wider check can stay: it only allows more.)

alter table public.money_accounts
  add column if not exists currency text not null default 'AUD' check (currency ~ '^[A-Z]{3}$'),
  add column if not exists bank_read_at timestamptz;

alter table public.bank_connections drop constraint if exists bank_connections_found_check;
alter table public.bank_connections add constraint bank_connections_found_check
  check (jsonb_typeof(found) = 'array' and jsonb_array_length(found) <= 60);

create or replace function public.app_db_version()
returns integer
language sql
immutable
security invoker
set search_path = ''
as $$
  select 33;
$$;
revoke execute on function public.app_db_version() from public, anon;
grant execute on function public.app_db_version() to authenticated, service_role;

insert into public.db_updates (n) values (33) on conflict (n) do nothing;
