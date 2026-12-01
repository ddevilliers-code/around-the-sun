# Add later features

Dave's running list of changes noticed while using the app. Nothing here is planned or approved yet. Each item gets its own plan and Dave's OK before it's built.

**30 Nov 2026: everything below is now in SPEC.md v0.8**, placed in the "Near-term order" batches (A Dump and Plan polish, B Habits and Today, C Section 3 work blocks and calendar). The spec is the master copy, and this list is kept as history. New ideas go at the bottom as before.

## From the 3a live check (28 Nov 2026)

1. ✅ *Built in slice 3b.* **Delete button on the item itself.** Deleting shouldn't mean opening Edit first. (Undo stays.)
2. ✅ *Built in slice 3b.* **Repeating tasks.** Each task can repeat on a cycle: daily, weekly, fortnightly, monthly, quarterly, and similar.
3. ✅ *Built in slice 3c as the Plan screen.* **Today and Dump on one screen, side by side.**
   - Today is on the left and the Dump is on the right.
   - A small arrow on each Dump item bumps it across to Today, so you can see it move.
   - Note for planning: the spec has Today and Dump as separate screens, and its two-column layout is the nightly "plan tomorrow" screen. SPEC.md would need updating once Dave decides how these fit together.
4. ✅ *Built in Phase 4 (voice and paste).* **Voice dump inside the app.** Open the app, talk, and it becomes dump items (for example using Whisper or similar speech-to-text).
   - Note for planning: the weekly voice dump is already in the spec as part of Phase 4 (AI).
   - A speech-to-text service would be a new vendor with its own cost. It needs Dave's approval and has to fit the AUD 20/month API cap.
   - Discussed 28 Nov 2026: keep the dump inside the app (self-reliant, works for other users), not in the Claude chat app. Start with the phone's built-in dictation (free). Add a paid speech-to-text service only if that isn't good enough.
5. ✅ *Built: the weekly review lists possible duplicates (Section 2), and the Dump marks them with ≈ (batch D-0).* **Duplicate checker for the dump.**
   - When a Sunday dump brings up something already in the app, flag it as a duplicate or possible duplicate.
   - Once the dump is done, show a short "these look like duplicates" review that Dave and the app go through together.
   - Nothing is merged or deleted without Dave's OK.

## Voice note, 30 Nov 2026 (→ SPEC v0.8, batches A, B, C)

Captured from Dave's voice note. Not planned or approved yet; questions for Dave are at the end.

### A. Dump rows on the Plan screen
6. ✅ *Built in batch A.* **One line per item.** Order, left to right: ← bump · ⇅ reorder/sort · tick box · item text · then the icons (flag, sort, the rest). Icons sit to the right of the text. They only drop to a second line when the text is too long.
7. ✅ *Built in batch A.* **Tap the flag to rank, no dropdown.** Each tap cycles the rank and changes the colour: red time-sensitive → yellow important → green less important. The flag and the pulsing "needs sorting" icon sit right next to the text.

### B. Dump AI (voice, paste, typed)
8. ✅ *Built in batch A (voice and typed; never from a paste).* **Use what I say.** When the date, rank, category or time needed is in the dump ("clean the house tomorrow, should take 3 hours"), fill it in directly instead of leaving it as a guess. Manual editing stays.
9. ✅ *Built in batch A.* **Time estimates come from the dump.** The dump is the main place estimates get set.

### C. Categories
10. ✅ *Built in batch A (15 + 3 hidden, search, most used).* **More basic categories** (no subcategories for now). Current list: Work, Money, Health, Family, Friends & social, Home, Admin, Growth, Projects.

### D. Today screen
11. ✅ *Built in batch B.* **Habits move into the nightly review** as well.
12. ✅ *Built in batch B, then simplified to done / not done (item 20).* **Habit check-ins on one line.** Bare minimum / good / fully done becomes a single tap icon: 1 tap ✓, 2 taps ✓✓, 3 taps 👍. The time, untick and allowance details hide behind the pen.
13. ✅ *Built in batch B.* **Compact, collapsible habits section.** Habits sit in a grid of tap targets ("tick tick tick") with as little text as possible. The task list gets most of the space.
14. ✅ *Built in batch B.* **Every section collapsible**, for easier scrolling on a phone.
15. ✅ *Nothing needed.* Frog: keep as is (Dave likes it).

