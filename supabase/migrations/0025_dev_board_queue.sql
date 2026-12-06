-- 0025_dev_board_queue.sql  ·  Around the Sun  ·  Batch K-1: start work from the Dev board (Dave, 6 Dec 2026)
-- 1. A new status, "queued" (Queued for Claude): the Build button on a card, or on a ticked
--    group of cards, asks Claude to plan them. It's a request only: plans and "ship it" are
--    still approved only by Dave in the Claude app chat.
-- 2. "batch": cards ticked and queued together share a batch name (up to 60 characters),
--    so Claude plans and ships them as one release. Own cards only (row-level security as before).
-- Only adds things. Safe to run more than once. Nothing here talks to anything outside the app.
--
-- TO UNDO (keeps every card; queued cards go back to New):
--   update public.app_ideas set status = 'new' where status = 'queued';
--   alter table public.app_ideas drop column if exists batch;
--   alter table public.app_ideas drop constraint if exists app_ideas_status_check;
--   alter table public.app_ideas add constraint app_ideas_status_check
--     check (status in ('new', 'planned', 'building', 'testing', 'live', 'filed', 'parked'));
--   then re-run the "database version" part of 0024_dev_board.sql (puts the version back to 24).

-- =============================================================================
-- 1. "Queued for Claude"
-- =============================================================================
alter table public.app_ideas drop constraint if exists app_ideas_status_check;
alter table public.app_ideas add constraint app_ideas_status_check
  check (status in ('new', 'queued', 'planned', 'building', 'testing', 'live', 'filed', 'parked'));

-- =============================================================================
-- 2. Batches
-- =============================================================================
alter table public.app_ideas
  add column if not exists batch text not null default ''
    check (char_length(batch) <= 60);
grant update (batch) on public.app_ideas to authenticated;

-- =============================================================================
-- 3. Database version (the app checks it is at least this)
-- =============================================================================
create or replace function public.app_db_version()
returns integer
language sql
immutable
security invoker
set search_path = ''
as $$
  select 25;
$$;
revoke execute on function public.app_db_version() from public, anon;
grant execute on function public.app_db_version() to authenticated, service_role;
