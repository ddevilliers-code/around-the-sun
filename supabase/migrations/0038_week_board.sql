-- 0038_week_board.sql  ·  Around the Sun  ·  Batch O-3: the workflow loop (Dave, 11 Dec 2026)
-- 1. tasks.sprint_week: the Monday of the week you picked a task for (empty = not picked).
--    tasks.sprint_state: 'committed' (on This week) or 'doing' (pulled onto Today from the
--    week board). Both are set together or both empty.
-- 2. profiles.morning_checkin_on: the last day you did (or skipped) the morning check-in,
--    so it shows once a day.
-- 3. The app may change the two new task fields on your own tasks (the tasks table only lets
--    the app change named fields; row-level security still limits it to your own rows).
-- 4. Database version 38, and 38 on the update list.
-- Only adds things (three nullable columns, one index, one permission). Safe to run twice.
--
-- TO UNDO (needs Dave's separate OK):
--   revoke update (sprint_week, sprint_state) on public.tasks from authenticated;
--   drop index if exists public.tasks_sprint_week_idx;
--   alter table public.tasks drop column if exists sprint_state, drop column if exists sprint_week;
--   alter table public.profiles drop column if exists morning_checkin_on;
--   then re-run the "database version" part of 0037_look_parts.sql, and:
--   delete from public.db_updates where n = 38;

alter table public.tasks add column if not exists sprint_week date;
alter table public.tasks add column if not exists sprint_state text;
alter table public.profiles add column if not exists morning_checkin_on date;

do $$
begin
  if not exists (select 1 from pg_constraint where conname = 'tasks_sprint_check') then
    alter table public.tasks add constraint tasks_sprint_check
      check (
        (sprint_week is null and sprint_state is null)
        or (
          sprint_week is not null
          and sprint_state is not null
          and extract(isodow from sprint_week) = 1
          and sprint_state in ('committed', 'doing')
        )
      );
  end if;
end $$;

create index if not exists tasks_sprint_week_idx on public.tasks (user_id, sprint_week) where sprint_week is not null;

grant update (sprint_week, sprint_state) on public.tasks to authenticated;

create or replace function public.app_db_version()
returns integer
language sql
immutable
security invoker
set search_path = ''
as $$
  select 38;
$$;
revoke execute on function public.app_db_version() from public, anon;
grant execute on function public.app_db_version() to authenticated, service_role;

insert into public.db_updates (n) values (38) on conflict (n) do nothing;
