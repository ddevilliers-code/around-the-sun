-- 0017_google_calendar.sql  ·  Around the Sun  ·  Batch C part 2: Google Calendar sync
-- (Dave, 30 Nov 2026). TEST Google account only until the Gate is signed off.
-- Row-level security on every new table: "only your own rows". Safe to run more than once.
-- The Google key is stored ENCRYPTED (the key to unlock it lives only in Vercel/.env).
--
-- TO UNDO (forgets the Google connection and the copied events; also remove the app's
-- access at myaccount.google.com → Security → Third-party access):
--   drop table if exists public.sync_links, public.google_events, public.connections;

-- =============================================================================
-- 1. The connection (one per person per provider)
-- =============================================================================
create table if not exists public.connections (
  id                 uuid primary key default gen_random_uuid(),
  user_id            uuid not null default auth.uid() references auth.users (id) on delete cascade,
  provider           text not null check (provider in ('google')),
  account_email      text check (char_length(account_email) <= 200),
  refresh_token_enc  text not null check (char_length(refresh_token_enc) <= 4000),   -- encrypted, never plain
  calendars          jsonb not null default '[]'::jsonb,   -- the calendars you can tick (id, name)
  approved_calendars text[] not null default '{}',          -- what you approved reading from
  approved_at        timestamptz,                           -- null = not approved (nothing syncs)
  app_calendar_id    text check (char_length(app_calendar_id) <= 300),   -- "Around the Sun", made by the app
  last_sync_at       timestamptz,
  last_error         text check (char_length(last_error) <= 500),
  created_at         timestamptz not null default now(),
  unique (user_id, provider)
);

alter table public.connections enable row level security;
alter table public.connections force row level security;
revoke all on public.connections from anon, authenticated;

drop policy if exists "connections: read own"   on public.connections;
drop policy if exists "connections: insert own" on public.connections;
drop policy if exists "connections: update own" on public.connections;
drop policy if exists "connections: delete own" on public.connections;
create policy "connections: read own" on public.connections
  for select to authenticated using ((select auth.uid()) = user_id);
create policy "connections: insert own" on public.connections
  for insert to authenticated with check ((select auth.uid()) = user_id);
create policy "connections: update own" on public.connections
  for update to authenticated
  using ((select auth.uid()) = user_id)
  with check ((select auth.uid()) = user_id);
create policy "connections: delete own" on public.connections
  for delete to authenticated using ((select auth.uid()) = user_id);

grant select, delete on public.connections to authenticated;
grant insert (provider, account_email, refresh_token_enc) on public.connections to authenticated;
grant update (account_email, refresh_token_enc, calendars, approved_calendars, approved_at, app_calendar_id, last_sync_at, last_error)
  on public.connections to authenticated;
grant select, insert, update, delete on public.connections to service_role;

-- =============================================================================
-- 2. A read-only copy of events from the Google calendars you ticked (next 8 weeks)
-- =============================================================================
create table if not exists public.google_events (
  id          uuid primary key default gen_random_uuid(),
  user_id     uuid not null default auth.uid() references auth.users (id) on delete cascade,
  calendar_id text not null check (char_length(calendar_id) <= 300),
  google_id   text not null check (char_length(google_id) <= 300),
  title       text not null check (char_length(title) <= 200),   -- untrusted text: shown, never obeyed
  day         date not null,
  starts      time,             -- empty = all day
  ends        time,
  created_at  timestamptz not null default now(),
  unique (user_id, calendar_id, google_id, day),
  check ((starts is null) = (ends is null))
);
create index if not exists google_events_user_day on public.google_events (user_id, day);

alter table public.google_events enable row level security;
alter table public.google_events force row level security;
revoke all on public.google_events from anon, authenticated;

drop policy if exists "google_events: read own"   on public.google_events;
drop policy if exists "google_events: insert own" on public.google_events;
drop policy if exists "google_events: delete own" on public.google_events;
create policy "google_events: read own" on public.google_events
  for select to authenticated using ((select auth.uid()) = user_id);
create policy "google_events: insert own" on public.google_events
  for insert to authenticated with check ((select auth.uid()) = user_id);
create policy "google_events: delete own" on public.google_events
  for delete to authenticated using ((select auth.uid()) = user_id);

grant select, delete on public.google_events to authenticated;
grant insert (calendar_id, google_id, title, day, starts, ends) on public.google_events to authenticated;
grant select, insert, update, delete on public.google_events to service_role;

-- =============================================================================
-- 3. Which app items have been written to Google (so nothing is written twice)
-- =============================================================================
create table if not exists public.sync_links (
  id         uuid primary key default gen_random_uuid(),
  user_id    uuid not null default auth.uid() references auth.users (id) on delete cascade,
  kind       text not null check (kind in ('block', 'event')),
  item_id    uuid not null,
  google_id  text not null check (char_length(google_id) <= 300),
  hash       text not null check (char_length(hash) <= 100),   -- what was last sent, to spot changes
  created_at timestamptz not null default now(),
  unique (user_id, kind, item_id)
);

alter table public.sync_links enable row level security;
alter table public.sync_links force row level security;
revoke all on public.sync_links from anon, authenticated;

drop policy if exists "sync_links: read own"   on public.sync_links;
drop policy if exists "sync_links: insert own" on public.sync_links;
drop policy if exists "sync_links: update own" on public.sync_links;
drop policy if exists "sync_links: delete own" on public.sync_links;
create policy "sync_links: read own" on public.sync_links
  for select to authenticated using ((select auth.uid()) = user_id);
create policy "sync_links: insert own" on public.sync_links
  for insert to authenticated with check ((select auth.uid()) = user_id);
create policy "sync_links: update own" on public.sync_links
  for update to authenticated
  using ((select auth.uid()) = user_id)
  with check ((select auth.uid()) = user_id);
create policy "sync_links: delete own" on public.sync_links
  for delete to authenticated using ((select auth.uid()) = user_id);

grant select, delete on public.sync_links to authenticated;
grant insert (kind, item_id, google_id, hash) on public.sync_links to authenticated;
grant update (google_id, hash) on public.sync_links to authenticated;
grant select, insert, update, delete on public.sync_links to service_role;
