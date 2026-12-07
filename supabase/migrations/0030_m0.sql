-- 0030_m0.sql  ·  Around the Sun  ·  Batch M-0 (Dave, 7 Dec 2026)
-- 1. Section wheel favourites: up to 3 sections you pick, shown beside the section button for
--    one tap. Only the app's own section addresses are allowed.
--    (The time zone setting uses profiles.time_zone, which exists since 0004: nothing new.)
-- 2. Database version 30, and 30 on the update list.
-- Only adds things (one column). Safe to run more than once.
--
-- TO UNDO:
--   alter table public.profiles drop column if exists wheel_favourites;
--   then re-run the "database version" part of 0029_pin.sql, and:
--   delete from public.db_updates where n = 30;

-- =============================================================================
-- 1. Wheel favourites
-- =============================================================================
alter table public.profiles
  add column if not exists wheel_favourites text[] not null default '{}'
  check (cardinality(wheel_favourites) <= 3
         and wheel_favourites <@ array['/today', '/plan', '/calendar', '/habits', '/goals', '/food', '/invoices']::text[]);

-- =============================================================================
-- 2. Database version
-- =============================================================================
create or replace function public.app_db_version()
returns integer
language sql
immutable
security invoker
set search_path = ''
as $$
  select 30;
$$;
revoke execute on function public.app_db_version() from public, anon;
grant execute on function public.app_db_version() to authenticated, service_role;

insert into public.db_updates (n) values (30) on conflict (n) do nothing;