### E. Work blocks (Section 3: shifts)
16. ✅ *Built in batch C part 1.* **"Add work day" on the Plan screen.** For example: Wednesday 9–5, or "sit down and do X hours of work". It shows on Today like any block.
17. ✅ *Built in batch C part 1.* **Nest tasks inside a work block.** This works for all three work modes: employee shifts, self-employed work and hybrid. Related tasks sit inside the block.
18. Settings (work mode, fortnightly cycle, recent payday): revisit once work blocks exist.

### Dave's answers (30 Nov 2026, second voice note): these update items 6–18

**Dump rows and the day list**
- 6 (one line): on a **computer browser, everything stays on one line**. On a **phone**, the icons may drop underneath the text.
- 7 (flag): an unranked item shows a **grey outline flag**. Tapping it cycles through ranks, each a **filled flag**: red time-sensitive → yellow important → green less important. The rank part of the sort box can stay, but it follows the flag.
- The **pulsing sort icon only asks for the category** now; rank is the flag's job.
- **Drag-to-reorder handle on the day (left) side** of the Plan screen, to put the day's tasks in a rough order. The Dump doesn't need dragging; it has the sort menu.

**Categories (item 10)**
- More basic categories. Dave named fitness, food, self-care, partner, errands and family; also take ideas from the earlier suggestion list.
- The category picker gets a **search box**.
- The **most-used categories** show as quick buttons at the top (top 3–6, like favourites).

**Habits (items 11–13)**
- **Habits tab** of its own, between Plan and Goals. It's where you set up and organise habits, routines and anything recurring, and where you see your history grid.
- Habits **also show on Today** and in the **nightly review**, where you just tick them.
- **Tick levels:**
  - 1 tap = red, box ⅓ filled (bare minimum)
  - 2 taps = orange, ⅔ filled (good)
  - 3 taps = green, full (fully done)
- **Delete habits.** At the moment a habit can only be turned off. Deleting is permanent, so it asks to confirm first.
- Before planning, check how other habit apps do compact grids and history.

**Work blocks (items 16–17)**
- Nesting tasks is **optional**. It's for remembering specific things to do at work.
- **Time:** a block counts **only its own time**. Tasks nested inside add nothing extra to the day.
- **Ticking off a block** while some nested tasks are unticked sends those tasks **back to the Dump** to be reviewed again.
- **Plan ahead:**
  - a **month calendar** (calendar section) to roster shifts, move them, and delete them
  - shifts can **repeat**, and a single day can be deleted when it's no longer worked
  - rostered shifts appear on Tomorrow and Today automatically
- **Pay estimate from hours:** not needed for now, since bank data is planned. Revisit only if needed.

## Voice note, 30 Nov 2026 (later, not in batch B)

19. ✅ *Built: wheels for times (batch C part 2) and for every other dropdown (batch D-0).* **Carousel ("wheel") pickers instead of dropdowns**, like the iPhone alarm clock. This covers all of the app's dropdowns, and especially "time needed" as an hours + minutes wheel. Best on the phone. Not planned yet; it gets its own plan when Dave picks it up.

20. ✅ *Built in batch C part 2.* **Habits back to plain done / not done** (Dave, 30 Nov 2026, after batch B). Drop the ⅓ and ⅔ levels: the square just fills in the app's accent colour when done. Half-done levels complicate things. Not planned yet; it gets its own plan.

## Voice note, 30 Nov 2026 (Settings and Habits tab look)

**Moved into batch C part 2 (30 Nov 2026), at Dave's request:** items 19 (wheel pickers for times; other dropdowns left for later), 20 and 23 (habits done / not done), 21 and 24 (folding sections), 22 (four look choices). Item 25 needed nothing.

