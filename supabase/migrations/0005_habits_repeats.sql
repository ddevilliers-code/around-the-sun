-- 0005_habits_repeats.sql  ·  Around the Sun  ·  Phase 3b Habits and repeating tasks
-- Habits, habit ticks, and repeat settings on tasks. Row-level security on
-- every table: "only your own rows". Only adds things. Safe to run more than once.
--
-- TO UNDO (removes all habits and repeat settings for good): run these lines:
--   drop function if exists public.tick_task(uuid, date);
--   drop function if exists public.undo_tick_task(uuid);
--   drop table if exists public.habit_ticks, public.habits;
--   alter table public.tasks drop column if exists repeat_kind, drop column if exists repeat_days,
--     drop column if exists repeat_anchor, drop column if exists repeated_from;

-- =============================================================================
-- 1. Repeating tasks
-- =============================================================================
alter table public.tasks
  add column if not exists repeat_kind   text
    check (repeat_kind in ('daily', 'weekly', 'fortnightly', 'monthly', 'quarterly', 'yearly', 'days')),
  add column if not exists repeat_days   smallint[]
    check (repeat_days is null or (cardinality(repeat_days) between 1 and 7 and repeat_days <@ array[1,2,3,4,5,6,7]::smallint[])),
  add column if not exists repeat_anchor date,     -- the day the repeat started; every copy keeps it
  add column if not exists repeated_from uuid;     -- the task whose tick created this copy

alter table public.tasks drop constraint if exists tasks_repeat_complete;
alter table public.tasks add constraint tasks_repeat_complete check (
  repeat_kind is null
  or (repeat_anchor is not null and (repeat_kind <> 'days' or repeat_days is not null))
);

-- Ticking a repeating task can only ever make one live copy.
create unique index if not exists tasks_one_copy_per_tick
  on public.tasks (repeated_from) where repeated_from is not null and deleted_at is null;

grant insert (repeat_kind, repeat_days, repeat_anchor) on public.tasks to authenticated;
grant update (repeat_kind, repeat_days, repeat_anchor) on public.tasks to authenticated;

-- Tick a task done. If it repeats, make the next copy (next due date worked out
-- by the app) in the same step. Runs as the logged-in person: RLS still applies.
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
                              repeat_kind, repeat_days, repeat_anchor, repeated_from)
    values (t.title, t.category_id, t.rank, p_next_due, t.estimate_minutes, t.quantity,
            t.repeat_kind, t.repeat_days, t.repeat_anchor, t.id);
  end if;
end;
$$;

-- Undo a tick: not done any more, and the copy it made (if not done yet) is removed.
create or replace function public.undo_tick_task(p_id uuid)
returns void
language plpgsql
security invoker
set search_path = ''
as $$
begin
  update public.tasks set done_at = null
   where id = p_id and deleted_at is null and done_at is not null;
  if not found then raise exception 'task cannot be unticked'; end if;

  update public.tasks set deleted_at = now()
   where repeated_from = p_id and user_id = (select auth.uid())
     and deleted_at is null and done_at is null;
end;
$$;

