-- 0008_timers.sql  ·  Around the Sun  ·  Phase 3e Timers and estimates
-- Time logs: one row per timed run of a task or a habit. Row-level security:
-- "only your own rows". One running timer per person. Safe to run more than once.
--
-- TO UNDO (removes all timed runs for good): run these lines:
--   drop function if exists public.start_timer(uuid, uuid);
--   drop function if exists public.stop_timer();
--   drop table if exists public.time_logs;
--   alter table public.tasks drop constraint if exists tasks_id_user;

-- Lets other tables check "this task is MINE" (like categories and habits already do).
alter table public.tasks drop constraint if exists tasks_id_user;
alter table public.tasks add constraint tasks_id_user unique (id, user_id);

create table if not exists public.time_logs (
  id         uuid primary key default gen_random_uuid(),
  user_id    uuid not null default auth.uid() references auth.users (id) on delete cascade,
  task_id    uuid,
  habit_id   uuid,
  started_at timestamptz not null default now(),
  ended_at   timestamptz,
  minutes    numeric generated always as (extract(epoch from (ended_at - started_at)) / 60) stored,
  -- Exactly one of: a task or a habit.
  check ((task_id is null) <> (habit_id is null)),
  -- A run can't end before it started.
  check (ended_at is null or ended_at >= started_at),
  -- Only your own tasks and habits can be timed.
  foreign key (task_id, user_id)  references public.tasks (id, user_id)  on delete cascade,
  foreign key (habit_id, user_id) references public.habits (id, user_id) on delete cascade
);

-- One running timer per person.
create unique index if not exists time_logs_one_running
  on public.time_logs (user_id) where ended_at is null;
create index if not exists time_logs_task  on public.time_logs (task_id)  where task_id  is not null;
create index if not exists time_logs_habit on public.time_logs (habit_id) where habit_id is not null;

alter table public.time_logs enable row level security;
alter table public.time_logs force row level security;
revoke all on public.time_logs from anon, authenticated;

drop policy if exists "time_logs: read own"   on public.time_logs;
drop policy if exists "time_logs: insert own" on public.time_logs;
drop policy if exists "time_logs: update own" on public.time_logs;
drop policy if exists "time_logs: delete own" on public.time_logs;
create policy "time_logs: read own" on public.time_logs
  for select to authenticated using ((select auth.uid()) = user_id);
create policy "time_logs: insert own" on public.time_logs
  for insert to authenticated with check ((select auth.uid()) = user_id);
create policy "time_logs: update own" on public.time_logs
  for update to authenticated
  using ((select auth.uid()) = user_id)
  with check ((select auth.uid()) = user_id);
-- Removing a run started by accident.
create policy "time_logs: delete own" on public.time_logs
  for delete to authenticated using ((select auth.uid()) = user_id);

-- Start time always comes from the database clock (not the device), via start_timer.
grant select, delete on public.time_logs to authenticated;
grant insert (task_id, habit_id) on public.time_logs to authenticated;
grant update (ended_at) on public.time_logs to authenticated;
grant select, insert, update, delete on public.time_logs to service_role;

-- Stop whatever is running (database clock). Returns the stopped run's id, or null.
create or replace function public.stop_timer()
returns uuid
language plpgsql
security invoker
set search_path = ''
as $$
declare
  v_id uuid;
begin
  update public.time_logs set ended_at = now()
   where user_id = (select auth.uid()) and ended_at is null
  returning id into v_id;
  return v_id;
end;
$$;

-- Start timing a task or a habit. Stops any running timer first (one at a time).
create or replace function public.start_timer(p_task uuid, p_habit uuid)
returns uuid
language plpgsql
security invoker
set search_path = ''
as $$
declare
  v_id uuid;
begin
  perform public.stop_timer();
  insert into public.time_logs (task_id, habit_id) values (p_task, p_habit)
  returning id into v_id;
  return v_id;
end;
$$;

revoke execute on function public.stop_timer()            from public, anon;
revoke execute on function public.start_timer(uuid, uuid) from public, anon;
grant execute on function public.stop_timer()            to authenticated;
grant execute on function public.start_timer(uuid, uuid) to authenticated;
