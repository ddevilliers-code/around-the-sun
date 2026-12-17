-- 0044_habit_order_skips.sql  ·  Around the Sun  ·  Batch T-1: your habits in your order, with a skip (Dave, 17 Dec 2026)
-- 1. habits.sort_order: where a habit sits in its routine (empty = at the end).
-- 2. habit_skips: a habit you skipped on a day. Not done, and not a failure. One per habit per day.
-- 3. Row rules: you see, add and remove only your own skips, and only for your own habits.
--    Nothing can be edited, only added or taken away. Deleting a habit removes its skips.
-- 4. Database version 44, and 44 on the update list.
-- Only adds things (one new column, one new table). Safe to run more than once.
--
-- TO UNDO (removes the order and the skips: needs Dave's separate OK):
--   drop table if exists public.habit_skips;
--   alter table public.habits drop column if exists sort_order;
--   then re-run the "database version" part of 0043_google_sync_start.sql, and:
--   delete from public.db_updates where n = 44;

alter table public.habits add column if not exists sort_order smallint
  check (sort_order is null or sort_order between 0 and 999);
grant insert (sort_order), update (sort_order) on public.habits to authenticated;

create table if not exists public.habit_skips (
  id         uuid primary key default gen_random_uuid(),
  user_id    uuid not null default auth.uid() references auth.users (id) on delete cascade,
  habit_id   uuid not null,
  day        date not null,
  created_at timestamptz not null default now(),
  unique (habit_id, day),
  -- A skip can only belong to one of its owner's own habits.
  foreign key (habit_id, user_id) references public.habits (id, user_id) on delete cascade
);
create index if not exists habit_skips_user_day on public.habit_skips (user_id, day);

alter table public.habit_skips enable row level security;
alter table public.habit_skips force row level security;
revoke all on public.habit_skips from anon, authenticated;

do $$
begin
  if not exists (select 1 from pg_policies where schemaname = 'public' and tablename = 'habit_skips' and policyname = 'habit_skips: read own') then
    create policy "habit_skips: read own" on public.habit_skips
      for select to authenticated using ((select auth.uid()) = user_id);
  end if;
  if not exists (select 1 from pg_policies where schemaname = 'public' and tablename = 'habit_skips' and policyname = 'habit_skips: insert own') then
    create policy "habit_skips: insert own" on public.habit_skips
      for insert to authenticated with check ((select auth.uid()) = user_id);
  end if;
  if not exists (select 1 from pg_policies where schemaname = 'public' and tablename = 'habit_skips' and policyname = 'habit_skips: delete own') then
    create policy "habit_skips: delete own" on public.habit_skips
      for delete to authenticated using ((select auth.uid()) = user_id);
  end if;
end $$;

grant select, delete on public.habit_skips to authenticated;
grant insert (habit_id, day) on public.habit_skips to authenticated;
grant select, insert, update, delete on public.habit_skips to service_role;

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
  select 44;
$$;
revoke execute on function public.app_db_version() from public, anon;
grant execute on function public.app_db_version() to authenticated, service_role;

insert into public.db_updates (n) values (44) on conflict (n) do nothing;
