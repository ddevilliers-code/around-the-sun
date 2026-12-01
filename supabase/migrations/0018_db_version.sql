-- 0018_db_version.sql  ·  Around the Sun  ·  Batch E-0 (Dave, 1 Dec 2026)
-- The database says which update it's on, so the app can show a clear
-- "Database update 0018 hasn't been run yet" strip instead of empty lists
-- (the 30 Nov "my Dump is empty" scare). Safe to run more than once.
--
-- EVERY FUTURE MIGRATION ends by replacing this function with its own number,
-- and src/lib/db-version.ts (DB_VERSION) is bumped to match.
--
-- TO UNDO (harmless to leave; the app then shows the "update not run" strip):
--   drop function if exists public.app_db_version();

create or replace function public.app_db_version()
returns integer
language sql
immutable
security invoker
set search_path = ''
as $$
  select 18;
$$;

revoke execute on function public.app_db_version() from public, anon;
grant execute on function public.app_db_version() to authenticated, service_role;
