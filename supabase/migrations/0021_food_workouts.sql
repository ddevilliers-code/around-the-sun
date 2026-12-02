-- 0021_food_workouts.sql  ·  Around the Sun  ·  Batch H-0: Food and Workouts (Dave, 3 Dec 2026)
-- Meals, pantry, shopping list, recipes (with ingredients), workouts and weekly workout targets.
-- Row-level security on every new table: "only your own rows". Links between tables only
-- ever point at your OWN rows (two-column links). Only adds things. Safe to run more than once.
-- Nothing here talks to anything outside the app.
--
-- House rules enforced by the database itself:
--   * A meal is one per slot per day, scored 0-100 (50 = the line between healthy and not).
--   * A pantry item is on the shopping list at most once, and the list never holds the same
--     thing twice (until it's bought).
--   * Nutrition figures need a source and a date (CLAUDE.md §8: never invent figures).
--
-- TO UNDO (removes all food and workout data for good):
--   drop table if exists public.workouts, public.workout_targets, public.recipe_ingredients,
--     public.recipes, public.shopping_items, public.pantry_items, public.meals;
--   then re-run the "database version" part of 0020_invoicing_more.sql (puts the version back to 20).

-- =============================================================================
-- 1. Meals: breakfast, lunch, dinner; tap healthy or not, then a 0-100 slider
-- =============================================================================
create table if not exists public.meals (
  id         uuid primary key default gen_random_uuid(),
  user_id    uuid not null default auth.uid() references auth.users (id) on delete cascade,
  day        date not null,
  slot       text not null check (slot in ('breakfast', 'lunch', 'dinner')),
  score      smallint not null check (score between 0 and 100),
  note       text not null default '' check (char_length(note) <= 200),
  created_at timestamptz not null default now(),
  unique (user_id, day, slot)
);

alter table public.meals enable row level security;
alter table public.meals force row level security;
revoke all on public.meals from anon, authenticated;
drop policy if exists "meals: read own"   on public.meals;
drop policy if exists "meals: insert own" on public.meals;
drop policy if exists "meals: update own" on public.meals;
drop policy if exists "meals: delete own" on public.meals;
create policy "meals: read own" on public.meals for select to authenticated using ((select auth.uid()) = user_id);
create policy "meals: insert own" on public.meals for insert to authenticated with check ((select auth.uid()) = user_id);
create policy "meals: update own" on public.meals for update to authenticated
  using ((select auth.uid()) = user_id) with check ((select auth.uid()) = user_id);
create policy "meals: delete own" on public.meals for delete to authenticated using ((select auth.uid()) = user_id);
grant select, delete on public.meals to authenticated;
grant insert (day, slot, score, note) on public.meals to authenticated;
grant update (score, note) on public.meals to authenticated;
grant select, insert, update, delete on public.meals to service_role;

-- =============================================================================
-- 2. Pantry: plenty / low / out
-- =============================================================================
create table if not exists public.pantry_items (
  id         uuid primary key default gen_random_uuid(),
  user_id    uuid not null default auth.uid() references auth.users (id) on delete cascade,
  name       text not null check (char_length(btrim(name)) between 1 and 80),
  aisle      text not null default 'other'
             check (aisle in ('fruit_veg', 'meat_seafood', 'dairy_eggs', 'bakery', 'pantry', 'frozen', 'drinks', 'household', 'other')),
  level      text not null default 'plenty' check (level in ('plenty', 'low', 'out')),
  updated_at timestamptz not null default now(),
  unique (id, user_id)
);
create unique index if not exists pantry_items_one_name on public.pantry_items (user_id, lower(btrim(name)));

alter table public.pantry_items enable row level security;
alter table public.pantry_items force row level security;
revoke all on public.pantry_items from anon, authenticated;
drop policy if exists "pantry_items: read own"   on public.pantry_items;
drop policy if exists "pantry_items: insert own" on public.pantry_items;
drop policy if exists "pantry_items: update own" on public.pantry_items;
drop policy if exists "pantry_items: delete own" on public.pantry_items;
create policy "pantry_items: read own" on public.pantry_items for select to authenticated using ((select auth.uid()) = user_id);
create policy "pantry_items: insert own" on public.pantry_items for insert to authenticated with check ((select auth.uid()) = user_id);
create policy "pantry_items: update own" on public.pantry_items for update to authenticated
  using ((select auth.uid()) = user_id) with check ((select auth.uid()) = user_id);
create policy "pantry_items: delete own" on public.pantry_items for delete to authenticated using ((select auth.uid()) = user_id);
grant select, delete on public.pantry_items to authenticated;
grant insert (name, aisle, level) on public.pantry_items to authenticated;
grant update (name, aisle, level, updated_at) on public.pantry_items to authenticated;
grant select, insert, update, delete on public.pantry_items to service_role;

-- =============================================================================
-- 3. Shopping list (grouped by aisle on screen)
-- =============================================================================
create table if not exists public.shopping_items (
  id             uuid primary key default gen_random_uuid(),
  user_id        uuid not null default auth.uid() references auth.users (id) on delete cascade,
  name           text not null check (char_length(btrim(name)) between 1 and 80),
  amount         text not null default '' check (char_length(amount) <= 40),
  aisle          text not null default 'other'
                 check (aisle in ('fruit_veg', 'meat_seafood', 'dairy_eggs', 'bakery', 'pantry', 'frozen', 'drinks', 'household', 'other')),
  pantry_item_id uuid,
  bought_at      timestamptz,
  created_at     timestamptz not null default now(),
  -- Only one of YOUR OWN pantry items. If the pantry item is removed, the list item stays.
  foreign key (pantry_item_id, user_id) references public.pantry_items (id, user_id) on delete set null (pantry_item_id)
);
-- Never the same thing twice on the list (until it's bought).
create unique index if not exists shopping_items_one_open_name
  on public.shopping_items (user_id, lower(btrim(name))) where bought_at is null;
create unique index if not exists shopping_items_one_open_per_pantry
  on public.shopping_items (pantry_item_id) where bought_at is null and pantry_item_id is not null;

alter table public.shopping_items enable row level security;
alter table public.shopping_items force row level security;
revoke all on public.shopping_items from anon, authenticated;
drop policy if exists "shopping_items: read own"   on public.shopping_items;
drop policy if exists "shopping_items: insert own" on public.shopping_items;
drop policy if exists "shopping_items: update own" on public.shopping_items;
drop policy if exists "shopping_items: delete own" on public.shopping_items;
create policy "shopping_items: read own" on public.shopping_items for select to authenticated using ((select auth.uid()) = user_id);
create policy "shopping_items: insert own" on public.shopping_items for insert to authenticated with check ((select auth.uid()) = user_id);
create policy "shopping_items: update own" on public.shopping_items for update to authenticated
  using ((select auth.uid()) = user_id) with check ((select auth.uid()) = user_id);
create policy "shopping_items: delete own" on public.shopping_items for delete to authenticated using ((select auth.uid()) = user_id);
grant select, delete on public.shopping_items to authenticated;
grant insert (name, amount, aisle, pantry_item_id) on public.shopping_items to authenticated;
grant update (name, amount, aisle, bought_at) on public.shopping_items to authenticated;
grant select, insert, update, delete on public.shopping_items to service_role;

-- =============================================================================
-- 4. Recipes and their ingredients
-- =============================================================================
create table if not exists public.recipes (
  id                 uuid primary key default gen_random_uuid(),
  user_id            uuid not null default auth.uid() references auth.users (id) on delete cascade,
  title              text not null check (char_length(btrim(title)) between 1 and 120),
  serves             smallint check (serves between 1 and 50),
  minutes            smallint check (minutes between 1 and 1440),
  steps              text not null default '' check (char_length(steps) <= 6000),
  tags               text[] not null default '{}' check (cardinality(tags) <= 10),
  source             text not null default '' check (char_length(source) <= 300),
  -- Nutrition (optional, for reference only). Never without a source and date.
  serving_g          smallint check (serving_g between 1 and 5000),
  kcal               smallint check (kcal between 0 and 5000),
  protein_g          numeric(5, 1) check (protein_g between 0 and 1000),
  carbs_g            numeric(5, 1) check (carbs_g between 0 and 1000),
  fat_g              numeric(5, 1) check (fat_g between 0 and 1000),
  nutrition_source   text check (char_length(nutrition_source) <= 300),
  nutrition_date     date,
  nutrition_estimate boolean not null default false,
  created_at         timestamptz not null default now(),
  updated_at         timestamptz not null default now(),
  unique (id, user_id),
  check (
    (serving_g is null and kcal is null and protein_g is null and carbs_g is null and fat_g is null)
    or (char_length(btrim(coalesce(nutrition_source, ''))) > 0 and nutrition_date is not null)
  )
);

alter table public.recipes enable row level security;
alter table public.recipes force row level security;
revoke all on public.recipes from anon, authenticated;
drop policy if exists "recipes: read own"   on public.recipes;
drop policy if exists "recipes: insert own" on public.recipes;
drop policy if exists "recipes: update own" on public.recipes;
drop policy if exists "recipes: delete own" on public.recipes;
create policy "recipes: read own" on public.recipes for select to authenticated using ((select auth.uid()) = user_id);
create policy "recipes: insert own" on public.recipes for insert to authenticated with check ((select auth.uid()) = user_id);
create policy "recipes: update own" on public.recipes for update to authenticated
  using ((select auth.uid()) = user_id) with check ((select auth.uid()) = user_id);
create policy "recipes: delete own" on public.recipes for delete to authenticated using ((select auth.uid()) = user_id);
grant select, delete on public.recipes to authenticated;
grant insert (title, serves, minutes, steps, tags, source, serving_g, kcal, protein_g, carbs_g, fat_g, nutrition_source, nutrition_date, nutrition_estimate)
  on public.recipes to authenticated;
grant update (title, serves, minutes, steps, tags, source, serving_g, kcal, protein_g, carbs_g, fat_g, nutrition_source, nutrition_date, nutrition_estimate, updated_at)
  on public.recipes to authenticated;
grant select, insert, update, delete on public.recipes to service_role;

create table if not exists public.recipe_ingredients (
  id         uuid primary key default gen_random_uuid(),
  user_id    uuid not null default auth.uid() references auth.users (id) on delete cascade,
  recipe_id  uuid not null,
  position   smallint not null default 0,
  name       text not null check (char_length(btrim(name)) between 1 and 80),
  amount     text not null default '' check (char_length(amount) <= 40),
  aisle      text not null default 'other'
             check (aisle in ('fruit_veg', 'meat_seafood', 'dairy_eggs', 'bakery', 'pantry', 'frozen', 'drinks', 'household', 'other')),
  foreign key (recipe_id, user_id) references public.recipes (id, user_id) on delete cascade
);
create index if not exists recipe_ingredients_recipe on public.recipe_ingredients (recipe_id, position);

alter table public.recipe_ingredients enable row level security;
alter table public.recipe_ingredients force row level security;
revoke all on public.recipe_ingredients from anon, authenticated;
drop policy if exists "recipe_ingredients: read own"   on public.recipe_ingredients;
drop policy if exists "recipe_ingredients: insert own" on public.recipe_ingredients;
drop policy if exists "recipe_ingredients: update own" on public.recipe_ingredients;
drop policy if exists "recipe_ingredients: delete own" on public.recipe_ingredients;
create policy "recipe_ingredients: read own" on public.recipe_ingredients for select to authenticated using ((select auth.uid()) = user_id);
create policy "recipe_ingredients: insert own" on public.recipe_ingredients for insert to authenticated with check ((select auth.uid()) = user_id);
create policy "recipe_ingredients: update own" on public.recipe_ingredients for update to authenticated
  using ((select auth.uid()) = user_id) with check ((select auth.uid()) = user_id);
create policy "recipe_ingredients: delete own" on public.recipe_ingredients for delete to authenticated using ((select auth.uid()) = user_id);
grant select, delete on public.recipe_ingredients to authenticated;
grant insert (recipe_id, position, name, amount, aisle) on public.recipe_ingredients to authenticated;
grant update (position, name, amount, aisle) on public.recipe_ingredients to authenticated;
grant select, insert, update, delete on public.recipe_ingredients to service_role;

-- =============================================================================
-- 5. Workouts: weekly targets per type (each can tick one of your habits), and the log
-- =============================================================================
create table if not exists public.workout_targets (
  user_id  uuid not null default auth.uid() references auth.users (id) on delete cascade,
  type     text not null check (type in ('strength', 'cardio', 'mobility', 'sport', 'other')),
  per_week smallint not null check (per_week between 1 and 14),
  habit_id uuid,
  primary key (user_id, type),
  -- Only one of YOUR OWN habits. If the habit is deleted, the target stays (unlinked).
  foreign key (habit_id, user_id) references public.habits (id, user_id) on delete set null (habit_id)
);

alter table public.workout_targets enable row level security;
alter table public.workout_targets force row level security;
revoke all on public.workout_targets from anon, authenticated;
drop policy if exists "workout_targets: read own"   on public.workout_targets;
drop policy if exists "workout_targets: insert own" on public.workout_targets;
drop policy if exists "workout_targets: update own" on public.workout_targets;
drop policy if exists "workout_targets: delete own" on public.workout_targets;
create policy "workout_targets: read own" on public.workout_targets for select to authenticated using ((select auth.uid()) = user_id);
create policy "workout_targets: insert own" on public.workout_targets for insert to authenticated with check ((select auth.uid()) = user_id);
create policy "workout_targets: update own" on public.workout_targets for update to authenticated
  using ((select auth.uid()) = user_id) with check ((select auth.uid()) = user_id);
create policy "workout_targets: delete own" on public.workout_targets for delete to authenticated using ((select auth.uid()) = user_id);
grant select, delete on public.workout_targets to authenticated;
grant insert (type, per_week, habit_id) on public.workout_targets to authenticated;
grant update (per_week, habit_id) on public.workout_targets to authenticated;
grant select, insert, update, delete on public.workout_targets to service_role;

create table if not exists public.workouts (
  id         uuid primary key default gen_random_uuid(),
  user_id    uuid not null default auth.uid() references auth.users (id) on delete cascade,
  day        date not null,
  type       text not null check (type in ('strength', 'cardio', 'mobility', 'sport', 'other')),
  minutes    smallint check (minutes between 1 and 600),
  note       text not null default '' check (char_length(note) <= 300),
  created_at timestamptz not null default now()
);
create index if not exists workouts_user_day on public.workouts (user_id, day desc);

alter table public.workouts enable row level security;
alter table public.workouts force row level security;
revoke all on public.workouts from anon, authenticated;
drop policy if exists "workouts: read own"   on public.workouts;
drop policy if exists "workouts: insert own" on public.workouts;
drop policy if exists "workouts: delete own" on public.workouts;
create policy "workouts: read own" on public.workouts for select to authenticated using ((select auth.uid()) = user_id);
create policy "workouts: insert own" on public.workouts for insert to authenticated with check ((select auth.uid()) = user_id);
create policy "workouts: delete own" on public.workouts for delete to authenticated using ((select auth.uid()) = user_id);
grant select, delete on public.workouts to authenticated;
grant insert (day, type, minutes, note) on public.workouts to authenticated;
grant select, insert, update, delete on public.workouts to service_role;

-- =============================================================================
-- 6. The database version (see 0018): this update is number 21
-- =============================================================================
create or replace function public.app_db_version()
returns integer
language sql
immutable
security invoker
set search_path = ''
as $$
  select 21;
$$;
revoke execute on function public.app_db_version() from public, anon;
grant execute on function public.app_db_version() to authenticated, service_role;
