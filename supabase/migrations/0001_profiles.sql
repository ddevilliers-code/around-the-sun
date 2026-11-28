-- 0001_profiles.sql  ·  Around the Sun  ·  Phase 1 Foundations
-- One profile row per user. Row-level security (RLS) means each person can only
-- ever see or change their own row. Safe to run more than once.

-- 1. The table -----------------------------------------------------------------
create table if not exists public.profiles (
  id           uuid primary key references auth.users (id) on delete cascade,
  display_name text check (char_length(display_name) <= 80),
  created_at   timestamptz not null default now()
);

-- 2. Turn the locks on -----------------------------------------------------------
alter table public.profiles enable row level security;
alter table public.profiles force row level security;

-- Logged-out visitors get no access at all.
revoke all on public.profiles from anon;

-- 3. The rules: "only your own row" ---------------------------------------------
drop policy if exists "profiles: read own"   on public.profiles;
drop policy if exists "profiles: insert own" on public.profiles;
drop policy if exists "profiles: update own" on public.profiles;

create policy "profiles: read own" on public.profiles
  for select to authenticated
  using ((select auth.uid()) = id);

create policy "profiles: insert own" on public.profiles
  for insert to authenticated
  with check ((select auth.uid()) = id);

create policy "profiles: update own" on public.profiles
  for update to authenticated
  using ((select auth.uid()) = id)
  with check ((select auth.uid()) = id);

-- No delete rule on purpose: nobody can delete a profile through the app.
-- (Deleting the login account removes it, via "on delete cascade" above.)

-- 4. Make a profile automatically when a login account is created ---------------
create or replace function public.handle_new_user()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  insert into public.profiles (id, display_name)
  values (new.id, new.raw_user_meta_data ->> 'display_name')
  on conflict (id) do nothing;
  return new;
end;
$$;
revoke execute on function public.handle_new_user() from public, anon, authenticated;

drop trigger if exists on_auth_user_created on auth.users;
create trigger on_auth_user_created
  after insert on auth.users
  for each row execute function public.handle_new_user();

-- 5. Safety check used by the automated tests ----------------------------------
-- Lists every table in the app's area that does NOT have RLS switched on.
-- Should always return nothing. Only the server-side test key may run it.
create or replace function public.tables_without_rls()
returns table (table_name text)
language sql
stable
security invoker
set search_path = ''
as $$
  select c.relname::text
  from pg_catalog.pg_class c
  join pg_catalog.pg_namespace n on n.oid = c.relnamespace
  where n.nspname = 'public'
    and c.relkind in ('r', 'p')
    and not c.relrowsecurity
  order by 1;
$$;
revoke execute on function public.tables_without_rls() from public, anon, authenticated;
grant execute on function public.tables_without_rls() to service_role;
