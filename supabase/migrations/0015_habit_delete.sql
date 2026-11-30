-- 0015_habit_delete.sql  ·  Around the Sun  ·  Batch B: you can delete your own habits
-- (Dave, 30 Nov 2026; SPEC v0.8). Deleting a habit also removes its ticks and timed runs
-- (they were already set up to go with it). The app asks twice before deleting.
-- Safe to run more than once.
--
-- TO UNDO:
--   drop policy if exists "habits: delete own" on public.habits;
--   revoke delete on public.habits from authenticated;

drop policy if exists "habits: delete own" on public.habits;
create policy "habits: delete own" on public.habits
  for delete to authenticated using ((select auth.uid()) = user_id);
grant delete on public.habits to authenticated;
