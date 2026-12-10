-- alerts_schedule.sql  ·  Around the Sun  ·  Batch O-4 (Dave, 11 Dec 2026)
-- REAL project only, run once at ship time, after 0039_alerts.sql.
-- 1. Tells the database the live app's address (kept in the database, not in this public
--    file: the placeholder below is replaced in the SQL editor before running).
-- 2. Starts the schedule: every 5 minutes the database asks the app "anything due?".
--    It does nothing until the secret "alerts_secret" is in Supabase's secret store.
-- Only adds things. Safe to run twice (the same address and the same schedule again).
--
-- TO STOP ALL ALERTS AT ONCE (one line):
--   select cron.unschedule('alerts-every-5-min');

insert into public.alert_config (app_url) values ('https://LIVE-APP-ADDRESS')
on conflict (one) do update set app_url = excluded.app_url;

select cron.schedule('alerts-every-5-min', '*/5 * * * *', $$select public.alerts_ping();$$);
