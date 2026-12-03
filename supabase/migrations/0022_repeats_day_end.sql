-- 0022_repeats_day_end.sql  ·  Around the Sun  ·  Batch I-0: daily-use polish (Dave, 3 Dec 2026)
-- Custom repeats on tasks ("every 47 days after I tick it") and "my day ends at" (default 3 am).
-- Only adds things. Safe to run more than once. Nothing here talks to anything outside the app.
--
-- House rules enforced by the database itself:
--   * A custom repeat ("every") always has all three parts: how many (1-365), the unit
--     (day / week / month) and whether it counts from the tick or from a fixed start.
--     Any other repeat has none of them.
--   * Ticking a repeating task still refuses a next date that isn't after the current one.
--   * The day can end between midnight and 5 am.
--
-- TO UNDO (custom repeats turn back into "doesn't repeat"; day end goes back to midnight):
--   alter table public.tasks drop constraint if exists tasks_repeat_every_complete;
--   update public.tasks set repeat_kind = null, repeat_anchor = null, repeat_days = null
--     where repeat_kind = 'every';
--   alter table public.tasks drop column if exists repeat_every, drop column if exists repeat_unit,
--     drop column if exists repeat_after_done;
--   alter table public.tasks drop constraint if exists tasks_repeat_kind_ok;
--   alter table public.tasks add constraint tasks_repeat_kind_ok check (repeat_kind in
--     ('daily', 'weekly', 'fortnightly', 'monthly', 'quarterly', 'yearly', 'days'));
--   alter table public.profiles drop column if exists day_ends_at;
--   then re-run section 3 of 0007_goals.sql (tick_task) and the "database version" part of
--   0021_food_workouts.sql (puts the version back to 21).

-- =============================================================================
-- 1. Custom repeats: every N days / weeks / months, after the tick or on a fixed schedule
-- =============================================================================
alter table public.tasks
  add column if not exists repeat_every      smallint check (repeat_every between 1 and 365),
  add column if not exists repeat_unit       text check (repeat_unit in ('day', 'week', 'month')),
  add column if not exists repeat_after_done boolean;

-- The list of repeat kinds gains 'every'. (0005 added the list without a name, so any
-- old check on repeat_kind is found and replaced by one with a clear name.)
do $$
declare c record;
begin
  for c in
    select conname from pg_constraint
     where conrelid = 'public.tasks'::regclass and contype = 'c'
       and pg_get_constraintdef(oid) like '%fortnightly%'
       and conname <> 'tasks_repeat_kind_ok'
  loop
    execute format('alter table public.tasks drop constraint %I', c.conname);
  end loop;
end;
$$;
alter table public.tasks drop constraint if exists tasks_repeat_kind_ok;
alter table public.tasks add constraint tasks_repeat_kind_ok check (
  repeat_kind in ('daily', 'weekly', 'fortnightly', 'monthly', 'quarterly', 'yearly', 'days', 'every')
);

-- All three parts together, only on a custom repeat.
alter table public.tasks drop constraint if exists tasks_repeat_every_complete;
alter table public.tasks add constraint tasks_repeat_every_complete check (
  (repeat_kind = 'every' and repeat_every is not null and repeat_unit is not null and repeat_after_done is not null
     and repeat_days is null)
  or (repeat_kind is distinct from 'every' and repeat_every is null and repeat_unit is null and repeat_after_done is null)
);

grant insert (repeat_every, repeat_unit, repeat_after_done) on public.tasks to authenticated;
grant update (repeat_every, repeat_unit, repeat_after_done) on public.tasks to authenticated;

-- A repeating task's next copy keeps its custom repeat too (same as 0007, plus the three parts).
create or replace function public.tick_task(p_id uuid, p_next_due date)
returns void
language plpgsql
security invoker
set search_path = ''
as $$
declare
  t public.tasks;
begin
  update public.tasks set done_at = now()
   where id = p_id and deleted_at is null and done_at is null
  returning * into t;
  if not found then raise exception 'task cannot be ticked'; end if;

  if t.repeat_kind is not null and p_next_due is not null then
    if p_next_due <= coalesce(t.due_date, p_next_due - 1) then
      raise exception 'next date must be after the current one';
    end if;
    insert into public.tasks (title, category_id, rank, due_date, estimate_minutes, quantity,
                              repeat_kind, repeat_days, repeat_anchor, repeated_from, goal_id,
                              repeat_every, repeat_unit, repeat_after_done)
    values (t.title, t.category_id, t.rank, p_next_due, t.estimate_minutes, t.quantity,
            t.repeat_kind, t.repeat_days, t.repeat_anchor, t.id, t.goal_id,
            t.repeat_every, t.repeat_unit, t.repeat_after_done);
  end if;
end;
$$;
revoke execute on function public.tick_task(uuid, date) from public, anon;
grant execute on function public.tick_task(uuid, date) to authenticated;

-- =============================================================================
-- 2. "My day ends at": before this time, "today" is still the day before
-- =============================================================================
alter table public.profiles
  add column if not exists day_ends_at time not null default '03:00'
    check (day_ends_at between '00:00' and '05:00');

-- =============================================================================
-- 3. The database version (see 0018): this update is number 22
-- =============================================================================
create or replace function public.app_db_version()
returns integer
language sql
immutable
security invoker
set search_path = ''
as $$
  select 22;
$$;
revoke execute on function public.app_db_version() from public, anon;
grant execute on function public.app_db_version() to authenticated, service_role;
