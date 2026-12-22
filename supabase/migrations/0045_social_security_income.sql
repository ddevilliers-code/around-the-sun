-- 0045_social_security_income.sql  ·  Around the Sun  ·  Batch U-1: Centrelink counts toward your tax (Dave, 22 Dec 2026)
-- 1. A fourth income type, 'social_security' (Centrelink): taxable income that already had a set
--    percent taken out for tax. Allowed on a transaction and on a rule.
-- 2. money_settings.social_security_withheld_pct: that percent (0 to 50, default 10).
-- 3. Database version 45, and 45 on the update list.
-- Only adds things (one new column) and widens two allowed-values checks. Safe to run more than once.
-- The app moves no money: these only change what it shows.
--
-- TO UNDO (needs Dave's separate OK):
--   update public.transactions set income_type = null where income_type = 'social_security';
--   update public.money_rules set income_type = null where income_type = 'social_security';
--   alter table public.transactions drop constraint if exists transactions_income_type_check;
--   alter table public.transactions add constraint transactions_income_type_check check (income_type in ('employee', 'sole_trader', 'other'));
--   alter table public.money_rules drop constraint if exists money_rules_income_type_check;
--   alter table public.money_rules add constraint money_rules_income_type_check check (income_type in ('employee', 'sole_trader', 'other'));
--   alter table public.money_settings drop column if exists social_security_withheld_pct;
--   then re-run the "database version" part of 0044_habit_order_skips.sql, and:
--   delete from public.db_updates where n = 45;

alter table public.transactions drop constraint if exists transactions_income_type_check;
alter table public.transactions add constraint transactions_income_type_check
  check (income_type in ('employee', 'sole_trader', 'other', 'social_security'));
alter table public.money_rules drop constraint if exists money_rules_income_type_check;
alter table public.money_rules add constraint money_rules_income_type_check
  check (income_type in ('employee', 'sole_trader', 'other', 'social_security'));

alter table public.money_settings
  add column if not exists social_security_withheld_pct smallint not null default 10
    check (social_security_withheld_pct between 0 and 50);

create or replace function public.app_db_version()
returns integer
language sql
immutable
security invoker
set search_path = ''
as $$
  select 45;
$$;
revoke execute on function public.app_db_version() from public, anon;
grant execute on function public.app_db_version() to authenticated, service_role;

insert into public.db_updates (n) values (45) on conflict (n) do nothing;
