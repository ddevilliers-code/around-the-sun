-- 0042_tax_set_aside.sql  ·  Around the Sun  ·  Batch R-1: tax and super on every invoice payment (Dave, 14 Dec 2026)
-- Money settings get three new fields:
-- 1. super_pct: super as a percent of each invoice payment (0 to 30, default 0 = off).
-- 2. super_in_tax_account: is super kept in the tax account too? (default yes)
-- 3. tax_opening_cents: what was already in the tax account for earlier years (default $0).
-- 4. Database version 42, and 42 on the update list.
-- Only adds things (three new columns). The app moves no money: these only change what it shows.
-- Safe to run more than once.
--
-- TO UNDO (removes the three settings: needs Dave's separate OK):
--   alter table public.money_settings drop column if exists super_pct,
--     drop column if exists super_in_tax_account, drop column if exists tax_opening_cents;
--   then re-run the "database version" part of 0041_habit_times.sql, and:
--   delete from public.db_updates where n = 42;

alter table public.money_settings
  add column if not exists super_pct smallint not null default 0
    check (super_pct between 0 and 30);
alter table public.money_settings
  add column if not exists super_in_tax_account boolean not null default true;
alter table public.money_settings
  add column if not exists tax_opening_cents bigint not null default 0
    check (tax_opening_cents between 0 and 100000000000);

create or replace function public.app_db_version()
returns integer
language sql
immutable
security invoker
set search_path = ''
as $$
  select 42;
$$;
revoke execute on function public.app_db_version() from public, anon;
grant execute on function public.app_db_version() to authenticated, service_role;

insert into public.db_updates (n) values (42) on conflict (n) do nothing;
