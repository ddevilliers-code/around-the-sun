-- 0014_categories_order.sql  ·  Around the Sun  ·  Batch A: more categories, hide/show, day order
-- (Dave, 30 Nov 2026; SPEC v0.8). Only adds things (plus renames "Growth"). Safe to run more than once.
--
-- TO UNDO (keeps everyone's tasks; the extra categories stay unless you delete them):
--   drop policy if exists "categories: update own" on public.categories;
--   revoke update (hidden) on public.categories from authenticated;
--   alter table public.categories drop column if exists hidden;
--   revoke update (day_order) on public.tasks from authenticated;
--   alter table public.tasks drop column if exists day_order;
--   (then re-run section 2 of 0004_core_tasks.sql to put the old sign-up list back)

-- =============================================================================
-- 1. Categories can be hidden (the optional extras start hidden)
-- =============================================================================
alter table public.categories
  add column if not exists hidden boolean not null default false;

-- Each person may switch "hidden" on their OWN categories, and change nothing else.
drop policy if exists "categories: update own" on public.categories;
create policy "categories: update own" on public.categories
  for update to authenticated
  using ((select auth.uid()) = user_id)
  with check ((select auth.uid()) = user_id);
grant update (hidden) on public.categories to authenticated;

-- =============================================================================
-- 2. The longer basic list (SPEC v0.8)
-- =============================================================================
-- "Growth" becomes "Growth & learning" (same category, so tasks keep it).
update public.categories c
   set name = 'Growth & learning'
 where c.name = 'Growth'
   and not exists (select 1 from public.categories x where x.user_id = c.user_id and x.name = 'Growth & learning');

drop function if exists public.starter_categories();
create function public.starter_categories()
returns table (cat_name text, cat_position smallint, cat_hidden boolean)
language sql
immutable
set search_path = ''
as $$
  select * from (values
    ('Work', 1::smallint, false), ('Money', 2::smallint, false), ('Health', 3::smallint, false),
    ('Fitness', 4::smallint, false), ('Food', 5::smallint, false), ('Self-care', 6::smallint, false),
    ('Family', 7::smallint, false), ('Partner', 8::smallint, false), ('Friends & social', 9::smallint, false),
    ('Home', 10::smallint, false), ('Errands & shopping', 11::smallint, false), ('Admin', 12::smallint, false),
    ('Growth & learning', 13::smallint, false), ('Creative', 14::smallint, false), ('Projects', 15::smallint, false),
    ('Pets', 16::smallint, true), ('Car & transport', 17::smallint, true), ('Travel', 18::smallint, true)
  ) as c(cat_name, cat_position, cat_hidden);
$$;
revoke execute on function public.starter_categories() from public, anon, authenticated;

-- New sign-ups get the full list.
create or replace function public.handle_new_user_categories()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  insert into public.categories (user_id, name, position, hidden)
  select new.id, c.cat_name, c.cat_position, c.cat_hidden from public.starter_categories() c
  on conflict (user_id, name) do nothing;
  return new;
end;
$$;
revoke execute on function public.handle_new_user_categories() from public, anon, authenticated;

-- Existing people get the new ones too (their own hidden choices are left alone).
insert into public.categories (user_id, name, position, hidden)
select u.id, c.cat_name, c.cat_position, c.cat_hidden
from auth.users u
cross join public.starter_categories() c
on conflict (user_id, name) do nothing;

-- Put the starter categories in the new order.
update public.categories cat
   set position = c.cat_position
  from public.starter_categories() c
 where cat.name = c.cat_name
   and cat.position is distinct from c.cat_position;

-- =============================================================================
-- 3. Day order: the order you drag the day's tasks into
-- =============================================================================
alter table public.tasks
  add column if not exists day_order integer check (day_order between 0 and 10000);
grant update (day_order) on public.tasks to authenticated;
