-- 0029_pin.sql  ·  Around the Sun  ·  Batch L-3 (Dave, 7 Dec 2026)
-- Log in with a 4-digit PIN; 3 wrong tries lock it until you log in with an emailed link.
-- 1. pin_locks: how many PIN tries each email has had since its last good login. Stored by a
--    fingerprint of the email (sha256), never the email itself. Nobody can read or change it
--    directly (row-level security on, no policies, no grants); only the functions below.
-- 2. pin_try(email): counts one try BEFORE the PIN is checked (so many tries at once can't
--    slip past the limit) and says how many are left; -1 = locked. Callable before login.
--    pin_locked(email): is it locked? Callable before login.
--    pin_clear(): after any good login, clears the logged-in person's OWN count. Login only.
--    (Someone who knows your email can lock your PIN; then you log in with a link.)
-- 3. profiles.pin_set_at: when you last set your PIN (shown in Settings).
-- 4. Database version 29, and 29 on the update list.
-- Only adds things. Safe to run more than once.
--
-- TO UNDO:
--   drop function if exists public.pin_try(text), public.pin_locked(text), public.pin_clear();
--   drop table if exists public.pin_locks;
--   alter table public.profiles drop column if exists pin_set_at;
--   then re-run the "database version" part of 0028_l2.sql, and:
--   delete from public.db_updates where n = 29;

-- =============================================================================
-- 1. The PIN try count
-- =============================================================================
create table if not exists public.pin_locks (
  email_hash text primary key check (email_hash ~ '^[0-9a-f]{64}$'),
  tries smallint not null default 0,
  updated_at timestamptz not null default now()
);
alter table public.pin_locks enable row level security;
revoke all on public.pin_locks from public, anon, authenticated;
grant select, insert, update, delete on public.pin_locks to service_role;

-- =============================================================================
-- 2. The three functions
-- =============================================================================
create or replace function public.pin_try(p_email text)
returns integer
language plpgsql
volatile
security definer
set search_path = ''
as $$
declare
  n integer;
begin
  if p_email is null or length(p_email) > 320 then
    return -1;
  end if;
  insert into public.pin_locks as l (email_hash, tries, updated_at)
  values (encode(sha256(convert_to(lower(trim(p_email)), 'UTF8')), 'hex'), 1, now())
  on conflict (email_hash) do update set tries = least(l.tries + 1, 100), updated_at = now()
  returning tries into n;
  -- 3 tries allowed: the 1st, 2nd and 3rd get 2, 1, 0 left; a 4th is refused.
  return case when n > 3 then -1 else 3 - n end;
end;
$$;

create or replace function public.pin_locked(p_email text)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select coalesce((select tries >= 3 from public.pin_locks
    where email_hash = encode(sha256(convert_to(lower(trim(coalesce(p_email, ''))), 'UTF8')), 'hex')), false);
$$;

create or replace function public.pin_clear()
returns void
language sql
volatile
security definer
set search_path = ''
as $$
  delete from public.pin_locks
  where email_hash = encode(sha256(convert_to(lower(trim(coalesce((select auth.jwt() ->> 'email'), ''))), 'UTF8')), 'hex');
$$;

-- Supabase gives new functions to everyone by default: take that away first, then grant.
revoke execute on function public.pin_try(text), public.pin_locked(text), public.pin_clear() from public, anon, authenticated;
grant execute on function public.pin_try(text), public.pin_locked(text) to anon, authenticated;
grant execute on function public.pin_clear() to authenticated;

-- =============================================================================
-- 3. When the PIN was set
-- =============================================================================
alter table public.profiles
  add column if not exists pin_set_at timestamptz;

-- =============================================================================
-- 4. Database version
-- =============================================================================
create or replace function public.app_db_version()
returns integer
language sql
immutable
security invoker
set search_path = ''
as $$
  select 29;
$$;
revoke execute on function public.app_db_version() from public, anon;
grant execute on function public.app_db_version() to authenticated, service_role;

insert into public.db_updates (n) values (29) on conflict (n) do nothing;
