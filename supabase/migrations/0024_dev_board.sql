-- 0024_dev_board.sql  ·  Around the Sun  ·  Batch K-0: the Dev tab (Dave, 4 Dec 2026)
-- 1. App ideas become the Dev board: each one is now a request ("add later" or "build this")
--    with a status, Claude's short report and a link to its private test version.
--    Row-level security stays "own rows". Changing a card's status never approves anything:
--    approvals only come from Dave in the Claude app chat.
-- 2. "developers": who sees the Dev tab. You can read your own entry, and NOTHING in the app
--    can add, change or remove one (no grants): it's set by hand in Supabase's SQL editor.
--    (Not a column on profiles: profiles can be updated from the app, so a flag there could
--    be switched on by anyone for themselves.)
-- Only adds things. Safe to run more than once. Nothing here talks to anything outside the app.
--
-- TO UNDO (keeps your app ideas; removes the board's extra columns and the developer list):
--   drop table if exists public.developers;
--   alter table public.app_ideas drop column if exists kind, drop column if exists status,
--     drop column if exists report, drop column if exists test_url, drop column if exists updated_at;
--   drop policy if exists "app_ideas: update own" on public.app_ideas;
--   delete from public.app_ideas where char_length(btrim(text)) > 500;  -- only if any are longer
--   alter table public.app_ideas drop constraint if exists app_ideas_text_check;
--   alter table public.app_ideas add constraint app_ideas_text_check check (char_length(btrim(text)) between 1 and 500);
--   then re-run the "database version" part of 0023_app_ideas.sql (puts the version back to 23).

-- =============================================================================
-- 1. The Dev board (on app_ideas)
-- =============================================================================
alter table public.app_ideas
  add column if not exists kind text not null default 'later'
    check (kind in ('later', 'build')),
  add column if not exists status text not null default 'new'
    check (status in ('new', 'planned', 'building', 'testing', 'live', 'filed', 'parked')),
  add column if not exists report text not null default ''
    check (char_length(report) <= 4000),
  add column if not exists test_url text not null default ''
    check (test_url = '' or test_url ~ '^https://[a-z0-9-]+\.vercel\.app(/[^[:space:]]*)?$'),
  add column if not exists updated_at timestamptz not null default now();

-- Requests can be longer than an idea from Ask (up to 2,000 characters).
alter table public.app_ideas drop constraint if exists app_ideas_text_check;
alter table public.app_ideas add constraint app_ideas_text_check check (char_length(btrim(text)) between 1 and 2000);

drop policy if exists "app_ideas: update own" on public.app_ideas;
create policy "app_ideas: update own" on public.app_ideas for update to authenticated
  using ((select auth.uid()) = user_id) with check ((select auth.uid()) = user_id);
grant insert (kind) on public.app_ideas to authenticated;
grant update (text, kind, status, report, test_url, updated_at) on public.app_ideas to authenticated;

-- =============================================================================
-- 2. Who sees the Dev tab
-- =============================================================================
create table if not exists public.developers (
  user_id  uuid primary key references auth.users (id) on delete cascade,
  added_at timestamptz not null default now()
);
alter table public.developers enable row level security;
alter table public.developers force row level security;
revoke all on public.developers from anon, authenticated;
drop policy if exists "developers: read own" on public.developers;
create policy "developers: read own" on public.developers for select to authenticated
  using ((select auth.uid()) = user_id);
grant select on public.developers to authenticated;
grant select, insert, update, delete on public.developers to service_role;

-- =============================================================================
-- 3. The database version (see 0018): this update is number 24
-- =============================================================================
create or replace function public.app_db_version()
returns integer
language sql
immutable
security invoker
set search_path = ''
as $$
  select 24;
$$;
revoke execute on function public.app_db_version() from public, anon;
grant execute on function public.app_db_version() to authenticated, service_role;
