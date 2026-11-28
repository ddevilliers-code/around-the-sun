-- 0003_safety_core.sql  ·  Around the Sun  ·  Phase 2 Safety core
-- Three new tables: the kill switch, the activity log and proposals (actions
-- waiting for the user's OK). Every table: row-level security, "only your own
-- rows". Only adds new things; nothing from Phase 1 is changed.
-- Safe to run more than once.
--
-- TO UNDO (removes Phase 2 data for good): run these lines in the SQL editor:
--   drop trigger if exists on_auth_user_created_safety on auth.users;
--   drop function if exists public.handle_new_user_safety();
--   drop function if exists public.confirm_proposal(uuid, smallint);
--   drop function if exists public.reject_proposal(uuid);
--   drop function if exists public.claim_proposal(uuid);
--   drop function if exists public.finish_proposal(uuid, boolean);
--   drop table if exists public.proposals, public.activity_log, public.safety_settings;

-- =============================================================================
-- 1. Kill switch: one row per person
-- =============================================================================
create table if not exists public.safety_settings (
  user_id    uuid primary key references auth.users (id) on delete cascade,
  ai_paused  boolean     not null default false,
  changed_at timestamptz not null default now()
);

alter table public.safety_settings enable row level security;
alter table public.safety_settings force row level security;
revoke all on public.safety_settings from anon, authenticated;

drop policy if exists "safety_settings: read own"   on public.safety_settings;
drop policy if exists "safety_settings: update own" on public.safety_settings;
create policy "safety_settings: read own" on public.safety_settings
  for select to authenticated using ((select auth.uid()) = user_id);
create policy "safety_settings: update own" on public.safety_settings
  for update to authenticated
  using ((select auth.uid()) = user_id)
  with check ((select auth.uid()) = user_id);

-- Logged-in people may read their switch and flip it; nothing else.
grant select on public.safety_settings to authenticated;
grant update (ai_paused, changed_at) on public.safety_settings to authenticated;
grant select, insert, update, delete on public.safety_settings to service_role;

-- A switch row is made automatically for every login account (new and existing).
create or replace function public.handle_new_user_safety()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  insert into public.safety_settings (user_id) values (new.id)
  on conflict (user_id) do nothing;
  return new;
end;
$$;
revoke execute on function public.handle_new_user_safety() from public, anon, authenticated;

drop trigger if exists on_auth_user_created_safety on auth.users;
create trigger on_auth_user_created_safety
  after insert on auth.users
  for each row execute function public.handle_new_user_safety();

insert into public.safety_settings (user_id)
select id from auth.users
on conflict (user_id) do nothing;

-- =============================================================================
-- 2. Activity log: add-only. Nobody can edit or delete an entry through the app.
-- =============================================================================
create table if not exists public.activity_log (
  id      uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  at      timestamptz not null default now(),
  agent   text not null check (char_length(agent)  <= 40),
  action  text not null check (char_length(action) <= 80),
  result  text not null check (result in ('done', 'blocked', 'proposed', 'confirmed', 'rejected', 'failed')),
  detail  text check (char_length(detail) <= 500)
);
create index if not exists activity_log_user_at on public.activity_log (user_id, at desc);

alter table public.activity_log enable row level security;
alter table public.activity_log force row level security;
revoke all on public.activity_log from anon, authenticated;

drop policy if exists "activity_log: read own"   on public.activity_log;
drop policy if exists "activity_log: insert own" on public.activity_log;
create policy "activity_log: read own" on public.activity_log
  for select to authenticated using ((select auth.uid()) = user_id);
create policy "activity_log: insert own" on public.activity_log
  for insert to authenticated with check ((select auth.uid()) = user_id);

-- Read and add only. No update, no delete.
grant select, insert on public.activity_log to authenticated;
grant select, insert, delete on public.activity_log to service_role;

-- =============================================================================
-- 3. Proposals: actions waiting for the user's OK
-- =============================================================================
create table if not exists public.proposals (
  id                   uuid primary key default gen_random_uuid(),
  user_id              uuid not null default auth.uid() references auth.users (id) on delete cascade,
  agent                text not null check (char_length(agent)  <= 40),
  action               text not null check (char_length(action) <= 80),
  params               jsonb not null default '{}'::jsonb,
  summary              text not null check (char_length(summary) <= 300),
  confirmations_needed smallint not null check (confirmations_needed in (1, 2)),
  confirmations_given  smallint not null default 0,
  status               text not null default 'pending'
                       check (status in ('pending', 'confirmed', 'running', 'rejected', 'done', 'failed')),
  created_at           timestamptz not null default now(),
  expires_at           timestamptz not null default now() + interval '24 hours',
  decided_at           timestamptz
);
create index if not exists proposals_user_status on public.proposals (user_id, status);

alter table public.proposals enable row level security;
alter table public.proposals force row level security;
revoke all on public.proposals from anon, authenticated;

drop policy if exists "proposals: read own"   on public.proposals;
drop policy if exists "proposals: insert own" on public.proposals;
create policy "proposals: read own" on public.proposals
  for select to authenticated using ((select auth.uid()) = user_id);
-- A new proposal always starts as "pending" with no confirmations.
create policy "proposals: insert own" on public.proposals
  for insert to authenticated
  with check ((select auth.uid()) = user_id and status = 'pending' and confirmations_given = 0 and decided_at is null);

-- Read and create only. Changes go through the functions below, never directly.
grant select on public.proposals to authenticated;
grant insert (agent, action, params, summary, confirmations_needed) on public.proposals to authenticated;
grant select, insert, update, delete on public.proposals to service_role;

-- Confirm one step. p_step must be exactly the next step, so a double-click
-- can't count twice. Only the owner, only while pending and not expired.
create or replace function public.confirm_proposal(p_id uuid, p_step smallint)
returns public.proposals
language plpgsql
security definer
set search_path = ''
as $$
declare
  p public.proposals;
begin
  select * into p from public.proposals
   where id = p_id and user_id = (select auth.uid())
   for update;
  if not found then raise exception 'proposal not found'; end if;
  if p.status <> 'pending' then raise exception 'proposal is not waiting for confirmation'; end if;
  if p.expires_at <= now() then raise exception 'proposal has expired'; end if;
  if p_step <> p.confirmations_given + 1 or p_step > p.confirmations_needed then
    raise exception 'wrong confirmation step';
  end if;

  update public.proposals
     set confirmations_given = p_step,
         status     = case when p_step = p.confirmations_needed then 'confirmed' else 'pending' end,
         decided_at = case when p_step = p.confirmations_needed then now() else null end
   where id = p_id
  returning * into p;
  return p;
end;
$$;

-- Reject: only the owner, only while pending or confirmed-but-not-run.
create or replace function public.reject_proposal(p_id uuid)
returns public.proposals
language plpgsql
security definer
set search_path = ''
as $$
declare
  p public.proposals;
begin
  update public.proposals
     set status = 'rejected', decided_at = now()
   where id = p_id and user_id = (select auth.uid()) and status in ('pending', 'confirmed')
  returning * into p;
  if not found then raise exception 'proposal cannot be rejected'; end if;
  return p;
end;
$$;

-- Claim a confirmed proposal to run it. Succeeds once only, so one approval = one run.
create or replace function public.claim_proposal(p_id uuid)
returns public.proposals
language plpgsql
security definer
set search_path = ''
as $$
declare
  p public.proposals;
begin
  update public.proposals
     set status = 'running'
   where id = p_id and user_id = (select auth.uid()) and status = 'confirmed'
     and confirmations_given >= confirmations_needed
  returning * into p;
  if not found then raise exception 'proposal cannot run'; end if;
  return p;
end;
$$;

-- Record how a claimed run ended.
create or replace function public.finish_proposal(p_id uuid, p_ok boolean)
returns void
language plpgsql
security definer
set search_path = ''
as $$
begin
  update public.proposals
     set status = case when p_ok then 'done' else 'failed' end
   where id = p_id and user_id = (select auth.uid()) and status = 'running';
  if not found then raise exception 'proposal was not running'; end if;
end;
$$;

revoke execute on function public.confirm_proposal(uuid, smallint) from public, anon;
revoke execute on function public.reject_proposal(uuid)            from public, anon;
revoke execute on function public.claim_proposal(uuid)             from public, anon;
revoke execute on function public.finish_proposal(uuid, boolean)   from public, anon;
grant execute on function public.confirm_proposal(uuid, smallint) to authenticated;
grant execute on function public.reject_proposal(uuid)            to authenticated;
grant execute on function public.claim_proposal(uuid)             to authenticated;
grant execute on function public.finish_proposal(uuid, boolean)   to authenticated;
