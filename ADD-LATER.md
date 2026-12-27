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
30. ✅ *Already in place (checked 10 Dec 2026, batch N-3): `vercel.json` uses `schedules` for the nightly backup.* **Move the nightly backup from Vercel "Cron jobs" to "Schedules"** (30 Nov 2026). Vercel shows a notice that Cron jobs are being replaced by Schedules. The existing cron job is still Active and runs nightly, so this isn't urgent. It changes how the backup is started, so it needs a short plan and Dave's OK; check Vercel's migration guide then.
31. ✅ *Done 3 Dec 2026: real run OK and restore matched (see HANDOFF §1); signed off by Dave 3 Dec 2026; the Gate is passed.* **Finish guardrail test 6 (backups)** *(1 Dec 2026: the missing-tables gap is fixed in batch E-0; the real run, the restore test and the sign-off are still to do)* (Dave, 30 Nov 2026: do this tomorrow). Where it stands:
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

## Voice note, 1 Dec 2026 (custom repeats)

39. ✅ *Built in batch I-0 (Custom…: every N days/weeks/months, after I tick it or on a fixed schedule).* **Custom repeats: "every N days / weeks / months", counted from when I tick it.** Example: Dave's script (prescription) has to be picked up every 47 days *after the last pick-up*. Today's repeats are fixed steps on a fixed schedule (daily, weekly, fortnightly, monthly, quarterly, yearly, specific weekdays), and there's no "every 47 days".
    - **Two kinds of repeat**, the way most task apps do it (Todoist "every" vs "every!", Things "after completion"):
      - **On a schedule:** every 47 days from the start date, whenever it's ticked.
      - **After I tick it:** the next one is due 47 days after the day it was actually done. A late pick-up pushes the next one later. This is the one Dave described.
    - The repeat wheel in the 📅 quick tool gets a **"Custom…"** choice: a number wheel (1 to 365) and a unit wheel (days, weeks, months), plus the "on a schedule / after I tick it" choice.
    - The Calendar's faint ↻ marks show the expected next dates. For "after I tick it" they're only a guess until it's ticked.
    - Needs a database change (a new repeat kind plus the number), so it gets its own plan.
    - **Questions for Dave before planning:**
      1. Should "after I tick it" be the default for custom repeats, or should you pick each time?
      2. For things like the script: do you want it to show up a few days *early* (for example 5 days before it's due, so there's time to get it filled), and how many days?

## Found in the full review, 1 Dec 2026 (questions first)

From `REVIEW-2026-12-01.md`, which has the details and sources for each item. **Nothing here is approved.** Each item has questions for Dave; once he's answered, the ones he wants go into a batch with its own plan.

**The big decision**

40. **Just you, or other people one day?** (review §6) This changes the bank service, Gmail, the hosting plan and the privacy work. Sign-ups are off now, and everything is fine for one person.
    - **Q:** Is Around the Sun only for you, for a few friends for free, or something you might sell one day?
    - **Dave (1 Dec 2026): "Others too, maybe."** Not decided, and nothing gets paid for yet. What it means for planning:
      - Keep building on the free plans while it's only Dave, with sign-ups switched off.
      - Avoid dead ends: build each connection so it can be swapped later. For example, the bank feed takes "sources" (CSV and BankSync for Dave now, an accredited provider for other people later).
      - Lay privacy groundwork early, while it's cheap: "Download my data" (item 52), "Delete my account", and keeping health data (mood, sleep, weight, medication) easy to find and remove.
      - **Before anyone else gets an account** (a second "gate"):
        - a privacy policy and terms
        - advice on health information
        - Google verification if Gmail is in
        - a bank provider that allows other people's accounts
        - a sign-up flow and a support email
        - paid plans if it's ever charged for

**Safety and reliability (review §3)**

41. **Backup: a fallback scheduler.** If Vercel's free cron still won't run the nightly backup by itself, start it from Supabase's built-in scheduler (`pg_cron`, free) instead. The same scheduler could later send reminders (item 60). It's a new moving part, so it gets its own plan with the backup fix (item 31).
    - **Q:** If tonight's run fails again, OK to plan this?
42. ✅ *Built in batch E-0 (1 Dec 2026).* **The AI spending cap fails safe** (guardrail). If the app can't read this month's AI spending, it currently counts it as $0 and lets the call through, and a cost that fails to save is never counted. Fix: "can't read it" = "cap reached", plus a test. Anthropic's US$13 limit still catches it today.
    - **Q:** OK to fix this together with the backup work (both are guardrails)?
    - **Dave (1 Dec 2026): "Yes, add them."** Goes into the next build batch, with the backup fix (item 31). It's guardrail work: plan on Opus, record it in `GUARDRAILS.md` (test 3), and get Dave's sign-off.
43. ✅ *Built in batch E-0 (1 Dec 2026).* **"Couldn't load" instead of empty lists, plus a database update check.** A failed read shows a calm "Couldn't load your tasks. Nothing is lost." line, not an empty list. And the app checks whether the database has had every update run. If not, it shows: "Database update 0018 hasn't been run yet." This stops a repeat of the 30 Nov empty-Dump scare.
    - **Q:** Should the "update not run" banner show only in Settings, or across the top of every screen?
    - **Dave (1 Dec 2026): "Yes, add them."** Goes into the next build batch, with the backup fix. The banner question gets settled in that plan. Suggestion: across the top of every screen, since it only ever shows when something's wrong. The update check itself needs a small database update (0018).
44. ✅ *Built in batch E-0 (1 Dec 2026).* **Security settings on the live site:**
    - don't allow the app inside other websites (stops clickjacking)
    - a content security policy
    - lock the login cookie away from page scripts
    - standard safety headers, with the microphone allowed for voice dump

    It's invisible in use.
    - **Q:** OK to add in the next small batch?
    - **Dave (1 Dec 2026): "Yes, add them."** Goes into the next build batch, with the backup fix. Test that voice dump (microphone), login, fonts and the Google sign-in still work with the new settings.
45. ✅ *Built in batch E-0 (1 Dec 2026).* **"Update ready: tap to refresh."** One quiet line when a new version is out, so you don't have to fully close the app after a push.
    - **Q:** Top of the screen, or a dot on Settings?
    - **Dave (1 Dec 2026): "Yes, add them."** Goes into the next build batch, with the backup fix. Where the line sits gets settled in that plan. Suggestion: one quiet line at the top of the screen.
46. ✅ *Built in batch I-0.* **A friendly error page** in the app's look, with "Try again" and "Go to Today", instead of the plain default page.
    - **Q:** Any wording you'd like?
47. ✅ *(a) built in batch L-0 (6 Dec 2026); (b) still later.* **Offline:**
    - **(a)** a calm "You're offline, nothing is lost" page
    - **(b)** bigger: type or speak into the Dump while offline, and it saves once you're back online
    - **Q:** Just (a), or (b) as well? How often are you somewhere without signal?
48. ✅ *Built in batch I-0 (default 3 am, Settings → Awake hours).* **"My day ends at" setting.** Right now the day flips at midnight. A review after 12 am plans the wrong "tomorrow", and a habit ticked at 12:30 am counts for the new day.
    - **Q:** Do you do the nightly review after midnight sometimes? What time should your day end: 3 am, or your usual sleep time?
49. ✅ *Built in batch I-0.* **Bigger header links, and Log out moved into Settings.** Settings, Safety and Log out are tiny (about 11 px) and Log out is one tap. Getting back in on the iPhone is fiddly, because the login email opens in Safari, not the app. Move Log out to the bottom of Settings with one "Log out?" check.
    - **Q:** OK to move it?
