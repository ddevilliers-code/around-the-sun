-- 0040_money_adds_up.sql  ·  Around the Sun  ·  Batch P-2: money that adds up (Dave, 11 Dec 2026)
-- 1. money_rules.as_transfer: a rule can say "anything with these words is a transfer between
--    my own accounts, not spending" (off for every rule there is today).
-- 2. bills.kept_amount_cents: "Keep mine". The real payment amount you've already seen and
--    chosen not to copy onto the bill, so it isn't mentioned again until a different one arrives.
-- 3. Database version 40, and 40 on the update list.
-- Only adds things. Safe to run twice.
--
-- TO UNDO (needs Dave's separate OK):
--   alter table public.money_rules drop column if exists as_transfer;
--   alter table public.bills drop column if exists kept_amount_cents;
--   then re-run the "database version" part of 0039_alerts.sql, and:
--   delete from public.db_updates where n = 40;

alter table public.money_rules add column if not exists as_transfer boolean not null default false;

alter table public.bills add column if not exists kept_amount_cents bigint
  check (kept_amount_cents is null or kept_amount_cents between 1 and 100000000000);

-- =============================================================================
-- Database version
-- =============================================================================
create or replace function public.app_db_version()
returns integer
language sql
immutable
security invoker
set search_path = ''
as $$
  select 40;
$$;
revoke execute on function public.app_db_version() from public, anon;
grant execute on function public.app_db_version() to authenticated, service_role;

insert into public.db_updates (n) values (40) on conflict (n) do nothing;
