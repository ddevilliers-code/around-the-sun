-- 0006_events_plans.sql  ·  Around the Sun  ·  Phase 3c Plan, events, nightly review
-- Events (fixed-time items), day plans (per-day awake hours and "day confirmed"),
-- usual awake hours, and the little frog. Row-level security on every table:
-- "only your own rows". Only adds things. Safe to run more than once.
--
-- TO UNDO (removes all events and day plans for good): run these lines:
--   drop function if exists public.crown_little_frog(uuid);
--   drop table if exists public.day_plans, public.events;
--   alter table public.profiles drop column if exists usual_wake, drop column if exists usual_sleep;

-- =============================================================================
-- 1. Usual awake hours (the load check's starting point; each day can differ)
-- =============================================================================
alter table public.profiles
  add column if not exists usual_wake  time not null default '07:00',
  add column if not exists usual_sleep time not null default '22:00';
alter table public.profiles drop constraint if exists profiles_awake_order;
alter table public.profiles add constraint profiles_awake_order check (usual_sleep > usual_wake);

-- =============================================================================
-- 2. Events: fixed in time (appointments and the like)
-- =============================================================================
create table if not exists public.events (
  id          uuid primary key default gen_random_uuid(),
  user_id     uuid not null default auth.uid() references auth.users (id) on delete cascade,
  title       text not null check (char_length(btrim(title)) between 1 and 120),
  category_id uuid not null,
  day         date not null,
  starts      time not null,
  ends        time not null,
  deleted_at  timestamptz,          -- deleting only hides, so it can be undone
  created_at  timestamptz not null default now(),
  check (ends > starts),
  -- An event can only be filed under one of its owner's own categories.
  foreign key (category_id, user_id) references public.categories (id, user_id) on delete cascade
);
create index if not exists events_user_day on public.events (user_id, day) where deleted_at is null;

alter table public.events enable row level security;
alter table public.events force row level security;
revoke all on public.events from anon, authenticated;

drop policy if exists "events: read own"   on public.events;
drop policy if exists "events: insert own" on public.events;
drop policy if exists "events: update own" on public.events;
create policy "events: read own" on public.events
  for select to authenticated using ((select auth.uid()) = user_id);
create policy "events: insert own" on public.events
  for insert to authenticated with check ((select auth.uid()) = user_id);
create policy "events: update own" on public.events
  for update to authenticated
  using ((select auth.uid()) = user_id)
  with check ((select auth.uid()) = user_id);

-- No delete: deleting = setting deleted_at, so it can be undone.
grant select on public.events to authenticated;
grant insert (title, category_id, day, starts, ends) on public.events to authenticated;
grant update (title, category_id, day, starts, ends, deleted_at) on public.events to authenticated;
grant select, insert, update, delete on public.events to service_role;

-- =============================================================================
-- 3. Day plans: that day's awake hours (when changed) and "day confirmed"
-- =============================================================================
create table if not exists public.day_plans (
  user_id      uuid not null default auth.uid() references auth.users (id) on delete cascade,
  day          date not null,
  wake         time,
  sleep        time,
  confirmed_at timestamptz,
  primary key (user_id, day),
  check ((wake is null) = (sleep is null)),
  check (sleep is null or sleep > wake)
);

alter table public.day_plans enable row level security;
alter table public.day_plans force row level security;
revoke all on public.day_plans from anon, authenticated;

drop policy if exists "day_plans: read own"   on public.day_plans;
drop policy if exists "day_plans: insert own" on public.day_plans;
drop policy if exists "day_plans: update own" on public.day_plans;
create policy "day_plans: read own" on public.day_plans
  for select to authenticated using ((select auth.uid()) = user_id);
create policy "day_plans: insert own" on public.day_plans
  for insert to authenticated with check ((select auth.uid()) = user_id);
create policy "day_plans: update own" on public.day_plans
  for update to authenticated
  using ((select auth.uid()) = user_id)
  with check ((select auth.uid()) = user_id);

grant select on public.day_plans to authenticated;
grant insert (day, wake, sleep, confirmed_at) on public.day_plans to authenticated;
grant update (wake, sleep, confirmed_at) on public.day_plans to authenticated;
grant select, insert, update, delete on public.day_plans to service_role;

-- =============================================================================
-- 4. Little frog: crown a task as its day's little frog (takes the crown off
--    any other little frog that day; a task can't be frog and little frog).
-- =============================================================================
create or replace function public.crown_little_frog(p_task uuid)
returns void
language plpgsql
security invoker
set search_path = ''
as $$
declare
  v_day date;
begin
  select planned_for into v_day from public.tasks
   where id = p_task and deleted_at is null;
  if v_day is null then raise exception 'task is not on a day'; end if;

  update public.tasks set is_little_frog = false
   where user_id = (select auth.uid()) and planned_for = v_day and is_little_frog and id <> p_task;
  update public.tasks set is_little_frog = true, is_frog = false
   where id = p_task;
end;
$$;
revoke execute on function public.crown_little_frog(uuid) from public, anon;
grant execute on function public.crown_little_frog(uuid) to authenticated;
