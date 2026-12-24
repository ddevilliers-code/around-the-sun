-- 0047_sub_categories.sql  ·  Around the Sun  ·  Batch X-2: Money's plan page (Dave, 23 Dec 2026)
-- 1. money_categories: a category that sits under another one ("AI tools" under "Subscriptions").
--    One level deep. A name is yours once, whatever its capitals.
--    Transactions, budget lines and rules keep the category they have: nothing is rewritten.
-- 2. Row rules: you see and change only your own rows.
-- 3. Database version 47, and 47 on the update list.
-- Only adds things (one new table and its small check). Safe to run more than once.
-- The app moves no money: this only changes how categories are grouped on screen.
--
-- TO UNDO (removes the grouping, not one transaction: needs Dave's separate OK):
--   drop table if exists public.money_categories;
--   drop function if exists public.money_categories_one_level();
--   then re-run the "database version" part of 0046_cash_and_one_off_costs.sql, and:
--   delete from public.db_updates where n = 47;

create table if not exists public.money_categories (
  id         uuid primary key default gen_random_uuid(),
  user_id    uuid not null default auth.uid() references auth.users (id) on delete cascade,
  -- The category's name as it is written on transactions ("Split" is the app's own word for a divided payment).
  name       text not null check (char_length(name) between 1 and 40 and name = btrim(name) and lower(name) <> 'split'),
  parent_id  uuid,
  created_at timestamptz not null default now(),
  unique (id, user_id),
  check (parent_id is null or parent_id <> id),
  -- A category can only sit under one of its owner's own. Removing the one above leaves it standing by itself.
  foreign key (parent_id, user_id) references public.money_categories (id, user_id) on delete set null (parent_id)
);
create unique index if not exists money_categories_name on public.money_categories (user_id, lower(name));
create index if not exists money_categories_parent on public.money_categories (parent_id) where parent_id is not null;

-- One level deep: a sub-category has none of its own, and a category that has some sits under nothing.
create or replace function public.money_categories_one_level()
returns trigger
language plpgsql
security invoker
set search_path = ''
as $$
begin
  if new.parent_id is not null then
    if exists (select 1 from public.money_categories p where p.id = new.parent_id and p.parent_id is not null) then
      raise exception 'a sub-category cannot have sub-categories of its own';
    end if;
    if exists (select 1 from public.money_categories c where c.parent_id = new.id) then
      raise exception 'a category with sub-categories cannot sit under another one';
    end if;
  end if;
  return new;
end;
$$;

do $$
begin
  if not exists (select 1 from pg_trigger where tgname = 'money_categories_one_level' and tgrelid = 'public.money_categories'::regclass) then
    create trigger money_categories_one_level
      before insert or update of parent_id on public.money_categories
      for each row execute function public.money_categories_one_level();
  end if;
end $$;

alter table public.money_categories enable row level security;
alter table public.money_categories force row level security;
revoke all on public.money_categories from anon, authenticated;

do $$
begin
  if not exists (select 1 from pg_policies where schemaname = 'public' and tablename = 'money_categories' and policyname = 'money_categories: own rows') then
    create policy "money_categories: own rows" on public.money_categories
      for all to authenticated using ((select auth.uid()) = user_id) with check ((select auth.uid()) = user_id);
  end if;
end $$;

grant select, delete on public.money_categories to authenticated;
grant insert (name, parent_id), update (name, parent_id) on public.money_categories to authenticated;
grant select, insert, update, delete on public.money_categories to service_role;

create or replace function public.app_db_version()
returns integer
language sql
immutable
security invoker
set search_path = ''
as $$
  select 47;
$$;
revoke execute on function public.app_db_version() from public, anon;
grant execute on function public.app_db_version() to authenticated, service_role;

insert into public.db_updates (n) values (47) on conflict (n) do nothing;
