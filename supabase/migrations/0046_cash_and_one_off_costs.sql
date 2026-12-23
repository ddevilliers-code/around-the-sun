-- 0046_cash_and_one_off_costs.sql  ·  Around the Sun  ·  Batch X-1: Money dashboard and cash (Dave, 23 Dec 2026)
-- 1. A seventh account job, 'cash': money you hold in your hand, typed in by you.
-- 2. A sixth "how often" for budget lines, 'once': a one-off cost on a date. Bills keep their five.
-- 3. budget_lines.next_due: the date a quarterly, yearly or one-off cost falls due (empty = no date yet).
-- 4. Database version 46, and 46 on the update list.
-- Only adds things (one new column) and widens two allowed-values checks. Safe to run more than once.
-- The app moves no money: these only change what it records and shows.
--
-- TO UNDO (needs Dave's separate OK):
--   update public.money_accounts set job = 'other' where job = 'cash';
--   update public.budget_lines set frequency = 'yearly' where frequency = 'once';
--   alter table public.money_accounts drop constraint if exists money_accounts_job_check;
--   alter table public.money_accounts add constraint money_accounts_job_check check (job in ('business', 'bills', 'tax', 'spending', 'savings', 'other'));
--   alter table public.budget_lines drop constraint if exists budget_lines_frequency_check;
--   alter table public.budget_lines add constraint budget_lines_frequency_check check (frequency in ('weekly', 'fortnightly', 'monthly', 'quarterly', 'yearly'));
--   alter table public.budget_lines drop column if exists next_due;
--   then re-run the "database version" part of 0045_social_security_income.sql, and:
--   delete from public.db_updates where n = 46;

alter table public.money_accounts drop constraint if exists money_accounts_job_check;
alter table public.money_accounts add constraint money_accounts_job_check
  check (job in ('business', 'bills', 'tax', 'spending', 'savings', 'other', 'cash'));

alter table public.budget_lines drop constraint if exists budget_lines_frequency_check;
alter table public.budget_lines add constraint budget_lines_frequency_check
  check (frequency in ('weekly', 'fortnightly', 'monthly', 'quarterly', 'yearly', 'once'));

alter table public.budget_lines
  add column if not exists next_due date;

create or replace function public.app_db_version()
returns integer
language sql
immutable
security invoker
set search_path = ''
as $$
  select 46;
$$;
revoke execute on function public.app_db_version() from public, anon;
grant execute on function public.app_db_version() to authenticated, service_role;

insert into public.db_updates (n) values (46) on conflict (n) do nothing;
