-- 0027_big_catch_up.sql  ·  Around the Sun  ·  Batch L-1: the big catch-up (Dave, 7 Dec 2026)
-- 1. Tasks: an energy tag (low / high), "waiting on someone", Someday, "show it N days
--    early" for repeats (a repeat keeps its energy tag and heads-up when it comes back),
--    and when you last said "Keep" to "Still want this?".
-- 2. Water: glasses per day, and your own daily goal.
-- 3. Meal plan: a recipe for a day and meal.
-- 4. Invoices: part-payments (whole cents) and an optional PayID line.
-- 5. Database version 27, and 27 on the update list.
-- Only adds things (tick_task is replaced by the same function that also copies the two new
-- task fields). Every new table: row-level security, own rows only. Safe to run more than once.
--
-- TO UNDO:
--   drop table if exists public.invoice_payments, public.meal_plan, public.water_days;
--   alter table public.business_profiles drop column if exists payid;
--   alter table public.profiles drop column if exists water_goal;
--   alter table public.tasks drop column if exists energy, drop column if exists waiting_on,
--     drop column if exists someday, drop column if exists show_early_days, drop column if exists kept_at;
--   then re-run tick_task from 0022_repeats_day_end.sql, the "database version" part of
--   0026_db_updates.sql, and: delete from public.db_updates where n = 27;

-- =============================================================================
-- 1. Tasks
-- =============================================================================
alter table public.tasks
  add column if not exists energy text check (energy in ('low', 'high')),
  add column if not exists waiting_on text not null default '' check (char_length(waiting_on) <= 80),
  add column if not exists someday boolean not null default false,
  add column if not exists show_early_days smallint not null default 0 check (show_early_days between 0 and 60),
  add column if not exists kept_at timestamptz;
grant insert (energy, waiting_on, someday, show_early_days) on public.tasks to authenticated;
grant update (energy, waiting_on, someday, show_early_days, kept_at) on public.tasks to authenticated;

create or replace function public.tick_task(p_id uuid, p_next_due date)
returns void
language plpgsql
security invoker
set search_path = ''
as $$
declare
  t public.tasks;
begin
  update public.tasks set done_at = now()
   where id = p_id and deleted_at is null and done_at is null
  returning * into t;
  if not found then raise exception 'task cannot be ticked'; end if;

  if t.repeat_kind is not null and p_next_due is not null then
    if p_next_due <= coalesce(t.due_date, p_next_due - 1) then
      raise exception 'next date must be after the current one';
    end if;
    insert into public.tasks (title, category_id, rank, due_date, estimate_minutes, quantity,
                              repeat_kind, repeat_days, repeat_anchor, repeated_from, goal_id,
                              repeat_every, repeat_unit, repeat_after_done, energy, show_early_days)
    values (t.title, t.category_id, t.rank, p_next_due, t.estimate_minutes, t.quantity,
            t.repeat_kind, t.repeat_days, t.repeat_anchor, t.id, t.goal_id,
            t.repeat_every, t.repeat_unit, t.repeat_after_done, t.energy, t.show_early_days);
  end if;
end;
$$;
revoke execute on function public.tick_task(uuid, date) from public, anon;
grant execute on function public.tick_task(uuid, date) to authenticated;

-- =============================================================================
-- 2. Water
-- =============================================================================
alter table public.profiles
  add column if not exists water_goal smallint not null default 8 check (water_goal between 1 and 30);

create table if not exists public.water_days (
  user_id    uuid not null default auth.uid() references auth.users (id) on delete cascade,
  day        date not null,
  glasses    smallint not null default 0 check (glasses between 0 and 40),
  updated_at timestamptz not null default now(),
  primary key (user_id, day)
);
alter table public.water_days enable row level security;
alter table public.water_days force row level security;
revoke all on public.water_days from anon, authenticated;
drop policy if exists "water_days: read own"   on public.water_days;
drop policy if exists "water_days: insert own" on public.water_days;
drop policy if exists "water_days: update own" on public.water_days;
drop policy if exists "water_days: delete own" on public.water_days;
create policy "water_days: read own" on public.water_days for select to authenticated using ((select auth.uid()) = user_id);
create policy "water_days: insert own" on public.water_days for insert to authenticated with check ((select auth.uid()) = user_id);
create policy "water_days: update own" on public.water_days for update to authenticated
  using ((select auth.uid()) = user_id) with check ((select auth.uid()) = user_id);
