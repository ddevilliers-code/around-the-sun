-- 0041_habit_times.sql  ·  Around the Sun  ·  Batch P-1: fewer areas (Dave, 11 Dec 2026)
-- Weekly and monthly habits with a set time (the weekly shop: Sunday 3:00 pm, 1 hour).
-- 1. habits.at_time: the time of day a habit happens (empty = with its morning, midday or
--    night routine, as before).
-- 2. habits.month_day: the day of the month for a monthly habit (29 to 31 mean the last day
--    in a shorter month).
-- 3. "monthly" joins the allowed "how often" words. THIS IS THE ONE LINE THAT REPLACES
--    SOMETHING: the old rule (daily, times a week, specific days) is swapped for a wider one
--    that also allows monthly. No habit is touched or removed by it. Dave's separate OK.
-- 4. A monthly habit must have its day.
-- 5. The app may fill in the two new fields on your own habits.
-- 6. Database version 41, and 41 on the update list.
-- Safe to run twice.
--
-- TO UNDO (needs Dave's separate OK; first change any monthly habit to another "how often"):
--   alter table public.habits drop constraint if exists habits_monthly_needs_day;
--   alter table public.habits drop constraint if exists habits_repeat_kind_check;
--   alter table public.habits add constraint habits_repeat_kind_check
--     check (repeat_kind in ('daily', 'times_per_week', 'days'));
--   alter table public.habits drop column if exists at_time, drop column if exists month_day;
--   then re-run the "database version" part of 0040_money_adds_up.sql, and:
--   delete from public.db_updates where n = 41;

alter table public.habits add column if not exists at_time time;
alter table public.habits add column if not exists month_day smallint
  check (month_day is null or month_day between 1 and 31);

-- The one replaced rule (see 3 above).
alter table public.habits drop constraint if exists habits_repeat_kind_check;
alter table public.habits add constraint habits_repeat_kind_check
  check (repeat_kind in ('daily', 'times_per_week', 'days', 'monthly'));

alter table public.habits drop constraint if exists habits_monthly_needs_day;
alter table public.habits add constraint habits_monthly_needs_day
  check (repeat_kind <> 'monthly' or month_day is not null);

grant insert (at_time, month_day), update (at_time, month_day) on public.habits to authenticated;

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
  select 41;
$$;
revoke execute on function public.app_db_version() from public, anon;
grant execute on function public.app_db_version() to authenticated, service_role;

insert into public.db_updates (n) values (41) on conflict (n) do nothing;
