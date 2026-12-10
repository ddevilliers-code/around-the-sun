-- 0034_money_pockets.sql  ·  Around the Sun  ·  Batch D-4: main accounts with currency pockets (Dave, 10 Dec 2026)
-- Wise and Revolut are one card each with money in several currencies. The AUD account is the
-- main account; every other currency is a "pocket" inside it (Dave: 8 Australian main accounts,
-- the other currencies nested under their card).
-- 1. A money account may belong to a main account of the same person (parent_id). Deleting a main
--    account never deletes its pockets: they become main accounts again.
-- 2. Database version 34, and 34 on the update list.
-- Only adds things. Safe to run more than once.
--
-- TO UNDO (forgets which pockets belong where: needs Dave's separate OK):
--   alter table public.money_accounts drop column if exists parent_id;
--   then re-run the "database version" part of the update before this one, and:
--   delete from public.db_updates where n = 34;

alter table public.money_accounts
  add column if not exists parent_id uuid;

do $$
begin
  if not exists (select 1 from pg_constraint where conname = 'money_accounts_parent_fkey') then
    alter table public.money_accounts add constraint money_accounts_parent_fkey
      foreign key (parent_id, user_id) references public.money_accounts (id, user_id) on delete set null (parent_id);
  end if;
  if not exists (select 1 from pg_constraint where conname = 'money_accounts_parent_not_self') then
    alter table public.money_accounts add constraint money_accounts_parent_not_self check (parent_id is null or parent_id <> id);
  end if;
end $$;
create index if not exists money_accounts_parent on public.money_accounts (parent_id) where parent_id is not null;

create or replace function public.app_db_version()
returns integer
language sql
immutable
security invoker
set search_path = ''
as $$
  select 34;
$$;
revoke execute on function public.app_db_version() from public, anon;
grant execute on function public.app_db_version() to authenticated, service_role;

insert into public.db_updates (n) values (34) on conflict (n) do nothing;