-- tick_task fills in repeated_from on the copy, so inserts need that column.
-- (The copy's owner comes from the default, the logged-in person.)
grant insert (repeated_from) on public.tasks to authenticated;

revoke execute on function public.tick_task(uuid, date)  from public, anon;
revoke execute on function public.undo_tick_task(uuid)   from public, anon;
grant execute on function public.tick_task(uuid, date)  to authenticated;
grant execute on function public.undo_tick_task(uuid)   to authenticated;

-- =============================================================================
-- 2. Habits
-- =============================================================================
create table if not exists public.habits (
  id                uuid primary key default gen_random_uuid(),
  user_id           uuid not null default auth.uid() references auth.users (id) on delete cascade,
  name              text not null check (char_length(btrim(name)) between 1 and 60),
  category_id       uuid not null,
  routine           text not null check (routine in ('morning', 'midday', 'night')),
  repeat_kind       text not null default 'daily' check (repeat_kind in ('daily', 'times_per_week', 'days')),
  repeat_days       smallint[]
    check (repeat_days is null or (cardinality(repeat_days) between 1 and 7 and repeat_days <@ array[1,2,3,4,5,6,7]::smallint[])),
  times_per_week    smallint check (times_per_week between 1 and 6),
  allowance_minutes smallint check (allowance_minutes between 1 and 600),   -- used from slice 3e
  active            boolean not null default true,
  library_key       text check (char_length(library_key) <= 40),           -- set for starter-library habits
  created_at        timestamptz not null default now(),
  unique (id, user_id),
  foreign key (category_id, user_id) references public.categories (id, user_id) on delete cascade,
  check (repeat_kind <> 'days' or repeat_days is not null),
  check (repeat_kind <> 'times_per_week' or times_per_week is not null)
);
create unique index if not exists habits_one_per_library_item
  on public.habits (user_id, library_key) where library_key is not null;

alter table public.habits enable row level security;
alter table public.habits force row level security;
revoke all on public.habits from anon, authenticated;

drop policy if exists "habits: read own"   on public.habits;
drop policy if exists "habits: insert own" on public.habits;
drop policy if exists "habits: update own" on public.habits;
create policy "habits: read own" on public.habits
  for select to authenticated using ((select auth.uid()) = user_id);
create policy "habits: insert own" on public.habits
  for insert to authenticated with check ((select auth.uid()) = user_id);
create policy "habits: update own" on public.habits
  for update to authenticated
  using ((select auth.uid()) = user_id)
  with check ((select auth.uid()) = user_id);

-- No delete: switching a habit off keeps its history.
grant select on public.habits to authenticated;
grant insert (name, category_id, routine, repeat_kind, repeat_days, times_per_week, allowance_minutes, active, library_key)
  on public.habits to authenticated;
grant update (name, category_id, routine, repeat_kind, repeat_days, times_per_week, allowance_minutes, active)
  on public.habits to authenticated;
grant select, insert, update, delete on public.habits to service_role;

-- =============================================================================
-- 3. Habit ticks: one per habit per day, with a 1–3 rating
--    1 = Bare minimum · 2 = Good · 3 = Fully done and happy
-- =============================================================================
create table if not exists public.habit_ticks (
  id         uuid primary key default gen_random_uuid(),
  user_id    uuid not null default auth.uid() references auth.users (id) on delete cascade,
  habit_id   uuid not null,
  day        date not null,
  rating     smallint not null check (rating between 1 and 3),
  created_at timestamptz not null default now(),
  unique (habit_id, day),
  -- A tick can only belong to one of its owner's own habits.
  foreign key (habit_id, user_id) references public.habits (id, user_id) on delete cascade
);
create index if not exists habit_ticks_user_day on public.habit_ticks (user_id, day);

alter table public.habit_ticks enable row level security;
alter table public.habit_ticks force row level security;
revoke all on public.habit_ticks from anon, authenticated;

drop policy if exists "habit_ticks: read own"   on public.habit_ticks;
drop policy if exists "habit_ticks: insert own" on public.habit_ticks;
drop policy if exists "habit_ticks: update own" on public.habit_ticks;
drop policy if exists "habit_ticks: delete own" on public.habit_ticks;
create policy "habit_ticks: read own" on public.habit_ticks
  for select to authenticated using ((select auth.uid()) = user_id);
create policy "habit_ticks: insert own" on public.habit_ticks
  for insert to authenticated with check ((select auth.uid()) = user_id);
create policy "habit_ticks: update own" on public.habit_ticks
  for update to authenticated
  using ((select auth.uid()) = user_id)
  with check ((select auth.uid()) = user_id);
create policy "habit_ticks: delete own" on public.habit_ticks
  for delete to authenticated using ((select auth.uid()) = user_id);

-- Untick = remove that day's tick.
grant select, delete on public.habit_ticks to authenticated;
grant insert (habit_id, day, rating) on public.habit_ticks to authenticated;
grant update (rating) on public.habit_ticks to authenticated;
grant select, insert, update, delete on public.habit_ticks to service_role;
