-- 0026_db_updates.sql  ·  Around the Sun  ·  Batch L-0: notice a skipped database update (Dave, 6 Dec 2026)
-- Until now the app only checked the newest update number. 0023 sets the number to 23 even if
-- 0022 was never run, so the red "database update" strip couldn't warn about a skipped one.
-- 1. A list of the updates that have been run ("db_updates"), filled in for 0018–0025 by
--    checking that what each one made is really there (a skipped one stays off the list).
-- 2. From now on every update adds its own number to the list (see the end of this file).
-- Not anyone's own data: logged-in users can read it, nobody can change it from the app.
-- Only adds things. Safe to run more than once. Nothing here talks to anything outside the app.
--
-- TO UNDO:
--   drop table if exists public.db_updates;
--   then re-run the "database version" part of 0025_dev_board_queue.sql (puts the version back to 25).

-- =============================================================================
-- 1. The list
-- =============================================================================
create table if not exists public.db_updates (
  n      smallint primary key check (n between 1 and 9999),
  run_at timestamptz not null default now()
);

alter table public.db_updates enable row level security;
alter table public.db_updates force row level security;
revoke all on public.db_updates from anon, authenticated;
grant select on public.db_updates to authenticated, service_role;
drop policy if exists "db_updates: logged-in users can read" on public.db_updates;
create policy "db_updates: logged-in users can read" on public.db_updates for select to authenticated using (true);

-- =============================================================================
-- 2. Updates 0018–0025: on the list only if what each one made is there
-- =============================================================================
insert into public.db_updates (n)
select u.n
from (values
  (18, to_regprocedure('public.app_db_version()') is not null),
  (19, to_regclass('public.invoices') is not null),
  (20, exists (select 1 from information_schema.columns where table_schema = 'public' and table_name = 'clients' and column_name = 'first_name')),
  (21, to_regclass('public.meals') is not null),
  (22, exists (select 1 from information_schema.columns where table_schema = 'public' and table_name = 'tasks' and column_name = 'repeat_every')),
  (23, to_regclass('public.app_ideas') is not null),
  (24, exists (select 1 from information_schema.columns where table_schema = 'public' and table_name = 'app_ideas' and column_name = 'kind')),
  (25, exists (select 1 from information_schema.columns where table_schema = 'public' and table_name = 'app_ideas' and column_name = 'batch'))
) as u(n, made)
where u.made
on conflict (n) do nothing;

-- =============================================================================
-- 3. Database version (the app checks it is at least this), and this update on the list
-- =============================================================================
create or replace function public.app_db_version()
returns integer
language sql
immutable
security invoker
set search_path = ''
as $$
  select 26;
$$;
revoke execute on function public.app_db_version() from public, anon;
grant execute on function public.app_db_version() to authenticated, service_role;

insert into public.db_updates (n) values (26) on conflict (n) do nothing;
