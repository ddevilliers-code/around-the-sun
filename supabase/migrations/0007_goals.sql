-- 0007_goals.sql  ·  Around the Sun  ·  Phase 3d Goals
-- Goals (the ladder), recorded misses, and links from tasks and habits to goals.
-- Row-level security on every table: "only your own rows". Safe to run more than once.
--
-- TO UNDO (removes all goals for good): run these lines, then re-run the
-- tick_task function from 0005_habits_repeats.sql to restore the old version:
--   alter table public.tasks  drop constraint if exists tasks_goal_fk;
--   alter table public.habits drop constraint if exists habits_goal_fk;
--   alter table public.habits drop column if exists goal_id;
--   drop trigger if exists goals_check_ladder on public.goals;
--   drop function if exists public.goals_check_ladder();
--   drop function if exists public.goal_level_rank(text);
--   drop table if exists public.goal_misses, public.goals;

-- =============================================================================
-- 1. Goals
-- =============================================================================
create or replace function public.goal_level_rank(p_level text)
returns smallint
language sql
immutable
set search_path = ''
as $$
  select case p_level
    when 'tomorrow' then 1 when 'week' then 2 when 'month' then 3 when 'quarter' then 4
    when 'half_year' then 5 when 'year_1' then 6 when 'year_2' then 7 when 'year_3' then 8
    when 'year_4' then 9 when 'year_5' then 10 end::smallint;
$$;

create table if not exists public.goals (
  id          uuid primary key default gen_random_uuid(),
  user_id     uuid not null default auth.uid() references auth.users (id) on delete cascade,
  title       text not null check (char_length(btrim(title)) between 1 and 120),
  level       text not null check (public.goal_level_rank(level) is not null),
  category_id uuid not null,
  parent_id   uuid,
  target_date date not null,
  achieved_at timestamptz,
  dropped_at  timestamptz,          -- "let go": kept, with its history
  created_at  timestamptz not null default now(),
  unique (id, user_id),
  check (parent_id is null or parent_id <> id),
  foreign key (category_id, user_id) references public.categories (id, user_id) on delete cascade,
  -- A goal can only sit under one of its owner's own goals.
  foreign key (parent_id, user_id) references public.goals (id, user_id)
);
create index if not exists goals_user on public.goals (user_id);

-- Ladder rule: a goal can only sit under a BIGGER goal, so loops are impossible.
create or replace function public.goals_check_ladder()
returns trigger
language plpgsql
security invoker
set search_path = ''
as $$
declare
  v_parent_level text;
begin
  if new.parent_id is not null then
    select level into v_parent_level from public.goals where id = new.parent_id;
    if public.goal_level_rank(v_parent_level) <= public.goal_level_rank(new.level) then
      raise exception 'a goal can only sit under a bigger goal';
    end if;
  end if;
  if tg_op = 'UPDATE' and new.level <> old.level and exists (
    select 1 from public.goals c
     where c.parent_id = new.id and public.goal_level_rank(c.level) >= public.goal_level_rank(new.level)
  ) then
    raise exception 'a smaller goal under this one would no longer be smaller';
  end if;
  return new;
end;
$$;
drop trigger if exists goals_check_ladder on public.goals;
create trigger goals_check_ladder
  before insert or update of parent_id, level on public.goals
  for each row execute function public.goals_check_ladder();

alter table public.goals enable row level security;
alter table public.goals force row level security;
revoke all on public.goals from anon, authenticated;

drop policy if exists "goals: read own"   on public.goals;
drop policy if exists "goals: insert own" on public.goals;
drop policy if exists "goals: update own" on public.goals;
create policy "goals: read own" on public.goals
  for select to authenticated using ((select auth.uid()) = user_id);
create policy "goals: insert own" on public.goals
  for insert to authenticated with check ((select auth.uid()) = user_id);
create policy "goals: update own" on public.goals
  for update to authenticated
  using ((select auth.uid()) = user_id)
  with check ((select auth.uid()) = user_id);

-- No delete: letting go keeps the goal and its history.
grant select on public.goals to authenticated;
grant insert (title, level, category_id, parent_id, target_date) on public.goals to authenticated;
grant update (title, level, category_id, parent_id, target_date, achieved_at, dropped_at) on public.goals to authenticated;
grant select, insert, update, delete on public.goals to service_role;

-- =============================================================================
-- 2. Recorded misses: one line each time a missed goal gets a new date
--    (data for the later "why was it missed" feature)
-- =============================================================================
create table if not exists public.goal_misses (
  id          uuid primary key default gen_random_uuid(),
  user_id     uuid not null default auth.uid() references auth.users (id) on delete cascade,
  goal_id     uuid not null,
  due_date    date not null,
  recorded_at timestamptz not null default now(),
  foreign key (goal_id, user_id) references public.goals (id, user_id) on delete cascade
);

alter table public.goal_misses enable row level security;
alter table public.goal_misses force row level security;
revoke all on public.goal_misses from anon, authenticated;

drop policy if exists "goal_misses: read own"   on public.goal_misses;
drop policy if exists "goal_misses: insert own" on public.goal_misses;
create policy "goal_misses: read own" on public.goal_misses
  for select to authenticated using ((select auth.uid()) = user_id);
create policy "goal_misses: insert own" on public.goal_misses
  for insert to authenticated with check ((select auth.uid()) = user_id);

-- Add-only, like the activity log.
grant select on public.goal_misses to authenticated;
grant insert (goal_id, due_date) on public.goal_misses to authenticated;
grant select, insert, delete on public.goal_misses to service_role;

-- =============================================================================
-- 3. Links: tasks and habits can point at one of their owner's own goals
-- =============================================================================
alter table public.tasks drop constraint if exists tasks_goal_fk;
alter table public.tasks add constraint tasks_goal_fk
  foreign key (goal_id, user_id) references public.goals (id, user_id);
grant insert (goal_id), update (goal_id) on public.tasks to authenticated;

alter table public.habits add column if not exists goal_id uuid;
alter table public.habits drop constraint if exists habits_goal_fk;
alter table public.habits add constraint habits_goal_fk
  foreign key (goal_id, user_id) references public.goals (id, user_id);
grant insert (goal_id), update (goal_id) on public.habits to authenticated;

-- A repeating task's next copy keeps its goal (same as 0005, plus goal_id).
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
                              repeat_kind, repeat_days, repeat_anchor, repeated_from, goal_id)
    values (t.title, t.category_id, t.rank, p_next_due, t.estimate_minutes, t.quantity,
            t.repeat_kind, t.repeat_days, t.repeat_anchor, t.id, t.goal_id);
  end if;
end;
$$;
