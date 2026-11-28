-- 0002_profiles_grants.sql  ·  Around the Sun  ·  Phase 1 Foundations
-- Newer Supabase projects give nobody access to a new table by default.
-- This says who may use the profiles table at all; row-level security (0001)
-- then limits logged-in people to their own row. Safe to run more than once.

-- Logged-in people: read, create and update (RLS limits this to their own row).
-- No delete: nobody deletes a profile through the app.
grant select, insert, update on public.profiles to authenticated;

-- The server-side admin key (used only by tests and setup scripts, never by the app).
grant select, insert, update, delete on public.profiles to service_role;

-- Logged-out visitors: still nothing.
revoke all on public.profiles from anon;
