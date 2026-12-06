-- 0028_l2.sql  ·  Around the Sun  ·  Batch L-2 (Dave, 7 Dec 2026)
-- 1. Business details: a percentage of each payment to put aside for tax (0-60, a reminder
--    only: the app never moves money).
-- 2. Recently deleted (Dave: 90 days): you can remove your OWN tasks and calendar events for
--    good, but only ones you deleted more than 90 days ago. The database itself enforces this:
--    anything newer, anything not deleted, or anyone else's can't be removed. The app does it
--    at most once a day, only when a backup has succeeded in the last 2 days and nothing is
--    paused, and writes it to the activity log. profiles.purged_on remembers the day.
-- 3. Habit blocks (Dave, 7 Dec 2026): the start times of the morning, midday and night habit
--    chunks in the day (Settings → Awake hours). Starting values 07:00, 12:30, 20:30.
-- 4. Database version 28, and 28 on the update list.
-- Only adds things (a column, one remove rule per table and its permission). Safe to run
-- more than once.
--
-- TO UNDO:
--   alter table public.business_profiles drop column if exists set_aside_pct;
--   drop policy if exists "tasks: remove own old deleted" on public.tasks;
--   drop policy if exists "events: remove own old deleted" on public.events;
--   revoke delete on public.tasks, public.events from authenticated;
--   alter table public.profiles drop column if exists purged_on, drop column if exists morning_habits_at,
--     drop column if exists midday_habits_at, drop column if exists night_habits_at;
--   then re-run the "database version" part of 0027_big_catch_up.sql, and:
--   delete from public.db_updates where n = 28;

-- =============================================================================
-- 1. Set-aside percentage
-- =============================================================================
alter table public.business_profiles
  add column if not exists set_aside_pct smallint not null default 0 check (set_aside_pct between 0 and 60);
grant insert (set_aside_pct), update (set_aside_pct) on public.business_profiles to authenticated;

-- =============================================================================
-- 2. Recently deleted: remove for good after 90 days
-- =============================================================================
alter table public.profiles
  add column if not exists purged_on date;

drop policy if exists "tasks: remove own old deleted" on public.tasks;
create policy "tasks: remove own old deleted" on public.tasks for delete to authenticated
  using ((select auth.uid()) = user_id and deleted_at is not null and deleted_at < now() - interval '90 days');
grant delete on public.tasks to authenticated;

drop policy if exists "events: remove own old deleted" on public.events;
create policy "events: remove own old deleted" on public.events for delete to authenticated
  using ((select auth.uid()) = user_id and deleted_at is not null and deleted_at < now() - interval '90 days');
grant delete on public.events to authenticated;

-- =============================================================================
-- 3. Habit block times
-- =============================================================================
alter table public.profiles
  add column if not exists morning_habits_at time default '07:00',
  add column if not exists midday_habits_at  time default '12:30',
  add column if not exists night_habits_at   time default '20:30';

-- =============================================================================
-- 4. Database version
-- =============================================================================
create or replace function public.app_db_version()
returns integer
language sql
immutable
security invoker
set search_path = ''
as $$
  select 28;
$$;
revoke execute on function public.app_db_version() from public, anon;
grant execute on function public.app_db_version() to authenticated, service_role;

insert into public.db_updates (n) values (28) on conflict (n) do nothing;
