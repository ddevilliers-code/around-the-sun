-- Around the Sun · Dev board: everything built so far, for the Done section (Dave, 6 Dec 2026)
-- Batch K-1. One card per phase or batch, in the order it was done (from git log and HANDOFF §15),
-- dated to the day it was done (Adelaide time). All "Build this · Live", on the one developer's board.
-- Adds cards only. Safe to run twice: it does nothing if the history is already there.
-- Run on the REAL project only after Dave's "ship it" (listed word for word in the report).
--
-- TO UNDO: delete from public.app_ideas where screen = 'history';

insert into public.app_ideas (user_id, text, screen, kind, status, created_at, updated_at)
select d.user_id, h.text, 'history', 'build', 'live', h.at, h.at
from (select user_id from public.developers limit 1) d
cross join (values
('2026-11-24 12:00+10:30'::timestamptz, $t$Rules first (CLAUDE.md v0.1): the guardrails, made from the planning spec and your earlier rules file.$t$),
('2026-11-26 12:00+10:30', $t$Phase 0: the spec and the rules made to agree (v0.2); the local SPEC.md became the master copy.$t$),
('2026-11-28 12:00+10:30', $t$Phase 1, foundations: the installable app, two Supabase projects (test and real), row-level security, email-link login, Vercel. Test 7 signed off.$t$),
('2026-11-28 12:01+10:30', $t$Phase 2, safety core: the gate, kill switch, proposals, activity log and the Safety page. Tests 1, 2 and 5 signed off.$t$),
('2026-11-28 12:02+10:30', $t$Phase 3a–3d: tasks, the Dump, Today with the frog, habits, repeats, the Plan screen, events, awake hours, the load check, nightly review and goals.$t$),
('2026-11-29 12:00+10:30', $t$Phase 3e: timers, learned estimates and quantities. Phase 3 complete; the phone 404 fixed.$t$),
('2026-11-29 12:01+10:30', $t$Phase 4, AI: voice dump and paste-in, Haiku, the AUD 20 spending cap and cost log, the +US$1 boost. Fixes from your live test (Sort it out, Looks right, Accept all).$t$),
('2026-11-30 12:00+10:30', $t$Section 1, Core & Look: the sci-fi and clean looks in dark and light, the day-blocks strip, and Settings.$t$),
('2026-11-30 12:01+10:30', $t$Section 2: nightly encrypted backups (R2), the weekly review and check-ins.$t$),
('2026-11-30 12:02+10:30', $t$Batch A: one-line Dump rows, tap-to-rank flag, category picker, the AI fills in what you say, drag to order.$t$),
('2026-11-30 12:03+10:30', $t$Batch B: the Habits tab with 4-week history, one tap box per habit, delete a habit, foldable Today.$t$),
('2026-11-30 12:04+10:30', $t$Batch C part 1: work blocks (shift, my work, hybrid), the roster and the Calendar tab.$t$),
('2026-11-30 12:05+10:30', $t$Batch C part 2: Google Calendar sync built against a pretend Google, habits done/not done, four looks, wheels. Tests 3 and 4 signed off.$t$),
('2026-11-30 12:06+10:30', $t$Batch D-0: the Dump stays put until Re-sort, Has a date, the ≈ estimate, picker fix, wheels everywhere.$t$),
('2026-11-30 12:07+10:30', $t$Batch D-1: quick tools on Dump items, Make this a habit, the Workout starter, folded edit fields.$t$),
('2026-11-30 12:08+10:30', $t$Batch D-2: every dated item on the Calendar, repeats in the date tool, iPad sizing.$t$),
('2026-12-01 12:00+10:30', $t$Batch E-0: backups cover the roster, the AI cap fails safe, "Couldn't load… nothing is lost", the database update strip, security headers.$t$),
('2026-12-02 12:00+10:30', $t$Batch F-0: a simple Invoices tab (business details and logo, clients, lines and GST, Save as PDF, an email draft).$t$),
('2026-12-02 12:01+10:30', $t$Batch F-1: invoicing, properly (client names, Open in Gmail/Outlook, saved services, Bill my shifts, paid date, tax-year view and CSV).$t$),
('2026-12-02 12:02+10:30', $t$Batch G-0: change your tasks by voice (a tick list of suggested changes, Apply, Undo all).$t$),
('2026-12-02 12:03+10:30', $t$Clean-up pass 1 and two safety fixes: shared helpers, one line-ending style, the restore check reads every row.$t$),
('2026-12-03 12:00+10:30', $t$Batch H-0: the section wheel, Food (meals, shopping list, pantry, recipes) and Workouts on Habits.$t$),
('2026-12-03 12:01+10:30', $t$Batch I-0: daily-use polish (custom repeats like every 47 days, the day ends at 3 am, bigger tap targets, Log out in Settings).$t$),
('2026-12-03 12:02+10:30', $t$Backups proven live and the Gate passed: first real backup, restore matched every table, all 7 tests signed off.$t$),
('2026-12-03 12:03+10:30', $t$Batch J-0: voice anywhere, part 1 (the 🎤 on every text box, Ask on every screen, App ideas).$t$),
('2026-12-06 12:00+10:30', $t$Batch K-0: the Dev tab and releases (test versions on the test database, the ship-it catch, RELEASES.md).$t$),
('2026-12-06 12:01+10:30', $t$Batch K-1: a cleaner Dev board (headings, Planned / In progress / Done / Parked, Build and batches, Saved ✓).$t$)
) as h(at, text)
where not exists (select 1 from public.app_ideas where screen = 'history');

-- Check: should say 27.
select count(*) as history_cards from public.app_ideas where screen = 'history';
