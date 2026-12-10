-- 0036_transactions_rules.sql  ·  Around the Sun  ·  Batch N-1: transactions and rules (Dave, 10 Dec 2026)
-- 1. Each transaction remembers which rule sorted it (transactions.rule_id), so changing or
--    undoing a rule can change exactly what it sorted. Sorting by hand clears it. Deleting a rule
--    never deletes a transaction (the link is just cleared).
-- 2. A third income type, 'other' (loan repayments in, refunds, gifts): no tax set-aside.
-- 3. Database version 36, and 36 on the update list.
-- Only adds things (one nullable column) and widens one allowed-values check. Safe to run twice.
--
-- TO UNDO (needs Dave's separate OK):
--   update public.transactions set income_type = null where income_type = 'other';
--   update public.money_rules set income_type = null where income_type = 'other';
--   alter table public.transactions drop constraint if exists transactions_income_type_check;
--   alter table public.transactions add constraint transactions_income_type_check check (income_type in ('employee', 'sole_trader'));
--   alter table public.money_rules drop constraint if exists money_rules_income_type_check;
--   alter table public.money_rules add constraint money_rules_income_type_check check (income_type in ('employee', 'sole_trader'));
--   alter table public.transactions drop column if exists rule_id;
--   then re-run the "database version" part of 0035_super_monthly.sql, and:
--   delete from public.db_updates where n = 36;

-- money_rules needs a (id, user_id) key so a transaction can only point at its own rule.
do $$
begin
  if not exists (select 1 from pg_constraint where conname = 'money_rules_id_user_key') then
    alter table public.money_rules add constraint money_rules_id_user_key unique (id, user_id);
  end if;
end $$;

alter table public.transactions add column if not exists rule_id uuid;

do $$
begin
  if not exists (select 1 from pg_constraint where conname = 'transactions_rule_fkey') then
    alter table public.transactions
      add constraint transactions_rule_fkey foreign key (rule_id, user_id)
      references public.money_rules (id, user_id) on delete set null (rule_id);
  end if;
end $$;

create index if not exists transactions_by_rule on public.transactions (rule_id) where rule_id is not null;

alter table public.transactions drop constraint if exists transactions_income_type_check;
alter table public.transactions add constraint transactions_income_type_check
  check (income_type in ('employee', 'sole_trader', 'other'));
alter table public.money_rules drop constraint if exists money_rules_income_type_check;
alter table public.money_rules add constraint money_rules_income_type_check
  check (income_type in ('employee', 'sole_trader', 'other'));

create or replace function public.app_db_version()
returns integer
language sql
immutable
security invoker
set search_path = ''
as $$
  select 36;
$$;
revoke execute on function public.app_db_version() from public, anon;
grant execute on function public.app_db_version() to authenticated, service_role;

insert into public.db_updates (n) values (36) on conflict (n) do nothing;
