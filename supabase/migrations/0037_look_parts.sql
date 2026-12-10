-- 0037_look_parts.sql  ·  Around the Sun  ·  Batch O-1: the look, built from parts (Dave, 10 Dec 2026)
-- 1. profiles.look_parts: your mix of look parts (accent, background, lettering, corners, done
--    mark, glow, menu icons, spacing). Empty until you pick one; the app then shows the default
--    mix. Only those eight names are allowed in it; the app checks the choices themselves.
--    The old look and theme columns stay as they are (nothing is removed).
-- 2. Database version 37, and 37 on the update list.
-- Only adds things (one nullable column). Safe to run twice.
--
-- TO UNDO (needs Dave's separate OK):
--   alter table public.profiles drop column if exists look_parts;
--   then re-run the "database version" part of 0036_transactions_rules.sql, and:
--   delete from public.db_updates where n = 37;

alter table public.profiles add column if not exists look_parts jsonb;

do $$
begin
  if not exists (select 1 from pg_constraint where conname = 'profiles_look_parts_check') then
    alter table public.profiles add constraint profiles_look_parts_check
      check (
        look_parts is null
        or (
          jsonb_typeof(look_parts) = 'object'
          and (look_parts - array['accent', 'base', 'type', 'corners', 'mark', 'glow', 'icons', 'density']) = '{}'::jsonb
          and pg_column_size(look_parts) < 600
        )
      );
  end if;
end $$;

create or replace function public.app_db_version()
returns integer
language sql
immutable
security invoker
set search_path = ''
as $$
  select 37;
$$;
revoke execute on function public.app_db_version() from public, anon;
grant execute on function public.app_db_version() to authenticated, service_role;

insert into public.db_updates (n) values (37) on conflict (n) do nothing;
