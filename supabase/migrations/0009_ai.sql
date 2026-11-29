-- 0009_ai.sql  ·  Around the Sun  ·  Phase 4 AI
-- AI cost log (add-only), the monthly AI cap, and AI suggestion columns on tasks.
-- Row-level security: "only your own rows". Safe to run more than once.
--
-- TO UNDO (removes the AI cost log for good): run these lines:
--   drop table if exists public.ai_usage;
--   alter table public.profiles drop column if exists ai_monthly_cap_usd;
--   alter table public.tasks drop column if exists ai_suggestion, drop column if exists ai_estimate_minutes,
--     drop column if exists source;

-- =============================================================================
-- 1. Monthly AI cap (US dollars). 0 = AI is off. Starts at 0.
-- =============================================================================
alter table public.profiles
  add column if not exists ai_monthly_cap_usd numeric(8, 2) not null default 0
  check (ai_monthly_cap_usd >= 0 and ai_monthly_cap_usd <= 1000);

-- =============================================================================
-- 2. AI cost log: one row per AI call (or blocked attempt). Add-only:
--    nobody can edit or delete a row, so nobody can sneak under the cap.
-- =============================================================================
create table if not exists public.ai_usage (
  id            uuid primary key default gen_random_uuid(),
  user_id       uuid not null default auth.uid() references auth.users (id) on delete cascade,
  at            timestamptz not null default now(),
  feature       text not null check (char_length(feature) <= 40),
  model         text not null check (char_length(model) <= 60),
  input_tokens  integer not null default 0 check (input_tokens >= 0),
  output_tokens integer not null default 0 check (output_tokens >= 0),
  cost_usd      numeric(12, 6) not null default 0 check (cost_usd >= 0),
  outcome       text not null check (outcome in ('ok', 'blocked', 'failed'))
);
create index if not exists ai_usage_user_at on public.ai_usage (user_id, at desc);

alter table public.ai_usage enable row level security;
alter table public.ai_usage force row level security;
revoke all on public.ai_usage from anon, authenticated;

drop policy if exists "ai_usage: read own"   on public.ai_usage;
drop policy if exists "ai_usage: insert own" on public.ai_usage;
create policy "ai_usage: read own" on public.ai_usage
  for select to authenticated using ((select auth.uid()) = user_id);
create policy "ai_usage: insert own" on public.ai_usage
  for insert to authenticated with check ((select auth.uid()) = user_id);

grant select on public.ai_usage to authenticated;
grant insert (feature, model, input_tokens, output_tokens, cost_usd, outcome) on public.ai_usage to authenticated;
grant select, insert, delete on public.ai_usage to service_role;

-- =============================================================================
-- 3. Tasks: what the AI suggested (shown pre-picked in To sort), its time
--    guess (labelled "AI guess"), and where the task came from.
-- =============================================================================
alter table public.tasks
  add column if not exists ai_suggestion jsonb,
  add column if not exists ai_estimate_minutes integer check (ai_estimate_minutes between 1 and 1440),
  add column if not exists source text check (source in ('voice', 'paste'));

grant insert (ai_suggestion, ai_estimate_minutes, source) on public.tasks to authenticated;
grant update (ai_suggestion) on public.tasks to authenticated;
