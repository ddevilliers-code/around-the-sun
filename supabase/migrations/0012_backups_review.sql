-- 0012_backups_review.sql  ·  Around the Sun  ·  Section 2 (Safety & Rhythm)
-- 1. A READ-ONLY database login for the nightly backup (it can read every table,
--    never change one). Its password is set by Dave in the SQL editor, never here.
-- 2. A backup log (what was backed up, when, whether the upload was checked).
-- 3. Nightly check-ins, the weekly review (weight, gut-feel balance per category),
--    and dismissed suggestions (so pattern spotting doesn't nag).
-- Row-level security on every new table: "only your own rows". Safe to run more than once.
--
-- AFTER RUNNING: set the backup login's password yourself (keep it secret):
--   alter role backup_reader with login password 'choose-a-long-random-password';
--
-- TO UNDO: run these lines:
--   drop table if exists public.backup_runs, public.checkins, public.weekly_reviews,
--     public.balance_ratings, public.suggestion_dismissals;
--   drop owned by backup_reader; drop role if exists backup_reader;

-- =============================================================================
-- 1. Read-only backup login
-- =============================================================================
do $$
begin
  if not exists (select 1 from pg_roles where rolname = 'backup_reader') then
    create role backup_reader nologin bypassrls;
  end if;
end
$$;
-- Reads everything (that's what a backup is), writes nothing except its own log.
grant usage on schema public to backup_reader;
grant select on all tables in schema public to backup_reader;
alter default privileges in schema public grant select on tables to backup_reader;
revoke insert, update, delete, truncate on all tables in schema public from backup_reader;

-- =============================================================================
-- 2. Backup log: one row per person per nightly run
-- =============================================================================
create table if not exists public.backup_runs (
  id             uuid primary key default gen_random_uuid(),
  user_id        uuid not null references auth.users (id) on delete cascade,
  at             timestamptz not null default now(),
  -- The database version the backup came from (the latest migration number).
  schema_version integer not null,
  object_key     text check (char_length(object_key) <= 300),
  bytes          integer check (bytes >= 0),
  rows           integer check (rows >= 0),
  -- 'ok' only when the uploaded file was read back and checked.
  outcome        text not null check (outcome in ('ok', 'skipped_paused', 'failed')),
  detail         text check (char_length(detail) <= 300)
);
create index if not exists backup_runs_user_at on public.backup_runs (user_id, at desc);

alter table public.backup_runs enable row level security;
alter table public.backup_runs force row level security;
revoke all on public.backup_runs from anon, authenticated;
drop policy if exists "backup_runs: read own" on public.backup_runs;
create policy "backup_runs: read own" on public.backup_runs
  for select to authenticated using ((select auth.uid()) = user_id);
grant select on public.backup_runs to authenticated;
-- Only the backup login writes here (it's the one exception to "reads only").
grant insert on public.backup_runs to backup_reader;
grant select, insert, delete on public.backup_runs to service_role;

-- =============================================================================
-- 3. Nightly check-in: mood, energy, sleep (one per day)
-- =============================================================================
create table if not exists public.checkins (
  user_id       uuid not null default auth.uid() references auth.users (id) on delete cascade,
  day           date not null,
  mood          smallint check (mood between 1 and 5),
  energy        smallint check (energy between 1 and 5),
  sleep_hours   numeric(3, 1) check (sleep_hours between 0 and 24),
  sleep_quality smallint check (sleep_quality between 1 and 5),
  primary key (user_id, day)
);

-- Weekly review (Sunday): weight, plus a note.
create table if not exists public.weekly_reviews (
  user_id    uuid not null default auth.uid() references auth.users (id) on delete cascade,
  week_start date not null,                -- the Monday of the week reviewed
  weight_kg  numeric(5, 1) check (weight_kg between 20 and 400),
  note       text check (char_length(note) <= 1000),
  done_at    timestamptz,
  primary key (user_id, week_start)
);

-- Gut-feel balance per life category, per week (1 = neglected … 5 = great).
create table if not exists public.balance_ratings (
  user_id     uuid not null default auth.uid() references auth.users (id) on delete cascade,
  week_start  date not null,
  category_id uuid not null,
  rating      smallint not null check (rating between 1 and 5),
  primary key (user_id, week_start, category_id),
  foreign key (category_id, user_id) references public.categories (id, user_id) on delete cascade
);

-- Suggestions the person said "no thanks" to (pattern spotting, duplicates), so they don't come back.
create table if not exists public.suggestion_dismissals (
  user_id    uuid not null default auth.uid() references auth.users (id) on delete cascade,
  kind       text not null check (kind in ('habit_pattern', 'duplicate')),
  key        text not null check (char_length(key) <= 300),
  created_at timestamptz not null default now(),
  primary key (user_id, kind, key)
);

do $$
declare t text;
begin
  foreach t in array array['checkins', 'weekly_reviews', 'balance_ratings', 'suggestion_dismissals'] loop
    execute format('alter table public.%I enable row level security', t);
    execute format('alter table public.%I force row level security', t);
    execute format('revoke all on public.%I from anon, authenticated', t);
    execute format('drop policy if exists "%s: read own" on public.%I', t, t);
    execute format('drop policy if exists "%s: insert own" on public.%I', t, t);
    execute format('drop policy if exists "%s: update own" on public.%I', t, t);
    execute format('create policy "%s: read own" on public.%I for select to authenticated using ((select auth.uid()) = user_id)', t, t);
    execute format('create policy "%s: insert own" on public.%I for insert to authenticated with check ((select auth.uid()) = user_id)', t, t);
    execute format('create policy "%s: update own" on public.%I for update to authenticated using ((select auth.uid()) = user_id) with check ((select auth.uid()) = user_id)', t, t);
    execute format('grant select, insert, update on public.%I to authenticated', t);
    execute format('grant select, insert, update, delete on public.%I to service_role', t);
  end loop;
end
$$;

-- New tables are readable by the backup login too (the default above covers future ones).
grant select on public.checkins, public.weekly_reviews, public.balance_ratings, public.suggestion_dismissals to backup_reader;
