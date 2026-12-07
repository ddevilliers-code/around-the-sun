# Batch M-0 plan: "Ask can change things everywhere" (proposed 7 Dec 2026, waiting for Dave's OK)

Nothing here is built until Dave says OK in chat. Then it is built on a `dev/m0` branch, tested,
and goes live only after his "ship it".

## Goal, and how we'll know it works
Talk or type to **Ask** on any screen and have it change your own things, not just tasks:
"mark rice as low", "add milk to the list", "tick gym for yesterday", "move my 3 pm block to 4".
Every change shows first as a tick list (old → new); nothing changes until you tap Apply; **Undo all**
puts it back. Works when, as Test Alice, each example above becomes the right change and Undo
restores it.

## What's in it (ADD-LATER 76/77 "part 2", plus two small ones)
1. **Ask → Food:** pantry level (plenty/low/out), add or tick shopping-list items, log a meal.
2. **Ask → Habits and workouts:** tick or untick a habit for a day, log a workout.
3. **Ask → Calendar (inside the app only):** move, rename or delete *app* events and work blocks.
   Google Calendar stays untouched (not connected yet; it would need its own OK).
4. **Time zone setting** (ADD-LATER 54): Settings → Time zone, default Adelaide, so "today",
   reminders and the review follow it.
5. **Section wheel favourites** (ADD-LATER 75): 2–3 sections you pick, shown beside the button
   for one tap.

## Bigger version: extras Dave can add (each needs nothing from him but an OK)
6. **Cooking times and temperatures library** (ADD-LATER 75): meat, fish, staple carbs and
   vegetables, every figure with its source and date (Australian food-safety bodies first).
   Shown on recipes and searchable in Food. No AI guesses.
7. **"Rich in" tags for B1 and B12** (ADD-LATER 75): recipes and pantry items tagged from sourced
   figures (Australian Food Composition Database), plus a light "not much B1/B12 this week" note
   in the weekly review. Labelled with source; never invented.
8. **Automatic checks on GitHub** (ADD-LATER 51): every push runs the type check and the tests
   (against the TEST database only), so a broken change is caught before it reaches the live
   app. Free GitHub Actions minutes. Needs a TEST-only key stored as a GitHub secret: Dave adds
   it himself (I never type keys).
9. **Nightly backup moved to Vercel "Schedules"** (ADD-LATER 30), replacing the old Cron jobs
   Vercel is retiring, with a restore test re-run afterwards.
10. **Ask → Invoices:** "mark INV-0007 paid", "add a $200 part-payment from Acme" (tick list + undo;
    recording only, never sends or moves money).

Biggest sensible batch = 1–10. Rough size: about two of the earlier batches.

## ⚠ Needs Dave's explicit OK (new permissions)
- Item 10 lets the invoices agent record payments inside the app (no money moves).
- The **food**, **habits** and **calendar** agents each get new in-app actions (listed above),
  through the same safety gate, activity log and tick-list-first rule as task changes.
- Deleting a calendar item starts **unticked** and red, and uses the 90-day Recently deleted.
- No agent can change anything outside the app. No new vendors, no money actions.

## Files
- `src/lib/server/ai/` (Ask's change list per section), `src/lib/server/safety/registry.ts`
  (the new actions), `apply.ts` (apply + undo), `AskPanel.svelte` (tick list per section).
- `src/lib/server/food.ts`, `workouts.ts`, `habits.ts`, calendar server code (small helpers).
- Settings: time zone + wheel favourites. `SectionWheel.svelte`.
- Database `0030`: `profiles.time_zone` and `profiles.wheel_favourites` (adds only). Undo in comments.
- Tests: `tests/ask-everywhere.test.ts` (each section's changes, undo, Bob can't touch Alice's,
  planted instructions in pasted text ignored), plus time zone and favourites.

## Cost and risks
- AUD 0 new. Ask calls cost the same as now (small model), inside the AUD 20 cap.
- Risk: the AI picks the wrong item. Covered by the tick list (nothing happens until Apply) and Undo all.
- Undo: revert in Vercel; `0030` only adds two columns.

## Login (separate, as Dave asked: "tomorrow")
Proper login (Face ID passkeys, a separate PIN secret, your own email sender so emails aren't
limited to ~2 an hour) is ADD-LATER 85. Not in M-0.