50. ✅ *Built in batch L-0 (6 Dec 2026): 12 px minimum everywhere. The orange text already used a darker text-only colour (5.4–6.1:1), so no change was needed there.* **Easier-to-read text.**
    - About 47 places use 9.6–11 px text.
    - In the two light looks, orange *text* is too faint: 3.6:1 in Clean light and 3.8:1 in Sci-fi light, where the standard is 4.5:1. A slightly darker orange for text only (`#C2410C` / `#A85400`) fixes it. Glows and icons stay bright.
    - **Q:** A minimum of 12 px everywhere, or a Text size setting (Normal / Large)? OK to darken the orange text in the light looks?
51. **Automatic checks on GitHub.** The type check and tests run on every push, so a broken push gets flagged before Vercel deploys it.
    - **Q:** Include the database tests? They need the test project's secret key stored in GitHub. Or only the tests that don't need the database?
52. ✅ *Built in batch L-1 (7 Dec 2026): Settings → Backups → Download my data, one CSV per area. "Delete my account" still later (second gate).* **"Download my data"** in Settings: your tasks, habits, goals, check-ins and so on, as a file you can open in Excel or Google Sheets. If other people use the app, it also needs "Delete my account".
    - **Q:** Want it? One file, or one sheet per area?
53. ✅ *Built in batch L-2 (7 Dec 2026): Dave chose 90 days; tasks and calendar events, Settings → Recently deleted with Restore; removed for good only after a checked backup.* **"Recently deleted".** Deleted items are kept forever now (for Undo). Like iPhone Photos: empty them for good after 30 days.
    - **Q:** Want that? How many days?
54. ✅ *Already built in batch M-0: Settings → Awake hours → My time zone.* **Time zone setting.** It's fixed to Adelaide now.
    - **Q:** Do you travel interstate or overseas enough to need it?
55. ✅ *Built in batch L-1 (7 Dec 2026): in the first weekly review of each month.* **Monthly maintenance checklist.** `CLAUDE.md` asks for a monthly check of costs, connected accounts, backups and updates. Show a short checklist in the weekly review on the first Sunday of each month.
    - **Q:** Want it?

**Money, bank and business (review §5.1–5.2)**

56. **Bank feed choice** (follows item 29). BankSync (banksync.io), from its own pages on 1 Dec 2026:
    - read-only, through the government's Open Banking (CDR), via Fiskil (an accredited provider)
    - consent on your bank's own screen, up to 12 months, withdraw any time
    - 2 years of history, daily sync on the Standard plan
    - **about A$10 a month** for the cheapest plan with API access. The pricing page says US$6–7, so check at checkout. 14-day trial.
    - **for your own accounts only**

    The app would use a key that can only read bank data. CSV import stays free.
    - **Q:** Start with BankSync, or with free CSV import and add BankSync later if typing it in gets old?
    - **Dave (1 Dec 2026): "BankSync now."** BankSync is the bank feed from the start of the money section, with CSV import kept as the free backup. This replaces Basiq; `SPEC.md` gets updated when the money batch is planned. **For that plan:**
      - **When to sign up:** not yet. BankSync's 14-day trial starts at sign-up, and real bank data can only connect after the Gate (all 7 safety tests signed off). So Dave signs up once the bank part is built and tested. He enters his own card on BankSync's site; Claude never handles payment details.
      - **Building it:** tested with a pretend BankSync and made-up transactions (like the pretend Google). No real bank data during development.
      - **The key:** a BankSync API key with read-bank-data permission only (`banks:read`). It's stored only in Vercel's encrypted settings, never in code or chat. It can be revoked any time in BankSync, and "Disconnect bank" in Settings needs 2 OKs.
      - **The money agent:** it can only read. It has no action that moves money (AUD 0 autonomous spending). Transaction text is untrusted data, so there are planted-instruction tests, as with email. The pause switch stops bank syncs.
      - **Built as a swappable source** (CSV now, BankSync now, an accredited provider later if other people join; item 40).
      - **Backups:** the new money tables go into the nightly backup.
      - **Cost:** about A$10 a month on top of the app's other costs, checked at sign-up and in the monthly cost check.
      - **First step of the money plan:** Dave's old budget spreadsheet (business and personal).
57. **✅ (a)–(e) built in batch D-1, 10 Dec 2026; (f) is budget lines following your spreadsheet.** **Budget features** that good budget apps have:
    - **(a)** transfers between your own accounts aren't counted as spending
    - **(b)** split one transaction across categories
    - **(c)** rules ("Woolworths → Food")
    - **(d)** spot regular bills and offer to add them (never without your OK)
    - **(e)** a "safe to spend until payday" number
    - **(f)** "every dollar gets a job" budgeting, or simple buckets

    Money is always stored as whole cents (a build rule, not a question).
    - **Q:** Which of (a) to (e) do you want? For (f), your spreadsheet will help decide.
58. ✅ *(a) and (c) built in batch L-2 (7 Dec 2026), from your invoices: set-aside % and who owes me. Not registered for GST (Dave, 7 Dec), so no BAS dates. (d)–(f) wait for the money batch.* **Business extras** (tracking features, not tax advice):
    - **(a)** tax and GST set-aside: how much of each business payment to put aside, at a percentage you set. The app never moves money.
    - **(b)** BAS due dates on the Calendar
    - **(c)** who owes me (unpaid Xero invoices)
    - **(d)** receipt photos on transactions (the ATO generally wants records kept 5 years)
    - **(e)** a car trip logbook
    - **(f)** a business/personal tag on transactions
    - **Q:** Which ones? Are you registered for GST? Do you drive for work (support work or the business)?

**Other modules (review §5.3–5.7)**

59. **Gmail.**
    - **Just you:** reading and changing Gmail works with an "unverified app" warning.
    - **Other people:** it needs Google verification plus a yearly security assessment.
    - **Unsubscribe:** only through the email's official one-click unsubscribe, never links inside the email.
    - **Q:** Which accounts first? Is "read, archive, turn into a Dump item" enough to start, with reply and send later?
60. **Reminders** (the only notifications allowed). On iPhone, notifications only work in the installed app and only after you allow them. Vercel's free plan can't send on-time reminders (once a day, up to an hour late). Two options:
    - **(a)** let the Google Calendar app do the alerts for events the app writes into its own "Around the Sun" calendar (no new parts)
    - **(b)** the app's own notifications, using Supabase's scheduler
    - **Q:** (a) or (b)?
61. **Food: trusted sources.**
    - Nutrition from the Australian Food Composition Database (FSANZ) and Open Food Facts.
    - Daily intakes (your B1 and B12) from the official Nutrient Reference Values.
    - Recipe clipping reads the recipe block most websites already include (no AI cost).
    - **Q:** Do you want barcode scanning for the pantry or shopping list?
