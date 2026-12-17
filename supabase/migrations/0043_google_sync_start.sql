-- 0043_google_sync_start.sql  ·  Around the Sun  ·  Batch S-1: connect the real Google Calendar (Dave, 17 Dec 2026)
-- 1. connections.sync_started_at: when a Google sync last started (empty once it finishes), so
--    only one runs at a time and an event is never written to Google twice.
-- 2. You may change it on your own connection only (the row rules from 0017 still apply).
-- 3. Database version 43, and 43 on the update list.
-- Only adds things (one new column). Safe to run more than once.
--
-- TO UNDO (removes the column: needs Dave's separate OK):
--   alter table public.connections drop column if exists sync_started_at;
--   then re-run the "database version" part of 0042_tax_set_aside.sql, and:
--   delete from public.db_updates where n = 43;

alter table public.connections
  add column if not exists sync_started_at timestamptz;
grant update (sync_started_at) on public.connections to authenticated;

create or replace function public.app_db_version()
returns integer
language sql
immutable
security invoker
set search_path = ''
as $$
  select 43;
$$;
revoke execute on function public.app_db_version() from public, anon;
grant execute on function public.app_db_version() to authenticated, service_role;

insert into public.db_updates (n) values (43) on conflict (n) do nothing;
