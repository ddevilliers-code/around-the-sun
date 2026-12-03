-- 0023_app_ideas.sql  ·  Around the Sun  ·  Batch J-0: Voice anywhere, part 1 (Dave, 3 Dec 2026)
-- "App ideas": things you say about the app itself ("make this button bigger"), saved by
-- your own click from the Ask panel, listed in Settings, to pass on for building later.
-- The app never changes its own code. Row-level security: only your own rows.
-- Only adds things. Safe to run more than once. Nothing here talks to anything outside the app.
--
-- TO UNDO (removes all saved app ideas for good):
--   drop table if exists public.app_ideas;
--   then re-run the "database version" part of 0022_repeats_day_end.sql (puts the version back to 22).

-- =============================================================================
-- 1. App ideas
-- =============================================================================
create table if not exists public.app_ideas (
  id         uuid primary key default gen_random_uuid(),
  user_id    uuid not null default auth.uid() references auth.users (id) on delete cascade,
  text       text not null check (char_length(btrim(text)) between 1 and 500),
  screen     text not null default '' check (char_length(screen) <= 60),
  created_at timestamptz not null default now()
);

alter table public.app_ideas enable row level security;
alter table public.app_ideas force row level security;
revoke all on public.app_ideas from anon, authenticated;
drop policy if exists "app_ideas: read own"   on public.app_ideas;
drop policy if exists "app_ideas: insert own" on public.app_ideas;
drop policy if exists "app_ideas: delete own" on public.app_ideas;
create policy "app_ideas: read own" on public.app_ideas for select to authenticated using ((select auth.uid()) = user_id);
create policy "app_ideas: insert own" on public.app_ideas for insert to authenticated with check ((select auth.uid()) = user_id);
create policy "app_ideas: delete own" on public.app_ideas for delete to authenticated using ((select auth.uid()) = user_id);
grant select, delete on public.app_ideas to authenticated;
grant insert (text, screen) on public.app_ideas to authenticated;
grant select, insert, update, delete on public.app_ideas to service_role;
grant select on public.app_ideas to backup_reader;

-- =============================================================================
-- 2. The database version (see 0018): this update is number 23
-- =============================================================================
create or replace function public.app_db_version()
returns integer
language sql
immutable
security invoker
set search_path = ''
as $$
  select 23;
$$;
revoke execute on function public.app_db_version() from public, anon;
grant execute on function public.app_db_version() to authenticated, service_role;