21. ✅ *Built in batch C part 2.* **Settings: every section collapsible.** The settings screen is a long scroll, so each section folds up, like the Today sections.
22. ✅ *Built in batch C part 2.* **Look setting: four plain choices.** Clean dark, clean light, sci-fi dark, sci-fi light. **Remove "follow my phone"**, since Dave finds it pointless.
23. ✅ *Built in batch C part 2.* **Habits on or off only.** Same as item 20: a habit is done or not done, with no part-done levels.
24. ✅ *Built in batch C part 2.* **Habits tab: every section collapsible.** Your habits, starter habits and add your own each fold up.
25. ✅ *Nothing needed.* Today screen: looks good so far (Dave, 30 Nov 2026). No changes asked for.
26. ✅ *Built in batch D-0.* **Flag taps don't reorder the Dump straight away.** Tapping a flag changes its colour, but the item stays where it is. A new **"re-sort" icon in the Dump toolbar** (for example a circular-arrows icon, label "Re-sort") puts everything back in order when Dave taps it.
27. ✅ *Fixed in batch D-0.* **Bug: the category picker won't confirm the category that's already chosen.** If the sort icon's picker already shows Family (for example as the AI's suggestion), tapping Family does nothing. Dave has to pick another category, reopen the picker, then tap Family again. Tapping the already-chosen category should save it.
28. ✅ *Built in batch D-0 (dated = has a due date).* **Calendar mark on dated items, and they stop rising to the top.** Items already pinned to a day on the calendar get a small calendar-tick icon next to them in the Dump. When Dave plans tomorrow from the Dump, a dated item marked important or time-sensitive shouldn't float to the top, since it already has its day. Instead, dated items sit in their own group, for example "Has a calendar date", apart from the ranked list.
29. **Bank feed: Bank Sync instead of Basiq** (Dave, 30 Nov 2026). Dave isn't using Basiq any more; the bank feed is likely to come from Bank Sync, a paid service that does what we need. SPEC.md still says Basiq + CSV and isn't changed yet. Before the money batch: confirm the exact service, check its price, what access it asks for and how consent and revoking work, and get Dave's OK. It's a new paid vendor, so it needs its own approval and has to fit the cost rules. CSV import stays as the free fallback.
30. **Move the nightly backup from Vercel "Cron jobs" to "Schedules"** (30 Nov 2026). Vercel shows a notice that Cron jobs are being replaced by Schedules. The existing cron job is still Active and runs nightly, so this isn't urgent. It changes how the backup is started, so it needs a short plan and Dave's OK; check Vercel's migration guide then.
31. **Finish guardrail test 6 (backups)** (Dave, 30 Nov 2026: do this tomorrow). Where it stands:
    - The cron job is Active (4pm UTC), but it has never run ("Invocations: —"), and pressing Vercel's Run did nothing.
    - The app's Settings → Backups still says "Backups aren't set up yet".
    - `CRON_SECRET` is a protected value in Vercel and can't be revealed.
    - **Found 1 Dec 2026:** the backup leaves out the work-block tables (and the Google ones). A restore with a task tucked into a block would fail. Fix that first, with its own short plan (HANDOFF.md §3.1).
    - Next steps:
      1. Check Settings → Backups after tonight's automatic run.
      2. If it still hasn't run, make a new `CRON_SECRET` (made in the Terminal and copied to the clipboard, never pasted in chat), save it in Vercel, and redeploy.
      3. Start the backup from the Terminal with the PowerShell command that asks for the app address and the secret. Read the STATUS (200 / 401 / 503 / 500) and the message.
      4. Fix whatever that shows, do the test restore, and get Dave's sign-off. That's the 7th test, then the Gate.

## Voice note, 30 Nov 2026 (habits and quick tools): built in batch D-1

32. ✅ *Built in batch D-1.* **Quick tools on every Dump item:** flag (rank), category, calendar (date), and a new clock (time needed, shown on the icon), each saving straight away. The **pen opens the full edit** with every field.
33. ✅ *Built in batch D-1.* **"Make this a habit"** in the edit box (Dump, Today, and the nightly review leftovers via a new Edit button): pick the routine, every day or specific days, and the time allowance. The task leaves the Dump, with Undo.
34. ✅ *Built in batch D-1.* **Workout starter habit:** Fitness, 90 min, Monday to Friday. Any habit can be set to specific days with the pen on the Habits tab.
35. ✅ *Built in batch D-1.* **Tidier edit boxes:**
    - every wheel sits folded under a one-line summary until tapped
    - wheels show two choices above and below
    - category is a dropdown again in edit boxes (the Dump's quick picker keeps search and most used)

## Voice note, 30 Nov 2026 (calendar and iPad): built in batch D-2

36. ✅ *Built in batch D-2.* **Every dated item shows on the Calendar tab:**
    - tasks due that day, and tasks planned for that day, show on the Calendar tab straight away
    - repeating items show faint ↻ marks on their coming dates
    - tap a day to tick or edit them
    - "+ Task" adds an item already dated for that day
37. ✅ *Built in batch D-2.* **Repeats next to the date:** the 📅 quick tool sets the date and the repeat together (daily, weekly, fortnightly, monthly, quarterly, yearly, or specific days).
38. ✅ *Built in batch D-2.* **iPad Pro 12.9" (Chrome) sizing:**
    - wider screens
    - nightly review in two columns
    - Today in two columns in landscape
    - bigger tap targets from 900px wide
    - taller calendar cells
    - centred tabs
