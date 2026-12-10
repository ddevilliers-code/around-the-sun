-- 0032_account_nicknames.sql  ·  Around the Sun  ·  Batch D-2: nicknames on money accounts (Dave, 10 Dec 2026)
-- 1. Each money account gets an optional nickname (e.g. "Tax Withholding"). The app shows the
--    nickname where set, with the real account name (e.g. "Westpac Life") small underneath.
-- 2. Database version 32, and 32 on the update list.
-- Only adds things. Safe to run more than once.
--
-- TO UNDO (removes the nicknames: needs Dave's separate OK):
--   alter table public.money_accounts drop column if exists nickname;
--   then re-run the "database version" part of 0031_money.sql, and:
--   delete from public.db_updates where n = 32;

alter table public.money_accounts
  add column if not exists nickname text not null default '' check (char_length(nickname) <= 40);

create or replace function public.app_db_version()
returns integer
language sql
immutable
security invoker
set search_path = ''
as $$
  select 32;
$$;
revoke execute on function public.app_db_version() from public, anon;
grant execute on function public.app_db_version() to authenticated, service_role;

insert into public.db_updates (n) values (32) on conflict (n) do nothing;
