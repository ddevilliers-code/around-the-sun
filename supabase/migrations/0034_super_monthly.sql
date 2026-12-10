-- 0034_super_monthly.sql  ·  Around the Sun  ·  Batch N-0: money tweaks, folds, cooking guide, food list (Dave, 10 Dec 2026)
-- 1. Money settings get "Super each month": what Dave puts aside monthly to pay into super in one
--    go before 30 June. Whole cents, $0 to $10,000, default $0. Shown on Income & tax as an estimate.
-- 2. Database version 34, and 34 on the update list.
-- Only adds things (one new column). Safe to run more than once.
--
-- TO UNDO (removes the super setting: needs Dave's separate OK):
--   alter table public.money_settings drop column if exists super_monthly_cents;
--   then re-run the "database version" part of 0033_money_currencies.sql, and:
--   delete from public.db_updates where n = 34;

alter table public.money_settings
  add column if not exists super_monthly_cents integer not null default 0
    check (super_monthly_cents between 0 and 1000000);

create or replace function public.app_db_version()
returns integer
language sql
immutable
security invoker
set search_path = ''
as $$
  select 34;
$$;
revoke execute on function public.app_db_version() from public, anon;
grant execute on function public.app_db_version() to authenticated, service_role;

insert into public.db_updates (n) values (34) on conflict (n) do nothing;
