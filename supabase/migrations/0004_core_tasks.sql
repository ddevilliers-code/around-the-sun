-- 0004_core_tasks.sql  ·  Around the Sun  ·  Phase 3a Capture and Today
-- Life categories, tasks, and a time zone setting. Row-level security on every
-- table: "only your own rows". Only adds new things. Safe to run more than once.
--
-- TO UNDO (removes all tasks and categories for good): run these lines:
--   drop trigger if exists on_auth_user_created_categories on auth.users;
--   drop function if exists public.handle_new_user_categories();
--   drop function if exists public.crown_frog(uuid);
--   drop table if exists public.tasks, public.categories;
--   alter table public.profiles drop column if exists time_zone;

-- =============================================================================
-- 1. Time zone, so "today" changes at midnight where the person lives
-- =============================================================================
alter table public.profiles
  add column if not exists time_zone text not null default 'Australia/Adelaide'
  check (char_length(time_zone) between 1 and 64);

-- =============================================================================
-- 2. Life categories: the 9 from the spec, made for every person
-- =============================================================================
create table if not exists public.categories (
  id         uuid primary key default gen_random_uuid(),
  user_id    uuid not null default auth.uid() references auth.users (id) on delete cascade,
  name       text not null check (char_length(name) between 1 and 40),
  position   smallint not null,
  created_at timestamptz not null default now(),
  unique (user_id, name),
  unique (id, user_id)            -- lets tasks check "this category is MINE"
);

alter table public.categories enable row level security;
alter table public.categories force row level security;
revoke all on public.categories from anon, authenticated;

drop policy if exists "categories: read own" on public.categories;
create policy "categories: read own" on public.categories
  for select to authenticated using ((select auth.uid()) = user_id);

-- Read only for now (renaming and adding come in a later slice).
grant select on public.categories to authenticated;
grant select, insert, update, delete on public.categories to service_role;

create or replace function public.handle_new_user_categories()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  insert into public.categories (user_id, name, position)
  select new.id, c.name, c.position
  from (values ('Work', 1), ('Money', 2), ('Health', 3), ('Family', 4), ('Friends & social', 5),
               ('Home', 6), ('Admin', 7), ('Growth', 8), ('Projects', 9)) as c(name, position)
  on conflict (user_id, name) do nothing;
  return new;
end;
$$;
revoke execute on function public.handle_new_user_categories() from public, anon, authenticated;

drop trigger if exists on_auth_user_created_categories on auth.users;
create trigger on_auth_user_created_categories
  after insert on auth.users
  for each row execute function public.handle_new_user_categories();

-- Existing people get their 9 too.
insert into public.categories (user_id, name, position)
select u.id, c.name, c.position
from auth.users u
cross join (values ('Work', 1), ('Money', 2), ('Health', 3), ('Family', 4), ('Friends & social', 5),
                   ('Home', 6), ('Admin', 7), ('Growth', 8), ('Projects', 9)) as c(name, position)
on conflict (user_id, name) do nothing;

-- =============================================================================
-- 3. Tasks
-- =============================================================================
create table if not exists public.tasks (
  id               uuid primary key default gen_random_uuid(),
  user_id          uuid not null default auth.uid() references auth.users (id) on delete cascade,
  title            text not null check (char_length(btrim(title)) between 1 and 200),
  category_id      uuid,
  -- Empty rank or category = still in "To sort".
  rank             text check (rank in ('time_sensitive', 'important', 'less_important')),
  due_date         date,
  planned_for      date,                 -- the day it's on (Today, or a planned day)
  is_frog          boolean not null default false,
  is_little_frog   boolean not null default false,
  estimate_minutes integer check (estimate_minutes between 1 and 1440),   -- used from slice 3e
  quantity         integer check (quantity between 1 and 10000),           -- used from slice 3e
  goal_id          uuid,                 -- linked to goals in slice 3d
  done_at          timestamptz,
  deleted_at       timestamptz,          -- deleting only hides, so it can be undone
  created_at       timestamptz not null default now(),
  -- A task can only be filed under one of its owner's own categories.
  foreign key (category_id, user_id) references public.categories (id, user_id) on delete cascade,
  check (not (is_frog and is_little_frog)),
  check (not (is_frog or is_little_frog) or planned_for is not null)
);

-- One frog and one little frog per day, per person.
create unique index if not exists tasks_one_frog_per_day
  on public.tasks (user_id, planned_for) where is_frog and deleted_at is null;
create unique index if not exists tasks_one_little_frog_per_day
  on public.tasks (user_id, planned_for) where is_little_frog and deleted_at is null;
create index if not exists tasks_user_open on public.tasks (user_id) where deleted_at is null and done_at is null;

alter table public.tasks enable row level security;
alter table public.tasks force row level security;
revoke all on public.tasks from anon, authenticated;

drop policy if exists "tasks: read own"   on public.tasks;
drop policy if exists "tasks: insert own" on public.tasks;
drop policy if exists "tasks: update own" on public.tasks;
create policy "tasks: read own" on public.tasks
  for select to authenticated using ((select auth.uid()) = user_id);
create policy "tasks: insert own" on public.tasks
  for insert to authenticated with check ((select auth.uid()) = user_id);
create policy "tasks: update own" on public.tasks
  for update to authenticated
  using ((select auth.uid()) = user_id)
  with check ((select auth.uid()) = user_id);

-- No delete through the app: deleting = setting deleted_at, so it can be undone.
-- goal_id isn't writable until goals exist (slice 3d).
grant select on public.tasks to authenticated;
grant insert (title, category_id, rank, due_date, planned_for, estimate_minutes, quantity)
  on public.tasks to authenticated;
grant update (title, category_id, rank, due_date, planned_for, is_frog, is_little_frog,
              estimate_minutes, quantity, done_at, deleted_at)
  on public.tasks to authenticated;
grant select, insert, update, delete on public.tasks to service_role;

-- Crown a task as its day's frog, taking the crown off any other task that day.
-- Runs as the logged-in person, so row-level security still applies.
create or replace function public.crown_frog(p_task uuid)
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

  update public.tasks set is_frog = false
   where user_id = (select auth.uid()) and planned_for = v_day and is_frog and id <> p_task;
  update public.tasks set is_frog = true, is_little_frog = false
   where id = p_task;
end;
$$;
revoke execute on function public.crown_frog(uuid) from public, anon;
grant execute on function public.crown_frog(uuid) to authenticated;