62. **Workouts.** A web app can't read Apple Health. Whether Grow State has a public API is unknown.
    - **Q:** Is the Workout tick (already built) plus a simple "log weights" box enough for now?
    - **Answer (Dave, 7 Dec 2026):** no workout log. Grow State (his mate Henry's app, with its own dashboard), and later Henry's backend Grow State PT, does the workout details. Around the Sun only marks the workout as done. The workout itself is better as a **repeating task**, not a habit (batch L-2 adds "Make it a repeating task" on Habits). **Maybe later:** a workout builder that uses the Grow State CSV template.
63. **Login: passkeys or a second step, sooner.** "Log in with Face ID" (passkeys) would also fix the phone login hassle. An authenticator-app second step is free on Supabase.
    - **Q:** Is logging in on the phone a pain? Move this up the list?

**Ideas from other ADHD and planner apps (review §7)**

64. ✅ *Built in batch L-1 (7 Dec 2026): (a) to (f). (g) still needs a security decision.* **ADHD idea pack.** Pick any, or none:
    - **(a)** "Break it down": AI splits a big task into small steps (small cost, inside the cap)
    - **(b)** energy tags (low/high) matched to your check-in energy
    - **(c)** focus mode: one task and its timer, nothing else
    - **(d)** a "waiting on someone" status
    - **(e)** a Someday list, plus "still want this?" for Dump items untouched for 60 days
    - **(f)** a small celebration when the frog is done
    - **(g)** "Hey Siri, dump…" through an iPhone Shortcut (needs a personal key: a security decision)
    - **Q:** Which ones, if any?

**From looking at the screens (review §4)**

65. ✅ *Built in batch I-0 (under 600px).* **Plan screen on a phone: one side at a time.** On a phone the two columns are squeezed: titles wrap over two or three lines, and each day task has six small buttons over two rows. Many apps show a **"Day | Dump"** switch on phones and keep both side by side on iPad and computer. The ← bump would still work (the item moves across and the count updates).
    - **Q:** Do you plan on the phone much, or mostly on the iPad? Want the switch on phones?
66. ✅ *Built in batch I-0 (under 600px).* **Calendar month on a phone: dots, not cut-off words.** Phone cells show "Suppo…", "Websi…". Show coloured dots or bars in the month on a phone, with the words in the day list below (already there), and keep the words on iPad.
    - **Q:** Dots or thin coloured bars?
67. ✅ *Built in batch L-0 (6 Dec 2026): the bug, (a) and (b).* **Weekly review tidy:**
    - **(bug)** hidden categories (Pets, Car & transport, Travel) still show in the balance list
    - **(a)** rate only the categories you used that week, with the rest folded (18 ratings every Sunday is a lot of taps)
    - **(b)** plainer bar labels ("0 min · 1 done" instead of "– · 1")
    - **Q:** OK to fix the bug? Want (a) and (b)?
68. ✅ *Built in batch L-0 (6 Dec 2026): "Pause everything" moved to the end (it stays at the top while paused), switches, folded.* **Settings tidy:**
    - **(a)** move "Pause everything" away from the Look buttons, or add space (a tap after the page moved once paused Test Alice)
    - **(b)** quiet on/off switches for categories, like the starter habits, instead of 15 bright "Shown" buttons
    - **(c)** sections folded by default
    - **Q:** All three?
69. ✅ *Built in batch I-0 (at least 32px on a phone).* **Bigger tap targets for the most-used controls:** the tick box (21–22 px), the red × that deletes an event (17 px), and the fold headers (17 px tall). The guideline is at least 24 px; Apple recommends 44.
    - **Q:** OK to make them bigger, even if rows get a little taller?
70. ✅ *Built in batch I-0.* **Safety page: fold away the practice actions.** The Phase 2 test buttons (Say hello, Pretend change, Pretend delete) still show. They can fold under "Practice (for testing)".
    - **Q:** Fold them away, or remove them from the real app altogether?
71. ✅ *Built in batch I-0 (shows "on · yours" and switches yours; never makes a second).* **Starter habits notice your own habits.** If you've already made a habit called "Workout" yourself, the starter "Workout" still shows as off, and switching it on makes a second one. It should show as already on, or warn first. (The demo data for Test Alice has the same gap.)
    - **Q:** Show it as on, or just warn?
72. **Invoices: send from the app, and move into Business finances** (Dave, 2 Dec 2026, from batch F-0).
    - Batch F-0 built a simple Invoices tab: branding, clients, lines, Save as PDF, and an email *draft* that opens your own mail app.
    - Later: send the invoice (with the PDF attached) straight from the app. Needs an email service or the Gmail connection, so it comes **after the Gate**, as a proposal you confirm each time (CLAUDE.md §3).
    - Later: the Invoices tab moves inside "Business finances" with the money batch, and "who owes me" (58c) can use these invoices instead of Xero.
    - Maybe: pull hours from your work blocks onto an invoice; a PDF made by the app itself (needs a small add-on, your OK first); reminders for overdue invoices.
    - **Q:** Which of these first, when the money batch comes?

73. ✅ *Built in batch L-1 (7 Dec 2026): PayID line and part-payments. The rest of §5 still later.* **Invoices: PayID and part-payments** (Dave, 2 Dec 2026, left out of batch F-1).
    - **PayID:** an optional PayID field printed on invoices with "Reference: INV-0007". Dave will set up a business PayID first, then ask.
    - **Part-payments:** record several payments against one invoice and show the balance still owing.
    - The rest of `INVOICING-PLAN.md` §5 (send from the app, sharing the PDF directly, pay-now links, "client opened it", reminders, bank matching, quotes / credit notes / recurring) still needs Dave's OK, a vendor decision, or the Gate.

74. ✅ *Built in batch G-0 ("Change my tasks").* **Voice edits to existing tasks** (Dave, 2 Dec 2026). Today the voice/typed dump can only **add** new items; the AI never sees the tasks already in the Dump, so it can't change them.
    - Wanted: talk through the Dump ("the gutters one is for home, urgent, by Friday; the dentist one can wait") and have the AI change **existing** tasks: category, rank, due date, estimate, title, maybe done or delete.
    - Proposed shape (needs a plan and Dave's OK): the AI gets the open tasks' titles (and current fields), returns a list of **suggested changes**, shown as a review list (old → new) with ticks; nothing changes until you tap Apply. Deleting stays the undoable kind. Every change goes in the activity log.
    - Cost: each run sends your task list to Claude as well as the voice note, so it costs more per run than a plain dump; it stays inside the AUD 20 monthly cap and the meter.

75. **Food and workouts, next steps** (from batch H-0, 3 Dec 2026). Not built yet:
    - a **sourced starter library** of basic cooking times and temperatures (any meat incl. fish, staple carbs, vegetables), with each figure cited (e.g. the Australian Food Composition Database)
    - **"rich in" micronutrient tags** and a light "lacking" flag (Dave watches B1 and B12): needs sourced figures
    - ✅ *(L-1)* **plan next week's meals** from recipes, putting their ingredients on the list
    - **Grow State** for weights and progress, after the Gate (Dave, 7 Dec 2026: no log here; see 62)
    - **Section wheel:** if two taps feels slow, add a swipe on the button or 2–3 favourites beside it


## Voice note, 3 Dec 2026 (voice anywhere)

76. *Part 1 built in batch J-0 (3 Dec 2026): the 🎤 on every text box (tidies your words or answers) and Ask on every screen (answers, things to do into the Dump, app ideas). **Part 2 (J-1) to come:** changing things in any section from Ask, as a tick list with Undo all, one section at a time, each with new permissions for Dave to approve.* **Voice anywhere, linked to the AI** (Dave, 3 Dec 2026). A dictate button on every text box in the app (and in Settings), so anything can be voice-noted. Everything said goes to the AI, which decides what to do with it:
    - **Plain words fill the box as said:** in the pantry, "tomatoes" just adds tomatoes.
    - **A question or request gets an answer:** "I wonder what kind of tomato would be ideal for this" fills the box with the AI's answer instead of the words.
    - **Change anything, from anywhere:** Dave wants it to be able to "edit the whole program", meaning change things anywhere in the app, not only the box it was said into.
    - **Needs its own plan and Dave's OK.** Questions for the plan:
      - Every change outside the box goes through the usual propose → confirm step, with each area's own agent (CLAUDE.md §2–3). It can't widen any agent's permissions.
      - AI answers are labelled as estimates with sources where figures are given (§8).
      - Cost: every dictation becomes an AI call (small model, logged per feature), inside the AUD 20 cap. Is a "just type what I said" choice needed for when the cap is reached or the app is paused?
      - Speech-to-text: the device's own dictation (free, as the voice dump uses now) or a paid service?
      - Building on batch G-0 ("Change my tasks") and the voice dump.

## Parked, 4 Dec 2026 (Dave: "put it in the background for now")

77. ✅ *Tasks part built in batch L-2 (7 Dec 2026): Ask → "Find these in my tasks" → tick → Apply → Undo all, with the dump agent's existing permissions. Other sections still need their own OK.* **Voice anywhere, part 2 (J-1).** Changing things in any section from Ask ("move the dentist to Friday", "mark rice as low"), shown as a tick list with Undo all, one section at a time, each with new permissions for Dave to approve. Part 1 is live (batch J-0).
78. *Batch S-1 (17 Dec 2026) got the sync ready for the real account; Dave's Google set-up and the live check are the last step.* **Connect Dave's real Google Calendar.** The Gate is passed (3 Dec 2026) and the code is built (batch C part 2). Needs Dave's Google Cloud setup first (HANDOFF §2 item 3).
79. **✅ Built 10 Dec 2026 (batch D-1, waiting for "ship it").** **The money section (batch D).** First ask Dave for his old budget spreadsheet (business and personal); bank feed through BankSync, signed up only now the Gate is passed, built against a pretend BankSync first (HANDOFF §2 item 4, ADD-LATER 56).


## Save buttons and the food scale, 4 Dec 2026 (Dave)

80. ✅ *(a), (b), (c) and (e) built or checked in batch L-0 (6 Dec 2026): "Saved ✓" beside the button, the 🎤 inside its box, 0020–0022 confirmed on the real database, tests/saves.test.ts. (d) the slider still needs your iPhone.* **Save buttons "don't work": find out why and fix it** (Dave, 4 Dec 2026). Dave: "none of the save buttons work … when I change my meals for the day and I press save on what kind of meal it was, healthy or unhealthy, it just doesn't work." He wants every Save, Add and Accept button tested. **Checked on 4 Dec on a separate copy of the live version (J-0), as Test Alice with test data only:**
    - **The saves themselves work.** Tapping Healthy on a meal, moving the meal slider and pressing Save (75 → 34), and Settings → Food likes → Save all reached the database and were still there after a reload.
    - **(a) Settings: you can't see that it saved.** The "…saved." note only appears at the very top of the page. On a phone, scrolled down to Food likes, it was about 1,760 px above the screen. The boxes keep what you typed, so nothing on screen changes at all. This is the same for every Save on Settings (awake hours, day ends at, work and pay, food likes, AI cap). The nightly review also shows its note only at the top, so a meal Save there may look the same on a phone (on an iPad the note was in view).
      - **Fix idea:** show "Saved ✓" at the button you pressed (or a small note at the bottom of the screen) for a few seconds. Errors would show there too.
    - **(b) The 🎤 covers the meal Save on an iPad.** With the cursor in a meal's note box, the 🎤 sits over the left half of Save (at iPad width it read "🎤ve"), so a tap there starts voice instead of saving. The nightly review has the same problem.
      - At iPad width the 🎤 also covers the next box or button on Food (shopping Amount and aisle, pantry aisle, recipe fields), on Plan (the shift's "Ends 10:00 ▸") and on Invoices (unit, "Download spreadsheet (CSV)").
      - On a phone the meal Save sits on its own line, so it isn't covered there.
      - **Fix idea:** keep the 🎤 inside the right end of the box, never on top of another control.
    - **(c) To check on the real app: database update `0022`.** Nobody has confirmed it was run on the real database (HANDOFF).
      - If it wasn't, Settings can't read any of your settings (one missing column stops the whole read), so it shows the defaults again after every save. "Day ends at" can't save at all, and task lists may say "Couldn't load".
      - The red strip won't warn about this, because `0023` (which was run) sets the version number to 23 anyway.
      - **Check (only reads, changes nothing):** Supabase → around-the-sun (real) → SQL Editor, run the query below. Any `false` means that update is missing.
      - `0020`, `0021` and `0022` are all safe to run again. After running a missing one, run `0023` again so the version number is back to 23.
      - **Fix idea:** make the version check notice a skipped update, not just the last number.

      ```sql
      select
        to_regclass('public.services') is not null as "0020 run",
        to_regclass('public.meals') is not null as "0021 run",
        exists (select 1 from information_schema.columns
                where table_schema = 'public' and table_name = 'profiles'
                  and column_name = 'day_ends_at') as "0022 run";
      ```
    - **(d) Not tested yet (needs Dave's iPhone): the slider.** On some phones, tapping along a slider's line doesn't move it; only dragging the round handle does. If so, Save keeps the old score. The fix would be a bigger handle, or tap-to-move.
    - **(e) An automatic test that presses every Save:** go through each screen as Test Alice, press every Save, Add and Accept, reload, and check that the change stuck and that "Saved" showed where you were looking. That stops this slipping back. Checked by hand so far: the meals and Settings → Food likes. The other Settings saves use the same code as Food likes.
    - **Q:** Which device did it fail on (phone or iPad), and what did you see after pressing Save: no change at all, a message, or the old value coming back later?
    - **Q:** For (a): "Saved ✓" on the button, or a note at the bottom of the screen?
81. ✅ *Replaced by Dave's Dev card (7 Dec 2026) and built in batch L-1: four grades, 0–24 Junk food, 25–49 Not healthy, 50–74 Healthy, 75–100 Very healthy; taps 12/37/62/87.* **Food: three levels instead of two** (Dave, 4 Dec 2026). The meal slider stays 0–100, with three bands instead of one line at 50:
    - **under 50: Unhealthy**
    - **50 to 79: Balanced**
    - **80 to 100: Healthy**
    - This means three tap buttons instead of two (Healthy, Balanced, Unhealthy) and three colours on the slider label and the 7-day bars. The nightly review would count three kinds too.
    - Meals already logged keep their numbers and just get the new name: a 75 that says "Healthy" now would say "Balanced".
    - **Q:** Is exactly 80 Healthy and exactly 50 Balanced (as above)?
    - **Q:** Where should each tap button start? Suggestion: Healthy 90, Balanced 65, Unhealthy 30.
    - **Q:** "Unhealthy", or keep the softer "Not so healthy"?

## From the full scan, 6 Dec 2026 (Dave: "whack them into the dev tab"; also on the Dev board)

82. ✅ *Built in batch L-0 (6 Dec 2026): `0026` keeps a list of updates run, and the strip names a skipped one.* **The "database is behind" warning can miss a skipped update.** The red strip only checks the latest update number, so if `0022` was never run on the real database (and `0023` was), nothing warns. Fix idea: have the version check notice a skipped update, not just the last number (see 80 c, which also has the read-only query to confirm `0020`–`0022` on the real database).
83. ✅ *Built in batch L-0 (6 Dec 2026): a wheel only changes after you touch, click or use keys on it; a mouse or trackpad scroll over it moves the page.* **Scroll wheels can move by accident** (bug to confirm). In Settings, scrolling the page over the Work mode or Pay cycle wheel can spin the wheel and change what Save would send. Seen once in testing; not yet confirmed with a real finger scroll on a phone.
84. ✅ *Built in batch L-1 (7 Dec 2026): repeating tasks have "Show it on Today early" (0–60 days).* **Prescription repeat heads-up.** The "every 47 days, after I tick it" task is built (39, batch I-0). Open question: should it show up a few days before it's due, so there's time to get it filled?
    - **Q:** Yes or no, and how many days early?
85. **Login security, finish it properly (Dave, 7 Dec 2026, when he's home).** Batch L-3 gave a 4-digit PIN (3 tries, then locked until an email-link login) and "paste your login link". To keep it quick while Dave was out, the PIN's secret is made one-way from the backup key the live app already has (`serverPepper()` in `src/lib/server/login.ts`), instead of its own secret. Dave: "we'll build in all the extra security when we finish the app off." Later:
   - (a) add a separate `PIN_PEPPER` in Vercel (Production, and a different one for Preview so test versions get the PIN box too). The code already prefers it. Note: switching it on makes every PIN stop working once; set it again after logging in with a link.
   - (b) Face ID / passkeys (63) so the PIN is only a backup.
   - (c) think about a 6-digit PIN, and an email to you when the PIN locks.
   - (d) changing the backup key also breaks the PIN until (a) is done: set it again after a link login.

86. **Invoices: "Open in Gmail" should open the Gmail app with the PDF attached** (Dave, 10 Dec 2026). After saving an invoice, "Open in Gmail" should make the PDF, open the Gmail **app** on the phone, and start a draft with the invoice attached. On the PC it should attach the PDF too. Today:
    - **Phone:** it opens Gmail in the browser, not the app, and there's no PDF attached.
    - **PC:** Gmail opens with the email text filled in, but no PDF.
    - **Why:** "Open in Gmail" is a web link (`mail.google.com`), and email links can only carry the address, subject and text, never a file. The app also doesn't make the PDF itself: "Save as PDF" goes through the browser's print screen.
    - **Ways to fix it** (each needs a plan and Dave's OK):
      - **(a) Phone: a "Share invoice" button.** The app makes the PDF file itself, then opens the phone's share sheet. You pick Gmail, and the Gmail app opens a draft with the PDF attached and the email text in it. You check the "To" address (the share sheet usually can't fill it in) and press Send. Free, and no Google permissions. It needs a small PDF-making add-on (a new dependency, Dave's OK first).
      - **(b) PC: download, then Gmail.** One button saves the PDF to Downloads and opens the Gmail draft with the text. You drag the PDF in. The Windows share sheet can attach files, but it offers Outlook or Mail, not the Gmail website.
      - **(c) Both devices, fully automatic: a real Gmail draft.** With a Gmail connection that can create drafts, the app puts a draft with the PDF attached straight into Gmail. It shows in the Gmail app and on the website, and you only press Send. This needs the Google setup (item 78), the draft shown as a proposal you confirm each time (CLAUDE.md §3), and Google's checks if other people ever use the app (items 40, 59). It's the same work as item 72's "send from the app".
    - **Dave's answer (10 Dec 2026):** yes to (a), the phone share menu, and yes to (b), download then Gmail, on the PC. He'd prefer the PC to be fully automatic in the end, which is (c) once the Gmail connection exists.
87. **[DONE in batch N-1, 10 Dec 2026: every form confirms beside its button or with a brief line at the top] Every Save says "Saved" (Dave, 10 Dec 2026).** "Anything that I save, like save business details, it needs to say saved after I've saved it. Otherwise … I have to refresh the page to see if it's been saved." Batch L-0 added "Saved ✓" beside the button (item 80a), but not everywhere:
    - **Found (10 Dec, in the code):** on Invoices, **Business details** uses its own after-save step, and **editing a client** or **a service** uses the plain one. None of the three shows "Saved ✓". The client and service forms may also clear what you typed.
    - **Fix:** every form that saves uses the shared "Saved ✓" helper (`saveForm`), and the automatic save test (`tests/saves.test.ts`) checks every Save button on every screen shows it, so new screens can't miss it.

## From batch N-0, 10 Dec 2026
88. **South African foods in the food list and cooking guide (Dave, N-0 plan).** Boerewors, pap, biltong and the like aren't in Australia's free official food database (AFCD), and none of the cooking sources read for N-0 cover them, so the app shows "not in the list" rather than a guess. Needs a free, licensable South African source (with nutrition figures, source and date) before they can be added.
89. ✅ *Built in batch N-3 (10 Dec 2026): shown beside Safe to spend as “After this month’s super”, never silently taken off.* **Super set-aside in Safe to spend? (from the N-0 plan).** "Super each month" is shown on Income & tax but isn't taken off Safe to spend, because Safe to spend is about money in the spending account. If Dave keeps the super money in the spending account, he may want it taken off. Ask first.
90. ✅ *Built in batch N-3 (10 Dec 2026): Download my data, Recently deleted and Google Calendar fold; the pause switch stays in plain sight.* **Settings sub-parts as folds (N-0, left out on purpose).** The plan folded Settings' smaller parts too. The Settings page already folds by section; the "Pause all AI and syncs" switch stays in plain sight because it's the kill switch (CLAUDE.md §7). If Dave wants the other Settings sub-parts folded, that's small.

## From batch N-1, 10 Dec 2026
91. **Sub-categories under Lifestyle? (Dave, N-1.)** Dave floated "maybe sub-categories under Lifestyle". N-1 made them separate flat categories (Booze, Events, Restaurants & bars, Clothes & grooming) so rules, budget lines and totals keep working. If he wants a real two-level menu with roll-up totals, that's its own batch.
92. **"Other" income and tax (N-1 assumption).** "Other" income is never taxed and never counted for the brackets. If some "Other" income should count (e.g. interest), add a fourth type rather than changing this one.
93. **The top-of-screen "Saved ✓" line (N-1).** It appears for every action that couldn't confirm beside its own button, including quick ticks. If it feels chatty, limit it to forms with a Save button.

## From batch N-2, 10 Dec 2026
94. **Where the one 🎤 sits (N-2 assumption).** It's bottom-right, just above Ask, not a full toolbar strip. If Dave wants it elsewhere (top bar, left side, bigger), it's one style block in `VoiceAnywhere.svelte`.
95. ✅ *Built in batch N-3 (10 Dec 2026): Transactions → “Move one category into another” (any two categories; asks once; nothing deleted).* **Old 'Fitness' category (N-2).** Dropped from the offered list; anything already filed under it keeps it. A one-tap "move everything from Fitness to Health & Fitness" could be added if Dave wants them merged.
96. **Voice into amount boxes (N-2).** The mic types into amount boxes too (the AI tidies "forty" to 40). If that misfires, mark amount boxes `data-no-voice`.

## From the console overhaul plan, 10 Dec 2026
97. **BUILT in batch N-4 (10 Dec 2026; Dave OK'd the free `pdf-lib` add-on): "Share invoice (PDF)" and "Download PDF" on each invoice; item 86's phone part is done, the PC still needs a drag until the real Gmail connection exists.** Was: Invoice PDF maker (item 86) needs Dave's OK on one add-on. Sharing or downloading the invoice as a PDF needs the app to make the PDF itself. Choices: a small free add-on that runs on the device (no service, no cost), or a hand-written PDF maker (no add-on, plainer result). Waiting for Dave.
98. **(O-1 BUILT 10 Dec 2026: the look built from parts. O-2 BUILT 11 Dec 2026: the console shell. O-3 BUILT 11 Dec 2026: the workflow loop. O-4 BUILT 11 Dec 2026: alerts you choose.)** **The console overhaul (Dave, 10 Dec 2026, plan approved).** Stages: three mock-ups (Dave picks one look; it replaces Sci-fi and Clean), the console shell (side menu, bottom bar on phones, top bar with search / mic / Ask, one set of controls, wheels only as tap-to-open pickers on phones), the one-week Sprint board (Backlog · This sprint · Doing · Done; planned in the weekly review), then every screen onto the new parts. Stage 3 onward gets a short follow-up plan after the look is picked.
99. ✅ *Built in batch Q-2 (14 Dec 2026): a box in the top bar (a magnifier on a phone), results in groups, yours only, read-only, no AI.* **Search in the top bar (from the console plan, left out of O-2).** The app has no search yet. One box in the top bar that finds tasks, events, goals, recipes and invoices by words, yours only. Needs its own short plan (what it searches, and that it never crosses users).
100. ✅ *Built in batch Q-1 (14 Dec 2026): drag on a PC (not onto Done), the trimmed sort row (Edit and Delete under More), "The week so far" on the weekly review, habits in the week board's free hours.* **Left out of O-3 (the workflow loop), for later:** drag cards between week board columns on a PC (buttons work everywhere today); trim the Dump's icon row to rank, category, date, time; feed the nightly review's results into the Sunday review so Sunday is shorter; count habits in the week board's free hours.
101. *Batch Q-1 (14 Dec 2026) built the "last sent" line; tapping the morning alert already opened Today. Still later: calendar reminders, any new alert kind.* **Left out of O-4 (alerts), for later:** calendar reminders (a named alert kind, shown as "Coming later" in Settings → Alerts; needs event reminders built first); a "last sent" line per alert in Settings (the list is already kept in `alert_sends`, yours to read); an alert for overdue invoices or a stopped bank feed would each be a NEW kind and needs Dave's OK and a rule line first; tapping the morning alert opens Today, where the check-in shows only until it's done or skipped.
102. *Batch Q-1 (14 Dec 2026) built the transfer switch in the rules list and "what this marked". Still later: exchange rates (needs an outside source).* **Left out of P-2 (money that adds up), for later:** exchange rates, so money in other currencies can join the totals and a currency move can be checked by amount; a "counts as a transfer" switch in the Category rules list itself (today it's made from the projection breakdown and removed with Undo rule); showing which transactions a transfer rule marked.
103. *Batch Q-1 (14 Dec 2026) built the combined "makers say" line (19 foods). Still later: Ninja and Philips charts, the vague rows.* **Left out of P-3 (air fryer guide), for later:** Ninja and Philips Australia charts (their pages couldn't be read; if Dave has the booklet that came with his air fryer, a photo of its chart would do); the generic rows left out as too vague (kebabs and skewers with no meat named); one combined "makers say 8 to 16 minutes" line per food instead of a row per maker.
104. *Batch Q-1 (14 Dec 2026) moved the workout log into the Workout tab and counted timed habits in the week board. Still later: Growstate, drag to reorder tabs, alerts for a timed habit.* **Left out of P-1 (fewer areas), for later:** the Workout tab's connection to Growstate (needs its own plan and OK: a new outside service); moving the existing workout log from Habits into the Workout tab; timed habits in the week board's free-hours figure; drag to reorder tabs; alerts for a timed habit (a new alert kind needs Dave's OK).
105. **Left out of Q-1, for later:** record "moved" and "skipped" in the nightly review so the week so far can show them (would need a small database update); a way to switch a rule's "counts as a transfer" off while keeping its category (today: Undo rule, then add it again); dropping a card onto Done.
106. *Batch Y-1 (24 Dec 2026) built three of these: bank transactions are searched, a result opens the exact task or habit (its row, outlined), and results show as you type. Still later: workouts and the notes inside tasks; a database text index if lists get big.* **Left out of Q-2 (search), for later:** searching transactions, workouts and notes inside tasks; opening the exact task or habit (they have no page of their own yet); results as you type; a database text index if lists get big (a database update).
107. **Left out of R-1 (tax set-aside), for later:** a "Moved it" tick per payment and a task on Today (Dave didn't pick them, 14 Dec 2026); set-aside lines for payments from earlier financial years; super by percent in the Overview's "After this month's super"; matching a bank payment to its invoice.
108. **Left out of S-1 (Google Calendar), for later:** moving, renaming or deleting Google events by voice after Apply (needs wider Google access and a rule change; Dave chose "see them, plan around them" on 17 Dec 2026); one voice dump that rearranges the whole day (Dave, 17 Dec 2026: "dump it via voice … and then get you to rearrange everything"; Ask can already move app events and work blocks, so try that on real days first, then plan what's missing); calendar reminders (item 101).
109. **[BUILT in T-1, live 22 Dec 2026]** **Habit and routine fixes, wanted live before Fri 2 Jan 2027** (passed on from Dave's "start planning" chat, 17 Dec 2026; needs its own plan and Dave's OK). Next after S-1.
    - **(a) Your own order inside a routine.** `habitTime()` in `src/lib/load-check.ts` sorts longest first, then A to Z. Dave sets the order (e.g. drag on Habits; needs a database update), and Today, Plan and This week follow it. Passed on from Dave (17 Dec): the Dump's sorting stays as it is. Checked: the Dump has its own sorting (`ranking.ts`, `dump-sort.ts`) and never uses `habitTime()`, so the habit change can't affect it. Dave (passed on, 17 Dec): "Most urgent and time sensitive should always be at the top", so the default stays "Most urgent first" and no longest-first option is added. To raise in the plan: today that default is rank first, then due date (`compareDump`), so something due tomorrow with a lower rank sits under an undated time-sensitive item.
    - **(b) "After the gym" has nowhere to live.** Things done after the 07:15–08:00 workout fall into the 06:45 morning block. Options for Dave to pick from: a habit that comes after a set-time habit, a fourth routine, or a block that splits around the workout.
    - **(c) A routine that runs past bedtime.** The night block adds up to 42 minutes in a 40-minute window (22:20 to 23:00). Maybe a quiet warning.
    - **(d) A bug:** after deleting a habit, the next habit's Edit button often needs two taps.
110. **[BUILT in X-1, live 23 Dec 2026: a Cash account type, Spent cash, Count it, and "This was cash for my wallet" / "Not cash" on money out that reads like a withdrawal]** **Cash in Money** (Dave's wish, passed on 17 Dec 2026): his physical cash as one of his personal accounts, with the amount typed by hand and no bank link. **Checked the same day:** Money → Accounts → "Add an account" can already hold it (the bank name is free text and the balance is typed), so this may need no build. Possible extras if he wants them: a "Cash" job of its own, and a quick way to record cash spent.
111. **"Still open" nudge every fortnight** (Dave's wish, passed on 17 Dec 2026; wish only): anything in the Dump or task list open for more than 2 weeks comes up once a fortnight with two choices, delete it or act on it.
    - **Where (Dave, passed on 17 Dec 2026):** in the **nightly review**. No phone alerts and nothing during the day, so no new alert kind and no rule change.
    - **Already there:** a "still want this?" question for Dump items untouched for 60 days (item 64e), so this may be mostly a change to that.
112. **The "weekly jumble": things to book each week that have no fixed day** (Dave wants this built, passed on 17 Dec 2026; needs its own plan and OK). The part that repeats is the job of booking it, because it depends on someone else.
    - **The idea:** a "This week, to lock in" bucket. Each item has a target (such as once a week) but no slot. It goes *to book → waiting on someone or pencilled in → locked in*; locked in means a real calendar event, and it leaves the bucket until next week.
    - **Already there:** tasks have a "waiting on" mark (item 64d), and the nightly review is where it asks (below).
    - **To settle in the plan:** some of these are booked in Google Calendar itself, or arrive as someone else's invite. After S-1 the app can see those events but can't make invites, so "locked in" could be spotted from a matching event (shown as a suggestion he confirms) or ticked by hand.
    - **Reminder (Dave, passed on 17 Dec 2026):** only in the **nightly review**. No phone alerts and nothing during the day: he doesn't want to spend energy in the day on things that depend on other people. No new alert kind, no rule change. Plan it together with item 111.
113. **Open a task up: details and subtasks** (Dave wants this built, passed on 17 Dec 2026; needs its own plan and OK). A task can hold what he tells it, often during the nightly review: a location, a cost, notes (such as "business cost"), and subtasks, meaning the things to remember when he does the main one.
    - **Already there (checked the same day):** title, category, rank, due date, time needed, energy, quantity, repeat, goal, and "waiting on" (a name, up to 80 characters).
    - **Not there:** notes, location, cost, or any link between a task and a smaller one. Needs a database update.
    - **"Break it down" (item 64a) is different today:** the AI suggests 3 to 6 steps and the ticked ones become separate loose tasks in To sort, with no link back. In the plan: let those steps become subtasks of the task instead.
    - **To settle in the plan:** subtasks stay inside their main task, out of the Dump list and the day's count; what ticking the main one does to open subtasks; a cost is a note only and never enters Money by itself.
    - **Plan before or with item 112:** both build on the same task screen and the "waiting on" mark.
114. **[BUILT in T-1, live 22 Dec 2026; skipping by voice is not included]** **Skip a habit, a routine or a day** (Dave wants this built, passed on 17 Dec 2026; replaces his earlier "free time mode" idea; needs its own plan and OK). The routines keep running all 7 days. He can mark a habit, a whole routine or the whole day as **skipped**, which is not a failure.
    - **How it looks:** its own colour, not the done colour (his words: "instead of a green, it's like a teal").
    - **How it counts:** a skipped day never counts against him in any total or percentage.
    - **One tap** to skip a routine or the day; this is his "free time" button. Mainly for Friday and Saturday nights and the weekend's free time, but usable any day. No alerts.
    - **Already there (checked the same day):** a habit day is done, missed or not due; there are no streaks, but Habits shows a 4-week percentage (`consistency()`), which must leave skipped days out. "Skipped" is new and needs a database update.
    - **To settle in the plan:** Teal is also one of the accent colours he can pick, so skipped needs a mark of its own as well as a colour; undoing a skip; whether a skipped routine gives its time back to the day's free hours; whether a "times a week" target drops when a day is skipped. Fits with item 109.
115. **"Event / appointment" beside the ranks** (Dave wants this built, passed on 17 Dec 2026; needs its own plan and OK). Some items have a fixed day and time, somewhere he has to be. They aren't on a priority scale, so marking one as an event takes it out of the ranked list and shows it as fixed, at its time on Today and Plan, and in the "Around the Sun" Google calendar after S-1.
    - **Suggested answer for the plan:** one tap that **turns the task into a calendar event**, not a fourth rank. Calendar events already sit at their time, come out of free hours and sync to Google; a rank would need all of that built again.
    - **Already there:** calendar events, adding one by hand, and the voice dump putting fixed-time items straight on the calendar.
    - **To settle in the plan:** keeping the task's details and subtasks (item 113) with the event, or a linked "things to do before it"; undo; an event with a day but no time yet; not doubling one he has already put in Google.
116. **Monthly "macro" review** (Dave wants this built, passed on 17 Dec 2026; needs its own plan and OK). Beside the nightly and weekly reviews: look back at the whole month, ask what didn't work (habits, routines, meal plan, budget, goals), then adjust.
    - **Already there:** the first weekly review of each month has a short monthly check (item 55), but that's upkeep (costs, connected accounts, backups), not a look back at the month. In the plan: move it into this review or leave it where it is.
    - **How it should feel:** a one-screen picture of the month first, then a few questions, then small changes he confirms. Figures come from what's recorded; nothing is guessed, and nothing changes without his OK.
    - **When (Dave, passed on 17 Dec 2026):** it comes up in the **nightly review on the last day of the month** (28th to 31st). Not done? It stays in each nightly review, quietly, until it is. No phone alerts.
    - **To settle in the plan:** what to show for the meal plan, which he is still working out; skipped days (item 114) count as skipped, not missed; a review done a few days late still looks back at the month that ended.
    - **Checked, monthly task repeats:** a task due on the 31st runs on the last day of every month (28 Feb, 31 Mar, 30 Apr …), also when ticked late or early. **One catch, fixed in T-1:** saving the edit form restarts the repeat from the current due date (`updateTask`, `repeat_anchor`), so editing it while it's due 28 Feb would move it to the 28th for good.
117. **A music and songwriting section** (Dave's wish, passed on 17 Dec 2026; wish only). Nothing decided yet: ask him what it should hold (songs, lyrics, set lists, practice) before planning.
118. **Subscription renewal dates, with a heads-up before each renews** (Dave's wish, passed on from his planning chat 22 Dec 2026; wish only, needs its own plan and OK). Any subscription-type service gets a renewal date he can type in, and the app tells him before it renews. Reason: he was caught by a subscription he tried to cancel and still has to pay.
    - **To settle in the plan:** a line in the nightly review needs no rule change. A phone alert would be a **new alert kind**: the kinds are fixed (CLAUDE.md section 8), so that needs Dave's OK and a new guardrail version.
119. **[BUILT: the near-doubles are suggested on Setup in X-1 (live 23 Dec 2026); sub-categories in X-2 (live 24 Dec 2026): one category under another, one level deep, set on Money → Setup → Sub-categories, folded into the parent's row, nothing rewritten]** **Nested categories in Money** (Dave's wish, passed on 22 Dec 2026; wish only, needs its own plan and OK). Sub-categories that fold under a parent, e.g. Subscriptions > AI Tools, Subscriptions > Software. He sees AI tools and Google Workspace as subscriptions but still wants the detail, with more specific categories for his business.
    - **Near-doubles to tidy as part of it:** Bank Fees, Banking & Fees and Bank/Card Fees (he prefers **Bank/Card Fees**); Software, Software & SaaS and Cloud & Software; Hosting and Hosting & Domains; Vehicle, Vehicle Expenses and Transport; Fitness and Health & Fitness; Other and Miscellaneous (he prefers **Miscellaneous**). "Move one category into another" on Money → Transactions already merges two by hand.
120. **[Stage 1 BUILT in W-1, live 23 Dec 2026: main menu, weekly strip, sort by shop, graphs, plainer words. Then, on Dave's steer of 23 Dec ("better, but it's still not great… chaotic… I can't see everything in one hit"), the Money redesign plan he approved the same day: X-1 the dashboard and cash (live 23 Dec 2026), then X-2 the plan page (live 24 Dec 2026): every dollar gets a job from the money that has really landed, the three boxes as columns, limits that follow what you usually spend, saving up for later costs, sub-categories (119). Each had its own "ship it". Still to plan: renewal dates (118), talk-back]** **A full revamp of the Money section** (Dave's wish, passed on from his planning chat 22 Dec 2026; wish only, needs its own plan and OK). Money feels clunky to him; he'll use it about once a week and it is one of his most-used areas. He is happy for it to be rebuilt completely, **as long as everything he has in it today is still there**. He wants to use the Fable model on a higher effort setting for this work (he switches the model himself).
    - **What he asked for:** (1) Money as a primary tab, not under Areas. (2) A clear workflow, like Capture → Plan → Do → Review, built around a weekly money session. (3) Graphs on the dashboard (he can't see any now). (4) Income that changes week to week (invoices): maybe an average; how is open. (5) A "talk back" tab he can open from anywhere: he talks and it does the work in the app (sorting transactions, fixing budget lines); it would use his AI budget. (6) Simpler layout, wording and display throughout.
    - **Seen while he sorted by voice on 22 Dec (the planning chat's observations, not his requests):** sorting went fastest grouped by shop with a suggested category, a batch at a time (the app does one row at a time); category and tax label both use the word "Other", which confused him; Income & tax shows personal and business together on either tab without saying so; budget lines had drifted from what he really pays (suggest updates from real payments); category names differ between budget lines and transactions, so Budget vs actual misleads; income in the budget has to be a fixed amount, so invoices are left out and the monthly gap looks worse than it is.
    - **To settle in the plan:** talk back changes data and costs money per use, so it has to fit the AUD 20 monthly AI cap, propose-then-confirm, the pause-all switch and the activity log; bank text stays data, never instructions; check what the existing Ask feature already covers. Plan it together with 110 (cash), 118 (renewal dates) and 119 (nested categories), which overlap.
121. **Left out of X-1 (the Money dashboard and cash), for later** (noted 23 Dec 2026; none of it asked for yet):
    - **A card payment that was part shopping, part cash out.** "This was cash for my wallet" moves the whole amount into Cash; "Not cash" leaves all of it as spending. Dividing one payment between the two needs a small form.
    - **"I banked some cash."** Cash paid into the bank has no button of its own: today both rows are marked as a transfer by hand on Sort.
    - **Cash in "safe to spend".** Left out on purpose; Dave to say if he wants it in.
    - **A business withdrawal that goes into personal cash** shows as a plain move between accounts, not as "paid yourself".
    - **Earlier months against the limits of their time.** Earlier months are measured against today's limits; no history of old limits is kept.
    - **A cash withdrawal the app doesn't recognise.** Only bank text with "ATM", "cash out" or "cash" beside "withdrawal" is offered as "cash for my wallet". One worded another way (say, at a bank counter) has no button: today it is marked as a transfer by hand on Sort, then counted. A row with "ATM" in its words that is really a fee is offered too: "Not cash" clears it.
    - **Due dates suggested from the last payment.** A bill with no due date still works (it is measured against a usual month and shows "no due date set"), but it can't appear in "Coming up". The app could suggest each bill's date from when it was last paid, one press to accept.
122. **[BUILT in batch Y-1, live 24 Dec 2026]** **Find your way: the Invoices door, a search that takes you there, the business in blue** (Dave, 24 Dec 2026, the morning after the Money dashboard went live; plan approved the same day).
    - **What he asked for:** "I don't know what my invoice tab is anymore since you did the revamp… Invoice tab's missing"; "the search is broken. I need the search to be anything I search should take me to the right place. And… it should autofill based on what I'm typing, if that's possible"; "I would like [the business] to be in blue. Everything for like the green bar should be blue… color differentiation as far as anything that's business when I'm in my money tab".
    - **What was built:** Invoices is one of Money's five doors (Sort · Plan · Tax · Invoices · Setup), shown on the Invoices pages too. Search knows the app's own places, opens the thing itself with its row outlined, finds bank transactions, and suggests while you type. Inside Money the business side is blue where Personal is green; orange and red mean the same on both.
    - **Also that morning:** "let's just keep the cash out of it": cash no longer counts against the weekly allowance (in the same release).
    - **Found while building, not built (each needs Dave's OK):**
        - **Search over Google Calendar events.** Search looks at events made in the app, not at the ones copied from Google. Their text comes from outside (shown as plain text, with the warning mark, and tested like bank text), and the copy is replaced at every sync, so a result needs a steadier name than the row's id.
        - **Apostrophes in search.** "mum's" is looked for as "mums", so a task called "Call mum's doctor" isn't found ("mum" finds it). The fix is in the function behind the rule "search can't be tricked by what's typed", so it needs his OK and its own tests.
        - **Old finished tasks.** A finished task that never had a day or a due date (ticked straight from the Dump) is on no screen; search lists it as "done" but has nowhere to show it. A "finished" list would give it a home. (One that had a day opens on the calendar, on that day.)
    - **Left out, for later (none of it asked for):** recent searches (nothing typed is kept, on purpose); searching inside workouts and the notes on a task; a keyboard shortcut that jumps to the search box; suggestions under the phone's top bar (the phone has the magnifier, which opens the search screen with its own box); the business blue outside Money (he asked for it "when I'm in my money tab"); a colour of his own choosing for each side.
123. **Left out of X-2 (the plan page), for later** (noted 24 Dec 2026; none of it asked for yet):
    - **Money carried over from earlier months.** The plan hands out only what has landed in that month, so a month can read "short" while money from last month sits in the account (seen on Dave's real data the day X-2 went live, 24 Dec 2026: both sides read "short" for December). A line for "carried over from last month", counted as money to hand out, would make the month read right. It needs a rule for what counts as carried over (an account balance on the 1st, say) and its own plan. The app would still move nothing.
    - **"This comes out of savings."** In the month a saved-for cost falls due (car rego, say), the plan counts it in full against that month's own money, so the month can read "short" while the money sits in savings. A job that says "this one comes out of savings" would make the month read right. The app would still move nothing.
    - **Which dollar is for what.** The app shows what your savings hold beside what you'd want put by, as two totals. It doesn't track that $650 of the savings is the car rego's. (The spec's savings buckets, still parked, are the fuller version.)
    - **"Use it" for a category with more than one budget line.** One press works when a category has a single weekly-to-monthly line; with more, the row is opened to change by hand.
    - **A forecast for money that hasn't landed.** The plan only hands out money that has landed, and shows "a usual month brings in about…" as an estimate beside it. Planning ahead on invoices not yet paid isn't built.
    - **Sub-categories more than one level deep**, and limit questions for a sub-category of its own (they are asked for the whole row).
    - **Limits as they were in an earlier month.** A finished month is still measured against today's limits (also in 121).
124. **Left for the next two releases of the look-and-flow plan, and small things seen on the way** (noted 24 Dec 2026 with Z-1, the frame; the first group is already in the approved plan, the second is not asked for yet):
    - **Planned for Z-2 (the day), and built there (25 Dec 2026; live once Dave ships it):** task and dump rows still show every button all the time; Today, the week board, the day planner, Capture and the reviews are still one column on a PC; the day strip's labels can overlap on a phone, and its end label drops under "NOW" late in the day; the day planner's dump rows wrap at iPad width; the menu's third count (done of total today, beside Do).
    - **Planned for Z-3 (the areas), and built there (27 Dec 2026; live once Dave ships it):** Habits, Goals, Food, Workout and the Calendar are still one column on a PC; a logged meal's ✕ sits on its own line on a phone; Settings is still one long list of folds; Invoices' title sits lower than other screens' and its own buttons are still filled; Money still shows its own row of doors on a PC as well as the menu's list.
    - **Not in the plan (say if you want any):**
      - Goals' "+ Add a goal" and "Let go" are plain rows, not cards like the sections around them.
      - ~~The Dev board's sections are not cards.~~ They are since Z-3.
      - The browser tab's title on the day planner and the calendar reads "Around the Sun"; only the week board has its own.
      - Small tap targets on Habits (the routine switches and the pen) are the size they were before the frame.
      - The pause switch sits at the end of Settings while things are on (since batch L-0). The plan's text said "at the top". Moving it is a change to safety code and needs your OK. (27 Dec 2026, Z-3: on a PC it shows right under the list of sections; its code is untouched. Dave was asked.)
      - Old class names on about a hundred buttons that now do nothing (a tidy-up, in the clean-up report).
125. **Left out of Z-2 (the day), for later** (noted 25 Dec 2026; none of it asked for yet):
    - **When the connection drops, the other forms still lose what you typed.** The four one-line add boxes (Capture, Today, the day planner, the morning check-in) now keep your words and stay on the screen. Every other form (editing a task, an event, a habit, a budget line) still swaps the screen for "Something went wrong", and what was typed is gone. The same care for all of them is a small batch of its own.
    - **A save says so twice.** After most saves the same words show at the top of the screen for three seconds and in a strip under the title. The strip stays until your next press and pushes the screen down by a line. One of the two is enough. (It has been this way since 10 Dec.)
    - **The number beside Capture can be bigger than Capture's own list.** The number counts every unsorted item, also the ones planned for a later day or parked (waiting on someone, someday). The list leaves those out.
    - **Money, the accounts list:** a space is missing after an account's own name when it has a nickname.
    - **The new day needs a tap.** An app left open overnight offers the new day with a line ("New day: tap to refresh"). It could turn by itself when you come back to it; that needs care, so it never swaps a screen you are typing in or one with no connection.
126. **Seen while building Z-3 (the areas)** (noted 27 Dec 2026; not asked for yet):
    - **Money, on a small laptop (1024 wide):** some boxes in the budget-line form run 2 pixels past the edge.
    - **A readability check on every push.** The script that found the unreadable button in the nightly review runs by hand. Making it one of the tests on GitHub needs a browser add-on.
