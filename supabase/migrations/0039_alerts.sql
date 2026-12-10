-- 0039_alerts.sql  ·  Around the Sun  ·  Batch O-4: alerts you choose (Dave, 11 Dec 2026)
-- 1. profiles.alert_settings: your alert choices. Empty = everything off (the default).
--    Only the known kinds (morning, due) and quiet hours are allowed in it.
-- 2. push_devices: the devices you switched alerts on for. Yours only: you can see and remove
--    your own. Adding goes through push_device_add, which only accepts the phone makers' own
--    alert services (Apple, Google, Mozilla, Microsoft) as the address.
-- 3. alert_sends: one line per person, kind and day. That is what makes "one a day" a rule the
--    database enforces. You can read your own.
-- 4. alerts_claim / alerts_report: what is due now, and what happened. They only work with the
--    alerts secret (kept in Supabase's secret store, never in code). The pause-all switch stops
--    every alert: a paused day is written down as "paused" and nothing is handed out.
-- 5. alerts_ping: what the 5-minute schedule calls. It does nothing until the app's address and
--    the secret are both set (the schedule itself is created on the real project at ship time).
-- 6. Supabase's own scheduler and web-call add-ons switched on (pg_cron, pg_net; free).
-- 7. Database version 39, and 39 on the update list.
-- Only adds things. Safe to run twice.
--
-- TO UNDO (needs Dave's separate OK):
--   select cron.unschedule('alerts-every-5-min');   -- only if the schedule was created
--   drop function if exists public.alerts_ping(), public.alerts_claim(text), public.alerts_report(text, jsonb),
--     public.alerts_claim_core(timestamptz), public.alerts_report_core(jsonb), public.alerts_secret_ok(text),
--     public.push_device_add(text, text, text, text), public.alert_settings_ok(jsonb), public.alert_time_ok(jsonb);
--   drop table if exists public.alert_sends, public.push_devices, public.alert_config;
--   alter table public.profiles drop column if exists alert_settings;
--   then re-run the "database version" part of 0038_week_board.sql, and:
--   delete from public.db_updates where n = 39;

create extension if not exists pg_cron with schema pg_catalog;
create extension if not exists pg_net with schema extensions;

-- =============================================================================
-- 1. Your alert choices
-- =============================================================================
create or replace function public.alert_time_ok(v jsonb)
returns boolean
language sql
immutable
security invoker
set search_path = ''
as $$
  select v is null or (jsonb_typeof(v) = 'string' and (v #>> '{}') ~ '^([01][0-9]|2[0-3]):[0-5][0-9]$');
$$;

create or replace function public.alert_settings_ok(s jsonb)
returns boolean
language sql
immutable
security invoker
set search_path = ''
as $$
  select
    jsonb_typeof(s) = 'object'
    and (s - array['morning', 'due', 'quiet']) = '{}'::jsonb
    and pg_column_size(s) < 600
    and (not s ? 'morning' or (
      jsonb_typeof(s -> 'morning') = 'object'
      and ((s -> 'morning') - array['on', 'time', 'days']) = '{}'::jsonb
      and coalesce(jsonb_typeof(s -> 'morning' -> 'on'), 'boolean') = 'boolean'
      and public.alert_time_ok(s -> 'morning' -> 'time')
      and coalesce(jsonb_typeof(s -> 'morning' -> 'days'), 'array') = 'array'
      and coalesce((s -> 'morning' -> 'days') <@ '[1, 2, 3, 4, 5, 6, 7]'::jsonb, true)
    ))
    and (not s ? 'due' or (
      jsonb_typeof(s -> 'due') = 'object'
      and ((s -> 'due') - array['on', 'time']) = '{}'::jsonb
      and coalesce(jsonb_typeof(s -> 'due' -> 'on'), 'boolean') = 'boolean'
      and public.alert_time_ok(s -> 'due' -> 'time')
    ))
    and (not s ? 'quiet' or (
      jsonb_typeof(s -> 'quiet') = 'object'
      and ((s -> 'quiet') - array['on', 'from', 'to']) = '{}'::jsonb
      and coalesce(jsonb_typeof(s -> 'quiet' -> 'on'), 'boolean') = 'boolean'
      and public.alert_time_ok(s -> 'quiet' -> 'from')
      and public.alert_time_ok(s -> 'quiet' -> 'to')
    ));
$$;

alter table public.profiles add column if not exists alert_settings jsonb not null default '{}'::jsonb;

do $$
begin
  if not exists (select 1 from pg_constraint where conname = 'profiles_alert_settings_check') then
    alter table public.profiles add constraint profiles_alert_settings_check
      check (coalesce(public.alert_settings_ok(alert_settings), false));
  end if;
end $$;

-- =============================================================================
-- 2. Your devices
-- =============================================================================
create table if not exists public.push_devices (
  id       uuid primary key default gen_random_uuid(),
  user_id  uuid not null references auth.users (id) on delete cascade,
  -- Only the phone and browser makers' own alert services. Nothing else is ever called.
  endpoint text not null unique check (
    char_length(endpoint) <= 1000
    and endpoint ~ '^https://([a-z0-9-]+\.)*(push\.apple\.com|fcm\.googleapis\.com|push\.services\.mozilla\.com|notify\.windows\.com)/'
  ),
  p256dh   text not null check (char_length(p256dh) between 20 and 200),
  auth     text not null check (char_length(auth) between 10 and 100),
  label    text not null default 'This device' check (char_length(label) between 1 and 40),
  added_at timestamptz not null default now()
);
create index if not exists push_devices_user_idx on public.push_devices (user_id);

alter table public.push_devices enable row level security;
alter table public.push_devices force row level security;
revoke all on public.push_devices from anon, authenticated;

drop policy if exists "push_devices: read own"   on public.push_devices;
drop policy if exists "push_devices: delete own" on public.push_devices;
create policy "push_devices: read own" on public.push_devices
  for select to authenticated using ((select auth.uid()) = user_id);
create policy "push_devices: delete own" on public.push_devices
  for delete to authenticated using ((select auth.uid()) = user_id);

-- See and remove your own. Adding goes through push_device_add below.
grant select, delete on public.push_devices to authenticated;
grant select, insert, update, delete on public.push_devices to service_role;

-- Adds this device for the person signed in. A device belongs to one person at a time: if it
-- was switched on under another login before, it moves to this one. At most 10 devices each.
create or replace function public.push_device_add(p_endpoint text, p_p256dh text, p_auth text, p_label text)
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_user uuid := (select auth.uid());
  v_id   uuid;
begin
  if v_user is null then
    raise exception 'Not signed in.';
  end if;
  delete from public.push_devices where endpoint = p_endpoint;
  if (select count(*) from public.push_devices where user_id = v_user) >= 10 then
    raise exception 'Too many devices: remove one first.';
  end if;
  insert into public.push_devices (user_id, endpoint, p256dh, auth, label)
  values (v_user, p_endpoint, p_p256dh, p_auth, coalesce(nullif(btrim(left(p_label, 40)), ''), 'This device'))
  returning id into v_id;
  return v_id;
end;
$$;
revoke execute on function public.push_device_add(text, text, text, text) from public, anon;
grant execute on function public.push_device_add(text, text, text, text) to authenticated;

-- =============================================================================
-- 3. One a day: the list of alerts handed out
-- =============================================================================
create table if not exists public.alert_sends (
  id         uuid primary key default gen_random_uuid(),
  user_id    uuid not null references auth.users (id) on delete cascade,
  kind       text not null check (kind in ('morning', 'due')),
  day        date not null,
  claimed_at timestamptz not null default now(),
  -- claimed = handed to the app, result not heard yet. Only "sent" means it was sent.
  result     text not null default 'claimed' check (result in ('claimed', 'sent', 'failed', 'paused')),
  detail     text check (char_length(detail) <= 300),
  unique (user_id, kind, day)
);

alter table public.alert_sends enable row level security;
alter table public.alert_sends force row level security;
revoke all on public.alert_sends from anon, authenticated;

drop policy if exists "alert_sends: read own" on public.alert_sends;
create policy "alert_sends: read own" on public.alert_sends
  for select to authenticated using ((select auth.uid()) = user_id);

grant select on public.alert_sends to authenticated;
grant select, insert, update, delete on public.alert_sends to service_role;

-- =============================================================================
-- 4. The app's address for the schedule (one row; nobody but the database reads it)
-- =============================================================================
create table if not exists public.alert_config (
  one     boolean primary key default true check (one),
  app_url text not null check (app_url ~ '^https://[a-z0-9.-]+$')
);
alter table public.alert_config enable row level security;
alter table public.alert_config force row level security;
revoke all on public.alert_config from anon, authenticated, service_role;

-- =============================================================================
-- 5. The secret check
-- =============================================================================
create or replace function public.alerts_secret_ok(p_secret text)
returns boolean
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_secret text;
begin
  select decrypted_secret into v_secret from vault.decrypted_secrets where name = 'alerts_secret' limit 1;
  if v_secret is null or char_length(v_secret) < 32 or p_secret is null then
    return false;
  end if;
  return sha256(convert_to(v_secret, 'UTF8')) = sha256(convert_to(p_secret, 'UTF8'));
end;
$$;
revoke execute on function public.alerts_secret_ok(text) from public, anon, authenticated;

-- =============================================================================
-- 6. What is due now
-- =============================================================================
-- An alert is due from its set time for one hour (so a short outage doesn't lose it, and
-- switching one on at 10am doesn't fire a 7am alert). Never inside quiet hours. Once a day.
create or replace function public.alerts_claim_core(p_now timestamptz default now())
returns table (send_id uuid, user_id uuid, kind text, due_count integer, devices jsonb)
language plpgsql
security definer
set search_path = ''
as $$
#variable_conflict use_column
declare
  r         record;
  v_local   timestamp;
  v_day     date;
  v_time    time;
  v_kind    text;
  v_set     jsonb;
  v_at      time;
  v_from    time;
  v_to      time;
  v_quiet   boolean;
  v_count   integer;
  v_devices jsonb;
  v_paused  boolean;
  v_id      uuid;
begin
  for r in
    select p.id, p.time_zone, p.alert_settings as s, p.morning_checkin_on
    from public.profiles p
    where coalesce((p.alert_settings -> 'morning' ->> 'on')::boolean, false)
       or coalesce((p.alert_settings -> 'due' ->> 'on')::boolean, false)
  loop
    v_local := null;
    begin
      v_local := p_now at time zone r.time_zone;
    exception when others then
      v_local := null;
    end;
    continue when v_local is null;   -- an unknown time zone: skip this person, never guess
    v_day  := v_local::date;
    v_time := v_local::time;

    v_quiet := false;
    if coalesce((r.s -> 'quiet' ->> 'on')::boolean, false) then
      v_from := coalesce(r.s -> 'quiet' ->> 'from', '21:00')::time;
      v_to   := coalesce(r.s -> 'quiet' ->> 'to', '07:00')::time;
      if v_from < v_to then
        v_quiet := v_time >= v_from and v_time < v_to;
      elsif v_from > v_to then
        v_quiet := v_time >= v_from or v_time < v_to;
      end if;
    end if;
    continue when v_quiet;

    foreach v_kind in array array['morning', 'due'] loop
      v_set := r.s -> v_kind;
      continue when not coalesce((v_set ->> 'on')::boolean, false);
      v_at := coalesce(v_set ->> 'time', case v_kind when 'morning' then '07:00' else '08:00' end)::time;
      continue when v_time < v_at;
      -- (a time set after 23:00 stays due until midnight)
      continue when v_at < time '23:00' and v_time >= v_at + interval '1 hour';

      v_count := 0;
      if v_kind = 'morning' then
        continue when v_set ? 'days' and not (v_set -> 'days') @> to_jsonb(extract(isodow from v_day)::integer);
        continue when r.morning_checkin_on = v_day;   -- already done today: no need
      else
        select count(*) into v_count from public.tasks t
        where t.user_id = r.id and t.due_date = v_day and t.done_at is null and t.deleted_at is null;
        continue when v_count = 0;
      end if;

      select coalesce(jsonb_agg(jsonb_build_object('id', d.id, 'endpoint', d.endpoint, 'p256dh', d.p256dh, 'auth', d.auth)), '[]'::jsonb)
        into v_devices from public.push_devices d where d.user_id = r.id;
      continue when v_devices = '[]'::jsonb;

      -- When the switch can't be found, it counts as on.
      v_paused := coalesce((select ss.ai_paused from public.safety_settings ss where ss.user_id = r.id), true);

      insert into public.alert_sends (user_id, kind, day, claimed_at, result, detail)
      values (r.id, v_kind, v_day, p_now, case when v_paused then 'paused' else 'claimed' end,
              case when v_paused then 'Paused: the kill switch is on.' end)
      on conflict on constraint alert_sends_user_id_kind_day_key do nothing
      returning id into v_id;
      continue when v_id is null;   -- already handed out today

      if v_paused then
        insert into public.activity_log (user_id, agent, action, result, detail)
        values (r.id, 'alerts', case v_kind when 'morning' then 'morning check-in alert' else 'things due alert' end,
                'blocked', 'Paused: the kill switch is on. Nothing was sent.');
        continue;
      end if;

      send_id := v_id; user_id := r.id; kind := v_kind; due_count := v_count; devices := v_devices;
      return next;
    end loop;
  end loop;
end;
$$;
revoke execute on function public.alerts_claim_core(timestamptz) from public, anon, authenticated;
grant execute on function public.alerts_claim_core(timestamptz) to service_role;

-- =============================================================================
-- 7. What happened
-- =============================================================================
-- p_results: [{ "send_id": "...", "sent": 1, "failed": 0, "gone": ["device id", ...] }]
-- Writes the result once per alert, logs it for that person, and removes devices that said
-- "gone" (only ever that same person's devices).
create or replace function public.alerts_report_core(p_results jsonb)
returns integer
language plpgsql
security definer
set search_path = ''
as $$
declare
  x      jsonb;
  v_send public.alert_sends%rowtype;
  v_sent integer;
  v_fail integer;
  v_done integer := 0;
begin
  if p_results is null or jsonb_typeof(p_results) <> 'array' then
    return 0;
  end if;
  for x in select * from jsonb_array_elements(p_results) loop
    v_sent := greatest(coalesce((x ->> 'sent')::integer, 0), 0);
    v_fail := greatest(coalesce((x ->> 'failed')::integer, 0), 0);

    update public.alert_sends s
      set result = case when v_sent > 0 then 'sent' else 'failed' end,
          detail = case when v_sent > 0
                     then 'Sent to ' || v_sent || case when v_sent = 1 then ' device.' else ' devices.' end
                     else 'Could not be sent.' end
    where s.id = (x ->> 'send_id')::uuid and s.result = 'claimed'
    returning s.* into v_send;
    continue when not found;   -- unknown, or already reported: never twice

    insert into public.activity_log (user_id, agent, action, result, detail)
    values (v_send.user_id, 'alerts',
            case v_send.kind when 'morning' then 'morning check-in alert' else 'things due alert' end,
            case when v_sent > 0 then 'done' else 'failed' end,
            v_send.detail || case when v_fail > 0 and v_sent > 0 then ' ' || v_fail || ' could not be reached.' else '' end);

    if jsonb_typeof(x -> 'gone') = 'array' then
      delete from public.push_devices d
      where d.user_id = v_send.user_id
        and d.id in (select g::uuid from jsonb_array_elements_text(x -> 'gone') g);
    end if;
    v_done := v_done + 1;
  end loop;
  return v_done;
end;
$$;
revoke execute on function public.alerts_report_core(jsonb) from public, anon, authenticated;
grant execute on function public.alerts_report_core(jsonb) to service_role;

-- =============================================================================
-- 8. The doors the app uses: they open only with the secret
-- =============================================================================
create or replace function public.alerts_claim(p_secret text)
returns table (send_id uuid, user_id uuid, kind text, due_count integer, devices jsonb)
language plpgsql
security definer
set search_path = ''
as $$
begin
  if not public.alerts_secret_ok(p_secret) then
    raise exception 'Not allowed.' using errcode = '42501';
  end if;
  return query select * from public.alerts_claim_core(now());
end;
$$;
revoke execute on function public.alerts_claim(text) from public;
grant execute on function public.alerts_claim(text) to anon, authenticated, service_role;

create or replace function public.alerts_report(p_secret text, p_results jsonb)
returns integer
language plpgsql
security definer
set search_path = ''
as $$
begin
  if not public.alerts_secret_ok(p_secret) then
    raise exception 'Not allowed.' using errcode = '42501';
  end if;
  return public.alerts_report_core(p_results);
end;
$$;
revoke execute on function public.alerts_report(text, jsonb) from public;
grant execute on function public.alerts_report(text, jsonb) to anon, authenticated, service_role;

-- =============================================================================
-- 9. What the schedule calls: "anything due?"
-- =============================================================================
create or replace function public.alerts_ping()
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_url    text;
  v_secret text;
begin
  select app_url into v_url from public.alert_config limit 1;
  select decrypted_secret into v_secret from vault.decrypted_secrets where name = 'alerts_secret' limit 1;
  if v_url is null or v_secret is null or char_length(v_secret) < 32 then
    return;   -- not set up: do nothing
  end if;
  perform net.http_get(
    url := v_url || '/api/cron/alerts',
    headers := jsonb_build_object('authorization', 'Bearer ' || v_secret),
    timeout_milliseconds := 25000
  );
end;
$$;
revoke execute on function public.alerts_ping() from public, anon, authenticated;

-- =============================================================================
-- 10. Database version
-- =============================================================================
create or replace function public.app_db_version()
returns integer
language sql
immutable
security invoker
set search_path = ''
as $$
  select 39;
$$;
revoke execute on function public.app_db_version() from public, anon;
grant execute on function public.app_db_version() to authenticated, service_role;

insert into public.db_updates (n) values (39) on conflict (n) do nothing;
