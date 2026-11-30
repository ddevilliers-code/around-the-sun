-- 0016_work_blocks.sql  ·  Around the Sun  ·  Batch C part 1: work blocks and the shift roster
-- (Dave, 30 Nov 2026; SPEC v0.8). Row-level security on every new table: "only your own rows".
-- Only adds things. Safe to run more than once. Nothing here talks to anything outside the app.
--
-- TO UNDO (removes all work blocks and repeat rules for good; tasks are kept):
--   drop function if exists public.tick_work_block(uuid);
--   alter table public.tasks drop column if exists block_id;
--   drop table if exists public.work_blocks, public.work_series;

-- =============================================================================
-- 1. Repeat rules (a rostered shift that repeats)
-- =============================================================================
create table if not exists public.work_series (
  id          uuid primary key default gen_random_uuid(),
  user_id     uuid not null default auth.uid() references auth.users (id) on delete cascade,
  kind        text not null check (kind in ('shift', 'own', 'hybrid')),
  title       text not null check (char_length(btrim(title)) between 1 and 60),
  category_id uuid not null,
  starts      time,
  ends        time,
  minutes     smallint check (minutes between 5 and 1440),
  every       text not null check (every in ('weekly', 'fortnightly', 'monthly')),
  weekdays    smallint[]
    check (weekdays is null or (cardinality(weekdays) between 1 and 7 and weekdays <@ array[1,2,3,4,5,6,7]::smallint[])),
  start_day   date not null,
  until       date,
  created_at  timestamptz not null default now(),
  unique (id, user_id),
  -- Set times OR just a length, never both or neither.
  check ((starts is not null and ends is not null and minutes is null and ends > starts)
      or (starts is null and ends is null and minutes is not null)),
  check (every = 'monthly' or weekdays is not null),
  check (until is null or until >= start_day),
  foreign key (category_id, user_id) references public.categories (id, user_id) on delete cascade
);

alter table public.work_series enable row level security;
alter table public.work_series force row level security;
revoke all on public.work_series from anon, authenticated;

drop policy if exists "work_series: read own"   on public.work_series;
drop policy if exists "work_series: insert own" on public.work_series;
drop policy if exists "work_series: update own" on public.work_series;
create policy "work_series: read own" on public.work_series
  for select to authenticated using ((select auth.uid()) = user_id);
create policy "work_series: insert own" on public.work_series
  for insert to authenticated with check ((select auth.uid()) = user_id);
create policy "work_series: update own" on public.work_series
  for update to authenticated
  using ((select auth.uid()) = user_id)
  with check ((select auth.uid()) = user_id);

grant select on public.work_series to authenticated;
grant insert (kind, title, category_id, starts, ends, minutes, every, weekdays, start_day, until)
  on public.work_series to authenticated;
grant update (until) on public.work_series to authenticated;
grant select, insert, update, delete on public.work_series to service_role;

-- =============================================================================
-- 2. Work blocks (one per day)
-- =============================================================================
create table if not exists public.work_blocks (
  id          uuid primary key default gen_random_uuid(),
  user_id     uuid not null default auth.uid() references auth.users (id) on delete cascade,
  kind        text not null check (kind in ('shift', 'own', 'hybrid')),
  title       text not null check (char_length(btrim(title)) between 1 and 60),
  category_id uuid not null,
  day         date not null,
  starts      time,
  ends        time,
  minutes     smallint check (minutes between 5 and 1440),
  series_id   uuid,
  done_at     timestamptz,
  deleted_at  timestamptz,          -- deleting only hides, so it can be undone
  created_at  timestamptz not null default now(),
  unique (id, user_id),             -- lets tasks check "this block is MINE"
  unique (series_id, day),          -- a repeat never makes the same day twice (and a deleted day stays deleted)
  check ((starts is not null and ends is not null and minutes is null and ends > starts)
      or (starts is null and ends is null and minutes is not null)),
  foreign key (category_id, user_id) references public.categories (id, user_id) on delete cascade,
  foreign key (series_id, user_id) references public.work_series (id, user_id) on delete cascade
);
create index if not exists work_blocks_user_day on public.work_blocks (user_id, day) where deleted_at is null;

alter table public.work_blocks enable row level security;
alter table public.work_blocks force row level security;
revoke all on public.work_blocks from anon, authenticated;

drop policy if exists "work_blocks: read own"   on public.work_blocks;
drop policy if exists "work_blocks: insert own" on public.work_blocks;
drop policy if exists "work_blocks: update own" on public.work_blocks;
create policy "work_blocks: read own" on public.work_blocks
  for select to authenticated using ((select auth.uid()) = user_id);
create policy "work_blocks: insert own" on public.work_blocks
  for insert to authenticated with check ((select auth.uid()) = user_id);
create policy "work_blocks: update own" on public.work_blocks
  for update to authenticated
  using ((select auth.uid()) = user_id)
  with check ((select auth.uid()) = user_id);

grant select on public.work_blocks to authenticated;
grant insert (kind, title, category_id, day, starts, ends, minutes, series_id)
  on public.work_blocks to authenticated;
grant update (kind, title, category_id, day, starts, ends, minutes, done_at, deleted_at)
  on public.work_blocks to authenticated;
grant select, insert, update, delete on public.work_blocks to service_role;

-- =============================================================================
-- 3. Tasks can be tucked into one of your own blocks
-- =============================================================================
alter table public.tasks add column if not exists block_id uuid;
alter table public.tasks drop constraint if exists tasks_block_own;
alter table public.tasks add constraint tasks_block_own
  foreign key (block_id, user_id) references public.work_blocks (id, user_id) on delete set null (block_id);
grant update (block_id) on public.tasks to authenticated;

-- =============================================================================
-- 4. Ticking a block: done, and its unticked nested tasks go back to the Dump
-- =============================================================================
create or replace function public.tick_work_block(p_block uuid)
returns void
language plpgsql
security invoker
set search_path = ''
as $$
begin
  update public.work_blocks set done_at = now()
   where id = p_block and deleted_at is null and done_at is null;
  if not found then raise exception 'block cannot be ticked'; end if;

  update public.tasks
     set planned_for = null, block_id = null, is_frog = false, is_little_frog = false
   where block_id = p_block and done_at is null and deleted_at is null;
end;
$$;
revoke execute on function public.tick_work_block(uuid) from public, anon;
grant execute on function public.tick_work_block(uuid) to authenticated;
