-- 0010_ai_boost.sql  ·  Around the Sun  ·  Phase 4 AI: "+US$1 this month"
-- Each row adds US$1 to the person's AI cap for ONE month only. Add-only: a boost
-- can't be edited or removed (so the record of extra spending is permanent).
-- At most 20 boosts a month, as a sanity limit. Anthropic's console limit is
-- still the absolute ceiling. Safe to run more than once.
--
-- TO UNDO: drop table if exists public.ai_cap_boosts;

create table if not exists public.ai_cap_boosts (
  id         uuid primary key default gen_random_uuid(),
  user_id    uuid not null default auth.uid() references auth.users (id) on delete cascade,
  -- The month it applies to: always the first day of the current month (UTC), set by the database.
  month      date not null default (date_trunc('month', now() at time zone 'utc'))::date,
  amount_usd numeric(6, 2) not null default 1 check (amount_usd = 1),
  created_at timestamptz not null default now()
);
create index if not exists ai_cap_boosts_user_month on public.ai_cap_boosts (user_id, month);

alter table public.ai_cap_boosts enable row level security;
alter table public.ai_cap_boosts force row level security;
revoke all on public.ai_cap_boosts from anon, authenticated;

-- Counts this month's boosts for the policy below without tripping row-level security.
create or replace function public.ai_boosts_this_month()
returns integer
language sql
stable
security definer
set search_path = ''
as $$
  select count(*)::integer from public.ai_cap_boosts
   where user_id = (select auth.uid())
     and month = (date_trunc('month', now() at time zone 'utc'))::date;
$$;
revoke execute on function public.ai_boosts_this_month() from public, anon;
grant execute on function public.ai_boosts_this_month() to authenticated;

drop policy if exists "ai_cap_boosts: read own"   on public.ai_cap_boosts;
drop policy if exists "ai_cap_boosts: insert own" on public.ai_cap_boosts;
create policy "ai_cap_boosts: read own" on public.ai_cap_boosts
  for select to authenticated using ((select auth.uid()) = user_id);
-- Only for yourself, only for the current month, at most 20 a month.
create policy "ai_cap_boosts: insert own" on public.ai_cap_boosts
  for insert to authenticated
  with check (
    (select auth.uid()) = user_id
    and month = (date_trunc('month', now() at time zone 'utc'))::date
    and public.ai_boosts_this_month() < 20
  );

-- Add-only: read and add, never edit or delete. The month and amount are fixed by
-- the checks above (current month, US$1), whatever the request says.
grant select, insert on public.ai_cap_boosts to authenticated;
grant select, insert, delete on public.ai_cap_boosts to service_role;

-- Adds one US$1 boost for the current month (runs as the logged-in person, so
-- every check above still applies). Returns this month's boost count.
create or replace function public.add_ai_boost()
returns integer
language plpgsql
security invoker
set search_path = ''
as $$
begin
  insert into public.ai_cap_boosts default values;
  return public.ai_boosts_this_month();
end;
$$;
revoke execute on function public.add_ai_boost() from public, anon;
grant execute on function public.add_ai_boost() to authenticated;
-- Note: the TO UNDO line above should also run: drop function if exists public.add_ai_boost(), public.ai_boosts_this_month();