create policy "water_days: delete own" on public.water_days for delete to authenticated using ((select auth.uid()) = user_id);
grant select, delete on public.water_days to authenticated;
grant insert (day, glasses) on public.water_days to authenticated;
grant update (glasses, updated_at) on public.water_days to authenticated;
grant select, insert, update, delete on public.water_days to service_role;

-- =============================================================================
-- 3. Meal plan
-- =============================================================================
create table if not exists public.meal_plan (
  id         uuid primary key default gen_random_uuid(),
  user_id    uuid not null default auth.uid() references auth.users (id) on delete cascade,
  day        date not null,
  slot       text not null check (slot in ('breakfast', 'lunch', 'dinner')),
  recipe_id  uuid not null,
  created_at timestamptz not null default now(),
  unique (user_id, day, slot),
  foreign key (recipe_id, user_id) references public.recipes (id, user_id) on delete cascade
);
alter table public.meal_plan enable row level security;
alter table public.meal_plan force row level security;
revoke all on public.meal_plan from anon, authenticated;
drop policy if exists "meal_plan: read own"   on public.meal_plan;
drop policy if exists "meal_plan: insert own" on public.meal_plan;
drop policy if exists "meal_plan: update own" on public.meal_plan;
drop policy if exists "meal_plan: delete own" on public.meal_plan;
create policy "meal_plan: read own" on public.meal_plan for select to authenticated using ((select auth.uid()) = user_id);
create policy "meal_plan: insert own" on public.meal_plan for insert to authenticated with check ((select auth.uid()) = user_id);
create policy "meal_plan: update own" on public.meal_plan for update to authenticated
  using ((select auth.uid()) = user_id) with check ((select auth.uid()) = user_id);
create policy "meal_plan: delete own" on public.meal_plan for delete to authenticated using ((select auth.uid()) = user_id);
grant select, delete on public.meal_plan to authenticated;
grant insert (day, slot, recipe_id) on public.meal_plan to authenticated;
grant update (recipe_id) on public.meal_plan to authenticated;
grant select, insert, update, delete on public.meal_plan to service_role;

-- =============================================================================
-- 4. Invoices: part-payments and PayID
-- =============================================================================
alter table public.business_profiles
  add column if not exists payid text not null default '' check (char_length(payid) <= 120);
grant insert (payid), update (payid) on public.business_profiles to authenticated;

create table if not exists public.invoice_payments (
  id           uuid primary key default gen_random_uuid(),
  user_id      uuid not null default auth.uid() references auth.users (id) on delete cascade,
  invoice_id   uuid not null,
  paid_on      date not null,
  amount_cents integer not null check (amount_cents between 1 and 100000000),
  note         text not null default '' check (char_length(note) <= 120),
  created_at   timestamptz not null default now(),
  foreign key (invoice_id, user_id) references public.invoices (id, user_id) on delete cascade
);
create index if not exists invoice_payments_invoice on public.invoice_payments (invoice_id, paid_on);
alter table public.invoice_payments enable row level security;
alter table public.invoice_payments force row level security;
revoke all on public.invoice_payments from anon, authenticated;
drop policy if exists "invoice_payments: read own"   on public.invoice_payments;
drop policy if exists "invoice_payments: insert own" on public.invoice_payments;
drop policy if exists "invoice_payments: delete own" on public.invoice_payments;
create policy "invoice_payments: read own" on public.invoice_payments for select to authenticated using ((select auth.uid()) = user_id);
create policy "invoice_payments: insert own" on public.invoice_payments for insert to authenticated with check ((select auth.uid()) = user_id);
create policy "invoice_payments: delete own" on public.invoice_payments for delete to authenticated using ((select auth.uid()) = user_id);
grant select, delete on public.invoice_payments to authenticated;
grant insert (invoice_id, paid_on, amount_cents, note) on public.invoice_payments to authenticated;
grant select, insert, update, delete on public.invoice_payments to service_role;

-- =============================================================================
-- 5. Database version, and this update on the list
-- =============================================================================
create or replace function public.app_db_version()
returns integer
language sql
immutable
security invoker
set search_path = ''
as $$
  select 27;
$$;
revoke execute on function public.app_db_version() from public, anon;
grant execute on function public.app_db_version() to authenticated, service_role;

insert into public.db_updates (n) values (27) on conflict (n) do nothing;
