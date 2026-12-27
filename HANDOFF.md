# Around the Sun: handoff for the next chat

**Written:** 1 Dec 2026, at the end of the build chat that did batches A to D-2 (30 Nov to 1 Dec 2026).
**For:** the next Claude Code chat that keeps building, and for Dave.
**Rule:** `CLAUDE.md` (the rules) and `SPEC.md` (the master spec) always win over this file. If they disagree with it, stop and ask Dave. This file is a snapshot, so check it against `git log` before relying on it.

**Keep it current.** At the end of every batch or session, update §1 (where things stand) and §2 (what's next), and add a line to §15 (history). Commit it with the batch.

---

## Contents

0. [First steps in a new chat](#0-first-steps-in-a-new-chat)
1. [Where things stand](#1-where-things-stand)
2. [What to do next, in order](#2-what-to-do-next-in-order)
3. [Known problems, gaps and loose ends](#3-known-problems-gaps-and-loose-ends)
4. [Dave: who he is and how to work with him](#4-dave-who-he-is-and-how-to-work-with-him)
5. [The rules as they're applied in practice](#5-the-rules-as-theyre-applied-in-practice)
6. [Accounts, services and secrets](#6-accounts-services-and-secrets)
7. [Working locally: commands, test server, test login, browser checks](#7-working-locally)
8. [How the app is built: architecture map](#8-how-the-app-is-built-architecture-map)
9. [Database and migrations](#9-database-and-migrations)
10. [Safety system (the guardrails in code)](#10-safety-system-the-guardrails-in-code)
11. [Tests](#11-tests)
12. [Code conventions and patterns](#12-code-conventions-and-patterns)
13. [Gotchas and lessons learned](#13-gotchas-and-lessons-learned)
14. [What's built vs not built (feature checklist)](#14-whats-built-vs-not-built)
15. [History](#15-history)
16. [Glossary](#16-glossary)
17. [Where everything else lives](#17-where-everything-else-lives)

---

## 0. First steps in a new chat

1. Read this file in full. `CLAUDE.md` and Claude's saved memory load automatically. The memory index is `C:\Users\Spade\.claude\projects\C--Around-The-Sun-Life-Planner\memory\MEMORY.md`.
2. Skim `SPEC.md` (v0.13), `GUARDRAILS.md` and `ADD-LATER.md`. All three are in the project root.
3. Check git:
   ```
   git status
   git log --oneline -8
   git fetch -q origin; git log origin/main..HEAD --oneline   # what Dave hasn't pushed yet
   ```
4. **Planning is done on Opus.** Building is on Sonnet, or Opus on low effort. A chat can't switch its own model, so ask Dave to change it in the model picker under the message box (see memory `model-switching`).
5. Don't start building anything. Ask Dave what he wants. If he has no preference, propose §2 item 1: the next batch, whose scope he already agreed (the backup fix and test 6, plus ADD-LATER 42–45). Write its plan in Plan Mode and wait for his OK.
6. Don't repeat questions Dave has already answered (see §4 and §5), and don't pile several questions on him at once.

---

## 1. Where things stand

**In hand (27 Dec 2026, evening):** batch **Z-3, "The areas", release 3 of 3**, is built on `dev/z3-the-areas` (cut from Z-2 plus its go-live note) and **NOT live**. No database update, nothing changed on the server, SPEC v0.32, 18 files under `src`, new `tests/z3.test.ts`. What it is: SPEC "The areas"; what was found and fixed: CODE-HEALTH pass 38.
- **In the live app until Z-3 ships:** the nightly review's "Next: plan tomorrow" button has unreadable words (green on green; it works), and the calendar's tick boxes are stretched. Both since Z-1.
- **Waiting for Dave:** his OK for where the pause switch shows on a PC (right under the list in Settings; its code is untouched), and his sign-ins in the browser pane.
- **Tests:** the full suite passed on Dave's PC (27 Dec, 4:50 to 5:23 pm: 1,440 passed, 1 optional one skipped, 33 minutes). GitHub's first run on the branch was cut off at 45 minutes with no result, the second in a row; its limit is 75 minutes now (`.github/workflows`).
- **How it was looked at:** Test Alice, 390, 820, 1024 and 1440 wide, by eye and with a measuring script in a throwaway Edge (overflow, errors, contrast), dark and light.

**Live now (27 Dec 2026, afternoon):** batch **Z-2, "The day", release 2 of 3** (the second release under the look-and-flow plan Dave approved in the plan dialog on 24 Dec 2026) is **LIVE since 27 Dec 2026, 3:42 pm** (Dave's "ship it", typed in chat after the ship report). `main` = `ee7ac55`. Live version `1798348310962`. Branch `dev/z2-the-day`, cut from `8c7fdde`. **No database update** (`DB_VERSION` stays 47), no add-on, no AI, no new alert, no new agent action, no cost. SPEC v0.31.
- **Going live (27 Dec, 3:28 to 3:55 pm):** ready check first (the branch's tip was the pushed tip and sat on top of live `main`; GitHub's full run on the branch had passed on 26 Dec, 10:18 to 10:49 am, run 51866544034; no file under `supabase` differs from live). Then the branch was made the live version (pushed alone, a fast-forward from `8c7fdde`), and Vercel's new version was up about 30 seconds later. **Checked on the live app without a sign-in:** the login page and every file it asks for load, a screen asked for without a sign-in sends you to the login page, and in a throwaway copy of Edge the background file (service worker) registers and starts with no errors (26 seconds the first time: it keeps 380 files on the device).
- **GitHub's run on `main`** at `ee7ac55`: **no result**. Type check and build passed, then the tests were cut off at the run's 45-minute limit (27 Dec, 3:41 to 4:27 pm; the same thing happened on the U-1 branch on 22 Dec). The same commit had passed in full on the branch on 26 Dec (30 minutes). The log of which tests had run needs a GitHub sign-in, so what was slow is not known from GitHub's side.
- **NOT checked on going live: any screen behind the sign-in.** The browser pane had lost every sign-in it held (the live app, Supabase, Vercel). It was the pane, not the release: this release changed no sign-in file, and the pane had also lost the year-long cookie that remembers the look (see §7.2). Dave was told, and asked to sign in there or to open Today on his phone.
- **What Dave will see:**
  - **Today in one look:** the day strip, four numbers (tasks done of today's total, habits done, free time left, safe to spend), the morning check-in as three steps side by side until it's done or skipped, then the frog, today's tasks, habits with their last seven days as blocks, and "Your day" (what's fixed, and the free time between). Three columns on a PC, two on an iPad, one on a phone (which shows three of the numbers, without their small lines).
  - **Calm rows:** a tick, the name, one main button and "more". The rest shows with the mouse on the row, by keyboard, or after "more". Rank is an edge down the left whose height says it too.
  - **The week board** (four numbers, compact cards, moves as arrows), **the day planner** (the plan beside the dump), **Capture** (the box beside To sort) and **both reviews** (one step at a time with Next, the list of steps beside them on a PC) are laid out side by side.
  - **Quick add:** "Add a task for today" is one line at the top of today's list, and the last line of the search box's list puts what you typed into the dump. Both use Capture's own plain save (no AI).
  - **One next step** ends each stage: Sort the new ones → Plan today → Start my day → Wrap up the day → "Tomorrow is set" (said only once tomorrow's plan is confirmed).
  - **The PC's top bar** has the day as a small strip with the date and time, on every screen but Today, from 1100 px wide. **The side menu** shows "done of total" beside Do.
- **Moved or changed on purpose (all go in the ship report; nothing was removed):**
  - Today: safe to spend is one of the four numbers now; "planned last night ✓" is in the title row; "Fixed today" is called "Your day" and habit blocks' times are in it; the check-in is headed "Start your day". On a phone the check-in's third step is just its box, and "From this week's picks" and "waiting to be sorted" show only from 600 px wide.
  - Rows: focus, frog, not today, edit and delete are behind "more" on Today; on the day planner the timer, both frogs, tuck and edit are; on a To-sort row the date, time, Edit and Delete are (rank and category stay in sight). The day planner's and To sort's arrows are outlined, not filled.
  - Week board: the moves are arrows (their words are tooltips and what a screen reader says); the hours bar is a tile; a phone shows only the hours tile; the Weekly review link on a phone is under Review.
  - Capture: the line of links became the next-step bar. A task added from Today's line is on today and also waits in To sort.
  - Reviews: they no longer remember which steps you had folded (they start at the right step). The weekly review is the wide page with its health lines beside the steps.
  - Every section on every screen: the heading and the first line under it sit a little tighter (`Fold.svelte`).
- **Where the code is:**
  - **Sums, used by the screen and by the menu so they can't disagree:** `src/lib/today.ts` (`dayCount`, `habitCount`, `habitNote`, `freeLeft`, `fixedLeft`, `awakeHours`, `fixedThings`, `stripEvents`, `weekWords`) and `src/lib/server/day-strip.ts` (`dayCounts`, `dayStrip`; both `null` when anything can't be read). The app's layout loader reads both with the person's own sign-in; the strip isn't read for a phone. `waitsToSort` in `src/lib/capture.ts` is the one rule for what waits in To sort (Capture's list and the board's number). `habitDayOf` in `src/lib/server/habits.ts` gives Today and the strip the same habit blocks.
  - **New parts** in `src/lib/components`: `Tile.svelte` (a number, its label, where it comes from), `NextStep.svelte` (the bar), `Seg.svelte` (a switch of a few choices, lit), `StepList.svelte` (a review's steps), `RankEdge.svelte` (needs a `position: relative` row).
  - **Changed parts:** `TaskRow` and `SortRow` (`.rest`, shown by hover, keyboard or `class:show`), `DayBlocks` (half-hour blocks, labels from `stripLabels` in `src/lib/day-blocks.ts` that never overlap, a `mini` mode), `MorningCheckin`, `HabitGrid` (`.wk`, the seven days), `HabitTap` (`row`), `Fold` (`guide`: a step of a review, open or folded by the walk and never remembered), `PageHead` (`inline`: a small action stays beside the name on a phone), `QuickTools`, `SearchBox` (the add line), `ConsoleNav` (the count beside Do).
  - **The one-line add boxes:** `addLine` in `src/lib/forms.ts`, used by Capture, Today, the day planner and the check-in. The save itself is `tasks.capture(db, title, due, onToday)`; Today's form sends `day=today`.
  - **The day's clock:** `minutesNowIn(timeZone, now, dayEndsAt)` in `src/lib/day-blocks.ts` counts on past midnight until the person's day ends (00:30 is 24 h 30). **Left open overnight:** the app's layout loader says which day it was read for (`readFor`), `dayTurned` in `src/lib/days.ts` says when that day is over, and the layout then drops the strip and the count and shows "New day: tap to refresh" in the place of the "Update ready" line.
- **Rules to know before touching these screens** (in `tests/z2.test.ts`, on top of Z-1's below):
  1. An action that leaves a row at rest is hidden by style, never taken out of the page, and "more" is always in sight.
  2. A bar, a block or an edge only repeats what words say.
  3. A stage ends with one `NextStep`: a link, never a second filled button.
  4. The strip and the count write nothing, ping nothing, and show nothing if they can't be read.
  5. A one-line add box uses `addLine`: the box clears, the cursor stays, and a failed save gives the words back.
  6. A "·" at the edge of an `{#if}` loses its space (Svelte drops it): write `{' · '}`.
  7. A list names its rows by an id or by their place, never by their words or times. Two rows of one name stop the whole list from drawing, in the live app too.
  8. Anything that shows "now" on the person's day uses `minutesNowIn` with their own day end, never the plain clock.
- **Tested (25 Dec):** `tests/z2.test.ts` (74, no database) and `tests/z2-db.test.ts` (10, TEST database). The full suite on this PC before the last fixes: **1,414 passed, none failed, 1 skipped** on purpose (the real-AI test): 57 database files in 33 minutes, the 25 others side by side. After the last fixes: the 25 quick files again (527 passed), the 11 database files those fixes touch (194 passed), type check and build clean; GitHub then runs every test on the pushed code. **Seven older checks were changed on purpose**, each with a note beside it: the inventory also reads links handed to a part as options (`tests/frame-inventory.ts`); the To-sort row's buttons (`tests/q1.test.ts`); search now has one way to write, the add line (`tests/y1.test.ts`); and in `tests/z1.test.ts` the layout's one read of today's date, the list of links drawn as controls, the list of allowed green fills, and one height exception that is no longer needed.
- **Clicked through** as Test Alice with a made-up day: the six screens at 390, 360, 820 and 1440 wide, dark and light, roomy and compact; every other screen once at 390 and at 1440 (the shared section heading changed; the timer's page is never shown); the add boxes with the connection cut on purpose; a day with two things at 09:30 and one event held by two calendars; and the page's clock faked at half past midnight and at five past three. No sideways scroll anywhere, and no errors but the ones made on purpose.
- **What the click-through and a last read of the whole change found, all fixed:** see CODE-HEALTH, pass 37. Three of them were in the live app as well: any two things starting at the same minute (events, shifts, Google events, habit blocks) broke "Fixed today"; one event held by both calendars broke the morning check-in, which isn't inside a fold, so all of Today would show "Couldn't show this screen" until that check-in was over; and the strip started a fresh day at midnight. (The first was seen on screen with the live line put back; the other two were read in the live code. Dave's live Today was looked at on 25 Dec, 5 pm: nothing was broken that day.)
- **Measured on a phone (390 by 844), Today with the check-in open, before the plan and now:** the day strip starts at 112 px (it was 149), the first card or number at 178 (it was 251), and the frog is on the first screen. The plan said real content would start "about 80 px higher": the first card did 73, the strip itself 37. **On a PC at 1440 by 900** everything named in the plan is on one screen with six tasks once the check-in is done; while the check-in is open the last task or two is just below.
- **Speed:** the two new reads run beside the layout's others: 0.32 s before and 0.34 s with them on a PC (lookups only, from this PC to the TEST database, the middle of nine), no change on a phone.
- **Not checked:** Vercel's private test version (the browser pane is signed out of Vercel); a real phone or iPad, and a phone's on-screen keyboard with the add boxes; Dave's own data; an iPad on its side.
- **Pictures** (made-up data; on this PC in `.claude/shots/`, not in the repo): `z2-1` to `z2-4` are before-and-after pairs of Today and the week board on a PC and a phone; `z2-after-…` are the rest. **Made-up data:** the same three seed files as Z-1 plus `.claude/seed-clash.ts` (two things at one time, one event on two calendars); wipe all four, and stop the app preview, before any test run. (Tasks typed by hand in the app aren't in the seeds: remove them by title.)
- **Running the tests faster:** the 25 test files that use no database can run side by side in about 17 seconds (`npx vitest --run --fileParallelism --maxWorkers=3` with those files named). The 57 that use the TEST database must stay one after another: they share the same two test people.

**Before that (25 Dec 2026, early morning):** batch **Z-1, "One frame", release 1 of 3: the frame** (the first release under the look-and-flow plan Dave approved in the plan dialog on 24 Dec 2026) is **LIVE since 25 Dec 2026, 5:41 am** (Dave's "Ship it", typed in chat after the ship report). `main` = `8c7fdde`. Live version `1798139461695`. Branch `dev/z1-one-frame`, cut from `8b468e8` (the earlier live `main` `9e16517` plus doc notes). **No database update** (`DB_VERSION` stays 47; TEST and REAL are both on 47), no add-on, no AI, no new alert, no new agent action, no cost. SPEC v0.30.
- **Going live (25 Dec, 5:39 to 5:50 am):** ready check first (the branch's tip was the pushed tip and sat on top of live `main`; GitHub's full run on the branch had passed on 24 Dec, 9:58 to 10:27 pm: type check, build and every test, run 51575495153; no file under `supabase` differs from live). Then the branch was made the live version (pushed alone, a fast-forward from `9e16517`), and Vercel's new version was up about 30 seconds later. The live app was looked at as Dave (look only: the app's own labels, yes/no answers, counts and positions were read, never a figure, and no pictures were taken): 23 of the 27 screens open on the new frame (the four not opened each need a single item or are never shown: the focus screen, a recipe, one invoice, the timer's page). On a PC width the title sits 240 px from the left and 16.2 px under the top of its row on every framed screen measured (Today, Capture, Week board, Day planner, Calendar, both reviews), and Money's own title starts at the same edge; the menu lists the open area's pages with the right one lit; no old row of tabs or links is left; at most one filled button on a screen; nothing scrolls sideways; no "update needed" strip. On a phone width (375): the slim strip shows on Plan's and Body & Mind's pages with the right page lit, the title sits 16 px from the left and 21.6 px down on Today, the week board, the day planner and Food, the bottom bar is there, and Money keeps its own door row. The menu's Money number and the Sort door agreed. All 369 files the live service worker lists are served; the pane's console shows only its usual "service worker" error for outside sites.
- **Timed on the live app** (a whole page from this PC, seven loads each, the middle one): Safety 0.28 s, Search 0.25 s, Week board 0.30 s, Today 0.43 s, Money 0.55 s. The menu's Money number (two short database trips) is inside every one of those, so it holds nothing up. There is no "before" figure for the live app to set beside them.
- **GitHub's run on `main`** at `8c7fdde`: **passed** (25 Dec, 5:40 to 6:10 am Adelaide time, about 29 minutes).
- **Rollback:** not needed. The browser pane was still signed out of Vercel at release time, so Claude could not have rolled back by itself; Dave was told that in the ship report before he shipped.
- **Not checked on going live:** a real phone; an iPad width; any screen with one of Dave's own forms open; the four screens named above.
- **Why:** Dave, 24 Dec, the evening X-2 went live: "now we've got to work on the view, like just the overall look and feel. Let's make it as sidebar whole as possible. The flow of things, just everything needs to tighten up." His answers to four questions: Money's look everywhere; all four gripes (screens don't match, too many tabs and links, wasted space and long scrolling, cluttered rows); all three flows (through the day, getting around, doing things on a screen); and "What would you recommend?" for what "sidebar whole" means. The recommendation he approved: the side menu is the one map of the app, every screen is built from one frame and one set of parts in Money's look, and a PC uses its width.
- **The plan is three releases, each with its own ship report and its own "ship it":**
  - **Z-1 the frame** (this one): the menu map and its counts, the phone strip, the title row, widths, text sizes, the card look for every section and the button rules, on every screen. Nothing moves inside a screen.
  - **Z-2 the day:** Today, the week board, the day planner, Capture and both reviews laid out side by side; calm rows (a tick, the name, one main button and "more"); quick add; one next-step bar for each stage; a small day strip in the PC's top bar; day-strip labels that never overlap.
  - **Z-3 the areas:** Habits, Goals, Food, Workout and the Calendar side by side; Settings as a list with the open section beside it; Safety, Search and Invoices tidied; Money's doors only in the side menu on a PC.
  - **Promised for all three:** every address, every action and what it does, the data, the loop, fold memory, Money's sums and its own parts, alerts, the pause switch and the AI helpers' limits stay as they are. No database update, service, add-on, AI use, alert or cost. No helper gains a power. The pause block is not edited. **Not in the plan:** drag and drop, a side drawer for editing, new charts on Body & Mind, blue for the business outside Money, changes to Money's own screens beyond the frame around them, any change to what a button does. The build notes for Z-2 and Z-3 are in §2.
- **What Z-1 changed (what Dave will see):**
  - **The side menu is the map** (a PC, and an iPad on its side: from 900 px wide). The pages of the area you are in are listed under it. Plan: Week board, Day planner, Calendar. Review: Nightly, Weekly. Money: Dashboard, Sort, Plan, Tax, Invoices, Setup. Body & Mind: Habits, Goals, Food, Workout. A quiet count sits beside Capture (things to sort, as before) and beside Money (transactions to sort, new).
  - **One slim strip on a phone** (below 900 px), under the top bar, lists the same pages. It replaced five kinds of tab and link rows. The bottom bar is as it was. Money keeps its own door row there.
  - **One title row** on every screen: the name, a short line beside it, the screen's own actions on the right, and one small button that folds every section or opens them all (it replaced the "Collapse all · Expand all" line).
  - **One scale:** six sizes of text, two page widths, three heights of buttons and fields (counted before: 31, 7 and 18; and 11 styles of title, 5 kinds of tab and link rows).
  - **Every section is a card** in Money's look (a panel, a thin line, a small capital label).
  - **A filled green button is the one thing to press on a screen** (at most one). The main move in a form is outlined. A chosen option, tab or open panel is lit, not filled. Food's grades are outlines until you pick one.
  - **Names:** "This week" is Week board, "Tasks" (also linked as "All tasks" and "Plan a day") is Day planner, "Scheduled" is Calendar. Every address is unchanged.
  - **Moved, nothing removed:** the day planner's Today/Tomorrow switch and the calendar's month/week controls are in the title row. The rows of links under the titles on the week board, the day planner and the nightly review are now the pages in the menu and the strip.
  - **Money and Invoices** keep their own look. They only start at the shared left edge, and on a phone their side padding is the shared 1rem.
- **Where the code is:**
  - `src/lib/theme.css`, "Part 9: the frame". Text: `--t-title` 1.5rem (1.35rem under 900 px), `--t-fig` 1.25rem, `--t-head` 1rem, `--t-body` 0.85rem, `--t-small` 0.8rem, `--t-label` 0.7rem. Widths: `--page` 52rem, `--page-wide` 84rem, `--page-pad` 1.5rem (1rem under 900 px). Controls: `--ctl` 2.25rem, `--ctl-lg` 2.75rem, `--ctl-sm` 1.75rem (2.75 / 3 / 2rem on a touch screen). Gaps `--gap-1` to `--gap-5`. The chosen state: `--pick-bg`, `--pick-line`, `--pick-ink`. The page frame is `main.page` (wide) or `main.page.narrow`. Every default of the frame is written with `:where(...)`, so a screen's own rule always wins.
  - **Buttons:** a plain `<button>` inside `main.page` is the quiet button and needs no class. Classes: `go` (filled: the one thing to press), `lead` (outlined in the accent: the main move of a form or card), `lg`, `sm`, `ghost` (words only), `danger`. Chosen: `.on`, `aria-pressed="true"`, `aria-expanded="true"`, `aria-current`. Fields get the same defaults. `.ui-label`, `.ui-note` and `.ui-fig` are for labels, notes and figures. Overlays outside the page (the Ask panel, the phone's picker sheet, the More sheet) keep their own complete button rules.
  - `src/lib/components/PageHead.svelte` (new): `title`, `sub`, an `actions` snippet, and the fold-all button (shown when a screen has three or more folds; `src/lib/fold-all.svelte.ts`). `FoldAll.svelte` is gone.
  - `src/lib/components/Fold.svelte`: the card look. Same props, same `data-fold`, same memory on the device, same hook for search.
  - `src/lib/sections.ts`: `PLAN_TABS`, `REVIEW_TABS`, `MONEY_PAGES` (Dashboard plus `MONEY_DOORS`), `LIFE_TABS`, `PAGES_OF` (a menu line and its pages), `pageOn` (which page an address is), `subTabsFor` (the phone strip; none for Money). `ConsoleNav.svelte` lists the open area's pages and the two counts. `SubTabs.svelte` is the slim strip.
  - **Money's number:** `needsSorting` and `SHOWN_MAX` (1500) in `src/lib/money.ts`; `countToSort(db, today)` in `src/lib/server/money/money.ts` (through the person's own sign-in; `null` on any error); the app's layout loader hands it on as `moneyToSort`, and the menu shows nothing for `null` or 0. Money's own loaders use the same rule, so the menu and the Sort door can't disagree.
  - **The tests' helpers:** `tests/frame-inventory.ts` (reads every screen's actions and fixed links), `tests/frame-before.json` (the list recorded at `8b468e8`: 27 screens, 179 actions, 34 fixed links; it is written again only with `FRAME_RECORD=1`, on purpose), `tests/frame-scale.ts` (reads every style rule).
- **Rules to know before touching a screen** (all in `tests/z1.test.ts`):
  1. Outside Money's own parts, a size of text is one of the six, a page width is `--page` or `--page-wide` (set by the frame, never by a screen) and a button or field height is one of the three.
  2. 18 of the 27 screens under `src/routes/(app)` are on the frame: `<main class="page">` or `"page narrow"` with exactly one `<PageHead>`, no `<h1>` of its own, and no row of tabs or links to other pages. The other nine are named in the test: Money's five and the two Invoices pages (Money's header), the focus screen (one centred task) and the timer's page (never shown). A new screen goes on the frame.
  3. At most one `class="go"` on a screen. Any other rule that fills with the accent must be on the test's short list (marks, bars, lamps, four buttons that are each the one thing to press on their own surface, and one sample).
  4. A chosen thing is lit with `--pick-*`, and the lit state must stay readable in all 60 mixes of accent and background.
  5. A new page inside an area goes into `PAGES_OF` (the menu and the strip read it). Every page listed there must be a real screen under that area.
  6. A count in the menu shows only above zero, says its words for a screen reader, and never pulses or pings.
  7. The pause block in Settings is held by its fingerprint. It is safety code: changing it is Dave's call.
  8. Nothing in the app prints raw HTML.
  9. The title row's name sits in a box one control tall, and the row is top-aligned. Don't centre the row: that moves the name on screens whose actions wrap under it on a phone.
  10. A link drawn as a control (a border and a control height) says `box-sizing: border-box` and is on the test's list. Buttons and fields get that from the frame.
- **Tested (24 Dec):** the full suite on this PC, on commit `43f92bb`: **1,330 passed, none failed, 1 skipped** on purpose (the real-AI test); 79 files, 32 minutes. No older test failed, so `tests/p1.test.ts` and `tests/o2.test.ts` are the only two changed on purpose. After that run, seven tests were added to `tests/z1.test.ts` (four checks on rules that already stand, three that hold the last looks' fixes; 34 in the file now) and small style changes were made in five files (eight style lines: three for the title row, two for the timer bar, one each for three links drawn as controls). Then: `npm run check` 0 errors and 0 warnings, and every test file that reads the changed files, run together with every test that needs no database (32 files): **599 passed, none failed**. The whole suite was not run again on this PC after those changes; GitHub's full run on the branch was the check of the final code, and it **passed** (24 Dec, 9:58 to 10:27 pm: type check, build and every test).
- **Clicked through** as Test Alice with a made-up day. **Phone (390 wide):** Habits, Food, Settings, Goals, Workout, Safety, the weekly review, the day planner, the calendar, Today, Capture, a recipe page, the focus screen, Search, the Dev board, Recently deleted, Invoices and Money's Plan, Tax and Setup; no screen scrolls sideways and every title starts at the shared left edge; the More sheet and the Ask panel open and close. **iPad (820):** Today, the week board, the day planner, the calendar, Money. **PC (1440):** a task's edit form open on Today, the dump's category picker and its "more" panel, the calendar's add-event and add-work forms. **Light backgrounds:** Paper with compact spacing on the week board, Food, the calendar and the day planner; Cloud with a blue accent on Today. **Keyboard only, on Today:** all 70 controls show a focus ring; Enter folds a section and Space opens it; Enter opens a task's edit form. **Special states, in a last look:** every framed screen with nothing in it (phone): the empty words show and nothing scrolls sideways. The three notices under the top bar (test version, database update needed, update ready), drawn into the page for a look and taken out again: on the page's left edge on a phone and a PC. A timer running, then stopped with its Undo. **Settings while paused**, pressed as Test Alice on the test database: the block moves up to after Look with its outline, "Switch AI and syncs back on" is filled, and the top bar's light says Paused on every screen (phone and PC, dark and Paper); then switched back on and confirmed (the block is last on the page again). Every section opened at PC width on Settings, Habits, Food, Workout, Goals, both reviews, Safety, Today and the day planner: nothing runs off the page and no text is cut off.
- **Four things the click-through found, all fixed:** on a phone the fold button dropped under a long title (the title and its date now wrap together and the button stays beside them); the main move of a form looked like every other button (it is outlined now); the time and rank drop-downs had bigger text than other fields; the Dev board's section labels had their own size.
- **Three more from the last looks, all fixed and each held by a test:** on a phone the name sat 10 px higher on the two screens whose own actions wrap under it (the day planner, the calendar) than everywhere else; the name's box is one control tall now, so it is at the same height on every screen (measured on six screens: 21.6 px under the top of the title row on a phone, 16.2 px on a PC). The running timer's bar floated in the middle on a PC and an iPad (it matched the old centred pages); it starts at the page's left edge now and is a narrow page wide, and on a phone it still runs edge to edge. The day planner's Today/Tomorrow switch and the calendar's Week/Month switch were 2 px taller than a button (a link does not count its border inside its height unless told to); they do now, and so does Settings' "Connect Google Calendar" link.
- **The menu's Money number, timed:** it takes two short database trips one after the other (your day, then the count): about 0.32 s from this PC to the test database, against 0.16 s for one plain count. Most screens make the same two trips for their own lists at the same moment, so it should not hold a screen up there; on a simple screen it can add one trip. The real measure is the live app, to be timed after go-live. (The layout reads the profile once for the look and `todayFor` reads it again: one read to save when Z-2 adds its count the same way.)
- **Measured on a phone, first real content, before and after:** the week board is about 86 px higher, Food about 55 px, Today about 30 px. The plan's target for all three releases is about 80 px on each; Today is laid out in Z-2 and Food in Z-3.
- **Differences from the plan's build notes (all in the ship report):** body text is 0.85rem (Money's size), not 0.9; the narrow page is 52rem, not 46; Money's pages are listed in the menu already (planned for Z-3; Money still shows its own door row on a PC until then); the classes are `go`, `lead`, `sm`, `lg`, `ghost` and `danger` on plain buttons, not a `ui-btn` family; an open panel's button is lit; the recorded list holds 179 actions (442 counting each screen that uses one) and 34 fixed links over 27 screens, where the plan said "194 action uses"; and the plan said the pause switch is "in plain sight at the top of Settings", which was wrong about today's app: since batch L-0 it is near the top only while paused and the last thing on the page while things are on. Z-1 left it exactly there.
- **Left as they are on purpose, for Z-2 and Z-3** (the list is ADD-LATER 124): rows still show all their buttons; most screens are one column on a PC; the day strip's labels can overlap on a phone and the end label drops under "NOW" late in the day; the day planner's dump rows wrap at iPad width; a logged meal's ✕ sits on its own line on a phone; Goals' "+ Add a goal" and "Let go" are plain rows, not cards; Invoices' title sits lower and its own buttons are still filled; Money shows its own door row on a PC as well as the menu's list; the Dev board's sections are not cards (they hold cards); browser tab titles for the day planner and the calendar still read "Around the Sun".
- **Not checked before the ship report** (what was looked at on the live app afterwards is under "Going live" above)**:** Vercel's private test version (the browser pane is signed out of Vercel); a real phone; Dave's real data; an iPad on its side; every form's open state on every screen; the look parts beyond the ones named above (the other done marks, the other corner and glow choices).
- **Pictures** (made-up data; on this PC in `.claude/shots/`, not in the repo): `z1-1` to `z1-6` are before-and-after pairs of Today, the week board and Food on a PC and a phone; `z1-7` is the week board on a light background.
- **Made-up data for a click-through** (in `.claude/`, not in the repo): `seed-look.ts` (the day), `seed-x2.ts`, `seed-x1.ts --cash`; each takes `--wipe`. Wipe all three, and stop the app preview, before any test run that touches the database.

**Before that (24 Dec 2026, afternoon):** batch **X-2, the plan page and sub-categories** (the second release under the Money redesign plan Dave approved 23 Dec 2026) is **LIVE since 24 Dec 2026, 3:57 pm** (Dave's "Ship it" at 3:54 pm, typed after the ship report; update `0047` run on REAL first and checked: version 47). `main` = `9e16517`. Live version `1798090062235`. SPEC v0.29. `DB_VERSION` is 47: **TEST and REAL are both on 47.** No add-on, no AI, no new alert, no new agent action, no cost. With this, both releases of the Money redesign plan are live.
- **Going live (24 Dec, 3:54 to 4:01 pm):** ready check first (the branch sat on top of live `main`, GitHub's run on the branch had passed, the update's fingerprint matched the file). A look at REAL before anything ran (look only): version 46, the new table not there. Then `0047` was run in the Supabase editor on REAL (the title read the real project; the fingerprint matched in the editor: 4,275 characters, sha256 starts `5a9723e9daae6190`; the answer was "Success. No rows returned"). Checked after (look only, counts only): version 47, the table there and empty, per-person rules on and forced, one policy, the one-level trigger, the name index, a signed-out visitor can't read it, update 47 on the list. Then the branch was made the live version (pushed alone, a fast-forward), Vercel's new version was up about 30 seconds later, and the live app was looked at as Dave (look only: just the app's own labels, yes/no answers, counts and colours were read, never a figure): Plan on both sides (the jobs card, the bar, the three boxes, limit questions; the business side in blue), the dashboard, Sort, Tax, Invoices, Setup (the Sub-categories section is there) and Today all load, with no "update needed" strip and no error. The pane's console shows only its usual "service worker" error for outside sites; the live service-worker file itself answers 200.
- **Seen on Dave's real data on going live (told to him in chat; no figures kept here):** both sides read "short" for December: the month's plan adds up to more than has landed so far that month. That is the plan working as approved (money in is what has landed in that month; money already in the bank from earlier months isn't counted), but it is the first thing he sees, so the going-live report says so plainly and names "money carried over from earlier months" as a possible next step (ADD-LATER 123). Not built. He also has limit questions waiting on both sides ("Use it" / "Keep mine").
- **GitHub's run on `main`** at `9e16517` **passed** (24 Dec, 3:57 to 4:35 pm: type check, build and every test), the same code that had passed on the branch.
- **Rollback:** not needed. The browser pane was still signed out of Vercel at release time, so Claude could not have rolled back by itself; Dave was told that in the ship report before he shipped.
- **This note** is committed on `dev/x2-money-plan` on this PC only. It goes to GitHub with the next release (pushing a text change by itself would start a 30-minute test run).
- **The database:** update `0047_sub_categories.sql` (4,275 characters, sha256 starts `5a9723e9daae6190`) **is on TEST** (run 24 Dec 2026, early afternoon, in the Supabase editor: title checked, fingerprint matched; checked after: version 47, per-person rules on, the table empty). **It is on REAL too** (run 24 Dec 2026, 3:56 pm, after Dave's "Ship it" and before the code: title checked, fingerprint matched, "Success"; checked after: version 47, the table empty). It adds one table (`money_categories`: id, user_id, name, parent_id, created_at), a trigger that keeps the grouping one level deep (`money_categories_one_level`) and the version. It removes and rewrites nothing. Its undo is in the file's header and needs Dave's separate OK.
- **What X-2 is:**
  - **Every dollar gets a job** (Plan → Budget, one side and one month): what has landed is handed out to the three boxes at their limits, what's already spent outside the plan, tax to put aside on what landed, money moved to the other side and savings you have marked. What's left "still needs a job". "Give it a job" has three choices (raise a limit this month, add a one-off cost, mark it for savings); each is a one-off budget line, and each can be taken back.
  - **The three boxes as columns**, with a limit changed where it is shown.
  - **Limits that follow real life:** "You usually spend about … ; your limit is …", with "Use it" and "Keep mine".
  - **Saving up:** each later cost with its month, an amount to put by each month and about what you'd want put by so far, beside what the savings accounts hold; one put-by suggestion a month.
  - **The month stepper** on Plan (`/money/plan?m=2027-01`, up to 12 months ahead).
  - **Sub-categories** (wish 119): one category under another, one level deep, set on Setup.
  - **The dashboard's "spare" line is now the plan's own sum**, so its figure reads lower than before for the same month: it takes off what's already spent outside the plan, tax to put aside, what was paid to yourself and savings.
- **Where the code is:**
  - `src/lib/money-plan.ts`: the sums, plain functions with no database. `monthJobs` (jobs = moved to the other side + tax + the three box limits + what's spent outside the plan + savings; left = in − jobs), `jobsHeadline`, `setAsideLines`, `oneOffsIn`, `usualSpend`, `limitHints` (`HINT_PCT` 10, `HINT_MIN_CENTS` 1000, `usualKey`, `usualKept`), `roundAt`, `savingUp`, `dueFromSavingUp`, `dueNowWords`, `putByWords`, `putByAmount`, `categoryPath`, `nestProblem`.
  - `src/lib/server/money/plan.ts`: `buildPlan` (it reads nothing: it is handed what the loader already read), `sideJobs` (used by the plan page and by the dashboard's "spare" line, so they always agree), `taxLanded`, `monthLines`, `monthBills`, `parentNames`.
  - `src/lib/server/money/plan-actions.ts`: `setLineAmount` (form `lineAmount`), `keepLimit` (kept in `suggestion_dismissals`, kind `bill`, key `usual:<side>:<category>:<usual cents>`), `nestCategory`. All three are registered in `server/money/actions.ts`. Everything else on the board posts to forms Money already had (`saveLine`, `deleteLine`, `lineDue`).
  - Screen parts: `components/money/PlanJobs.svelte` (the jobs card), `PlanBoxes.svelte` (the three columns, limits to check, saving up), `PlanMoneyIn.svelte`. `Work.svelte` shows them at the top of Plan → Budget; the first two sit inside a `{#key}` block on the side and month, so a message or an open panel never carries over to the other side or another month.
  - Sub-categories: `categoryTree` in `money-month.ts` (one level deep whatever the saved rows say; a row carries `children`), `BoxRow.svelte` (listed inside the row on the dashboard), `CategoryBox.svelte` (the path in the pick lists; the value sent is still the category's own name), Setup's fold `money-accounts-categories`, and "Sub-categories" in `search-places.ts` (56 places now). `moveCategory` (the merge on Setup) calls `carryNesting`, so a moved category takes its place in the grouping with it.
  - Loaders: `loadMoney(e, { plan: true })` builds the plan for the month in the address; every Money page also gets `catParents` and `catNames`. `pickMonth` and `MONTHS_AHEAD` (12, in `money-screens.ts`) are shared with the dashboard. `planLine`, `planCounted` and `exactMoney` are in `money-dash.ts`.
- **Rules to know before touching it** (all in `tests/x2.test.ts`):
  1. Money in is only what has landed. Nothing is guessed before it lands.
  2. A row counts at its limit, or at what was spent when that is more: money already spent is never shown as free.
  3. Savings and put-by are budget lines with the flow `transfer`. A one-off one counts in the month it is dated, a weekly-to-monthly one at its month's worth, a quarterly or yearly one only in the months it falls due.
  4. A usual figure is the average of up to three full months before the planned month, never the month we are in. Bill payments are left out and a sub-category is counted under its parent. A month ahead uses the same months as this one (`thisMonth` is passed in).
  5. Saving up: a repeating cost is all there by the end of the month before it falls due (`soFar = cents × (cycle − monthsAway + 1) / cycle`); the month it falls due is the first month of putting by for its next time round. A one-off cost is spread from the month it was added. `putByAmount` (whole dollars from $10 up) is the one figure the words, the box's total and the button all use.
  6. "Falling due this month" (`dueFromSavingUp`) is words only and changes no sum. It is out in the open only when the month isn't finished and either nothing has landed or the plan is short; otherwise it sits under "How this adds up".
  7. Looking back at a finished month, a cost added since isn't listed (`knownBy` in `savingUp`). A finished month is looked at, not changed.
  8. The grouping never rewrites a transaction, a budget line or a rule.
- **Tested (24 Dec):** `tests/x2.test.ts` **63 passed** (the sums worked by hand on a made-up December, the plan's data, the screens' code, the guardrails as far as the code shows them) and `tests/x2-db.test.ts` **20 passed** on TEST (update 0047 and its own rules; the plan as first seen; "Use it" and "Keep mine"; sub-categories; give it a job; guardrail tests 1, 4, 5 and 7). Type check 0 errors, build clean. **The full suite** on Claude's PC against TEST at version 47 (commit `e4af8f5`, 32 minutes): **1,293 passed, 4 failed, 1 skipped** (the skip is the optional live-AI test). The four, all in older tests the earlier runs of chosen files had not included: (a) `tests/x1-db.test.ts` expected the old wording for "a one-off line can't be money in" (a one-off line can now be savings, so the wording changed on purpose; test updated in the open); (b) a second test in that file failed only because the first had stopped early; (c) `tests/n2.test.ts` counted 8 category drop-downs in Money and there are 13 now (the board's three new forms and Setup's two sub-category boxes use the same drop-down; count updated in the open); (d) a real find, `tests/n0.test.ts` ("everything folds"): a section heading had been put above the older lists on Plan, outside a fold. It is a plain label now, like the board's own. After those: the 15 test files the fixes touch (every file that reads the plan page's code, the two changed older tests and both X database files) **434 passed, none failed** (7 minutes; `tests/x2.test.ts` 63, `tests/x2-db.test.ts` 20, `tests/x1-db.test.ts` 31, `tests/n0.test.ts` 16, `tests/n2.test.ts` 7). Then one more small fix (the savings wording, under "Also fixed" below) and the same 15 files again: **433 passed, 1 failed.** That failure was an older guardrail test in `tests/x1-db.test.ts` (test 4, a planted instruction in bank text) and it was about order alone: its `rows` helper sorted by saved time only, two made-up rows saved in one go share that time, and the database handed them back the other way round on the second read. The rows were identical and nothing in the app was wrong. The helper now settles ties by id (the two before-and-after lists in `tests/x2-db.test.ts` got the same care), and both database files then **51 passed, none failed** (`tests/x1-db.test.ts` 31, `tests/x2-db.test.ts` 20). Type check 0 errors, build clean. The full suite was not run again on this PC after these fixes; GitHub runs all of it on the pushed commit, and that result is in the ship report and in the note written after shipping. Changed on purpose, in the open: `tests/x1.test.ts` (the dashboard's "spare" line is the plan's sum, with new hand-worked figures; Plan is a wide page; a category and its own sub-category are not offered as doubles), `tests/x1-db.test.ts` (the one-off line wording; its `rows` helper gives a fixed order), `tests/n2.test.ts` (13 category drop-downs), `tests/y1.test.ts` (the same `<main>` line), `tests/backup.test.ts` (the round trip now carries two pairs of sub-categories); `tests/n0.test.ts` gained a comment only.
- **Clicked through** as Test Alice with made-up data, at PC (1280) and phone (375) width, dark and one light background: mark it for savings, add a one-off cost, raise a limit for this month, take one back (both answers), "Use it", "Keep mine", a limit changed inside a row, "Add it" for the put-by, a date saved on a later cost, a limit given to a category that had none, the business side in blue, a month ahead with a big cost in it, a finished month, the dashboard's "spare" line against the plan's, Setup's Sub-categories (put one under, take it out), search finding "Sub-categories", and the Bills and subscriptions tab still loading as it was. The made-up rows were wiped from TEST afterwards; `.claude/seed-x1.ts --cash`, `.claude/seed-y1.ts` and `.claude/seed-x2.ts` (not in git) put them back, `--wipe` clears them.
- **Ten things the click-through found, all fixed and tested:** (1) "Take it back" removed a line in one tap, and a second tap on another button landed on it after the page moved: it asks first now. (2) A limit changed with one press didn't say what it had been. (3) The put-by suggestion said "$296" and added $295.83, and said "$3" for $2.50. (4) Saving up contradicted itself ("put by $70.83 a month… you'd want about $0 put by"): the sum was a month behind. The plan's appendix said $585 three months out for $780 a year; it is $650. (5) A month a big cost fell due in read "short" with no word about why: the "Falling due" note. (6) A saved message stayed on screen after switching sides. (7) "AI tools (AI tools)". (8) Setup's two pick lists kept their values after a save. (9) On a phone, Plan's title was pushed to the far right. (10) Looking back at a finished month listed costs that were only added since, as if you could have been putting by for them then.
- **Also fixed on the way:** a savings account with no balance yet read "holds $0", a figure nobody gave (seen on a last look after the made-up rows were wiped, an empty state the seeded click-through never showed): it says "no balance yet" in words now, and the plan's savings total is null, not 0, until one has a balance; the jobs legend rounded each part, so the parts didn't add up (they are shown to the cent now); a month that hasn't started was planned from an average that included the unfinished month, which also made the live dashboard's "a usual month brings in about…" line wrong for months ahead.
- **The board doesn't fold away.** Like the dashboard, the plan board (the jobs card, the three columns, money in) is built as drawn in the approved plan: its rows open and close, its cards don't fold. Every older list under it is still a fold, so "Collapse all" closes everything below the board. In the ship report as a thing to know.
- **Known limit, not built (in the ship report):** in the month a saved-for cost falls due, the plan counts it in full against that month's own money, so the month can read "short" while the money sits in savings. The app doesn't track which dollar is for what. A "use savings for this" job would be new scope.
- **Not checked:** a real phone; Dave's real data (the plan was seen with made-up data only); tablet width on its own; "short of the plan" with money landed in the month we are in (it was seen for a finished month and for a month ahead).
- **Small differences from the plan as approved, for the ship report:** the put-by suggestion and its button sit in the jobs card, and the saving-up list shows the same figure as its total; limit questions sit in a "Limits to check" card at the top of the Everyday column; "Keep mine" answers are kept in the table the quick checks already use (no new table); Plan is a wide page with the older lists two across underneath; the saving-up sum (4 above).
- **The restart timer** Dave asked for on 24 Dec (a session timer that nudges Claude every 20 minutes in case a usage limit stops the work; it approves nothing) was deleted when the X-2 ship report went out (24 Dec, 3:50 pm).

**Before that (24 Dec 2026, morning):** batch **Y-1, "Find your way"** (the Invoices door, a search that takes you there, the business in blue) is **LIVE since 24 Dec 2026, 11:36 am** (Dave's "Ship it" at 11:26 am; `main` = `ee02ac9`, the same commit GitHub passed on the dev branch; no database update; Vercel built the live version in under a minute). Branch `dev/y1-find-your-way`, cut from `ad6527e` (the live `main` before it, `3ea2117`, + the 23 Dec handoff note + the cash-and-allowance change below). Plan approved by Dave in the plan dialog on 24 Dec 2026 (the same plan file as the Money redesign, `concurrent-nibbling-heron-of-da67b50a…` in Claude's plans folder; its appendix keeps the parked X-2 plan). SPEC v0.28. **No database update** (`DB_VERSION` stays 46; REAL and TEST are both on 46), no add-on, no AI, no new alert, no new agent action.
- **How it went live (24 Dec, 11:36 am):** ready check (the branch tip was the commit GitHub passed, sitting cleanly on top of live `main`), then the tested branch became `main` (a fast-forward, pushed alone after Dave's "Ship it"). Vercel finished the live build 27 seconds later. **Looked at the live app as Dave, look only:** the 15 main pages all answer (Today, Plan, the week board, Calendar, Habits, Goals, Food, Money and its four doors, Invoices, Search, Settings); Money shows five doors; typing "inv" in the top bar's box lists five places with Invoices first, and the down arrow then Enter opens Invoices, which shows the doors and "← Money"; the dashboard's business side reads blue (`#5b8def`) and Personal green; Sort opened on the business side by address turns blue and leaves the device's remembered side alone; Tax has no side colour; the suggestions address answers signed in and refuses (401) signed out; every one of the 365 files in the live service worker's list is served. **Not checked on live:** a result landing on one of Dave's own things (the look stopped at places and counts), a real phone. The browser pane was signed out of Vercel, so Claude could not have rolled back by itself; Dave was told before he shipped. GitHub's run on `main` at `ee02ac9` **passed** (12:14 pm).
- **Why:** Dave, the morning after X-1 went live: "I don't know what my invoice tab is anymore… Invoice tab's missing", "the search is broken. I need the search to be anything I search should take me to the right place. And… it should autofill based on what I'm typing, if that's possible", "I would like [the business] to be in blue. Everything for like the green bar should be blue… color differentiation as far as anything that's business when I'm in my money tab", "we'll work on the budget later". So: these first, then back to the plan page (X-2).
- **Invoices is a door again:** `MONEY_DOORS` in `src/lib/money-screens.ts` has five (Sort · Plan · Tax · Invoices · Setup; `doorFor(pathname)` says which door a page sits behind). The header (title, "← Money", the month stepper, the doors) moved out of `money/+layout.svelte` into `components/money/MoneyHead.svelte`, shown by that layout and by the new `src/routes/(app)/invoices/+layout.svelte`. The invoices pages themselves are untouched; the print page sits in `(print)` and is unaffected.
- **Search, how it is put together:**
  - `src/lib/search-places.ts`: the app's own places (`PLACES`, 55 of them, 30 open at a section; `findPlaces`: every typed word must start a word of the name or its extra words, names first, up to `PLACES_MAX` 5). Matched on the device. **A new page or fold worth finding gets a line here**; a test checks every address has a page and every fold named is on it.
  - `src/lib/search-links.ts`: where each kind of result lands (`taskHome`, `eventHome`, `habitHome`, `goalHome`, `pantryHome`, `shoppingHome`, `billHome`, `budgetLineHome`, `transactionHome`; `landOn` builds the address, `askedToShow` reads it, `calendarDay` names the month as well as the day, because the calendar shows the month it is asked for). A task is looked for where it is today: the day plan, tomorrow, the Dump, the week board (also its Done column) or the calendar.
  - A result's address: `show=<id>` (the row carries `data-hit="<id>"`) and `fold=<key>[,<key>]` for the sections around it. In Money also `side=personal|business` (for that visit only: the device's remembered side is left alone) and `find=<words>` (Sort: fills the list's own filter and switches to One by one).
  - `src/lib/show-hit.ts` (`showHit`, called from the app layout's `afterNavigate`): looks for the row (it retries for about a second while the page draws), sends an `ats-reveal` event so folds and the phone's side switches open (`onReveal`; `Fold.svelte`, the Plan page, the week board), opens any `<details>` around it, scrolls it to the middle (or, when it is too tall for the screen, to the top, just below the bar) and outlines it (`.hit-now`) for 4 seconds. With only `fold=`, the section is opened and scrolled to. Nothing is pressed, saved or remembered.
  - `src/lib/server/search.ts`: 11 groups (Tasks, Calendar, Habits, Goals, Recipes, Pantry, Shopping list, Invoices, Bills, Budget lines, and new: Transactions, by the bank's words or the category, newest first, `HISTORY_DAYS` back so a result is always on the Sort page; the side comes from the account, a pocket follows the account it sits in). Text that reads like an instruction is marked `flagged` with `looksLikeInstructions` (a plain pattern check that lives in `server/ai/dump-sorter.ts`; it is the only thing search imports from the AI folder and it calls nothing).
  - `src/routes/(app)/search/suggest/+server.ts` (GET only, signed in or 401, `cache-control: no-store`) and `components/SearchBox.svelte` (the top bar's box on a PC, the big box on the phone's search screen: places at once, your things after `SUGGEST_PAUSE_MS` 150 ms, up to `SUGGEST_MAX` 8; up, down, Enter, Esc or a tap; a plain GET form underneath, so Enter with nothing picked runs the full search).
  - Rows marked with `data-hit`: `TaskRow.svelte`, `SortRow.svelte`, `GoalCard.svelte`, and the rows on Plan (day and Dump), the week board, Habits, Calendar, Food (pantry, shopping) and `money/Work.svelte` (bills, budget lines, transactions). A recipe and an invoice have pages of their own.
- **The business in blue:** all in `src/lib/theme.css`. `--biz` (dark backgrounds `#5b8def`, light `#2f5fd0`), `--pers` (= `--ok`), `--pers-ink` (green lettering; a deeper shade on light backgrounds), `--pers-on` / `--biz-on` (the square on a chosen button, which is drawn the other way round). The scopes `.money-desk .side-personal` and `.side-business` set `--side`, `--ok`, `--data` and `--in-ink`, so everything inside a side that was green for "on track" takes that side's colour and orange and red are untouched. With no side (Tax), `--data` and money in are the text colour: **blue only ever means the business.** `.side-edge` is the 4 px top edge on a side's cards, `.side-mark` the small square by its name. Used by `Scoreboard`, `MiniScore`, `ViewsCard`, `AccountsCard`, the dashboard's phone switch and key line, the Personal | Business switch and `<main>` in `Work.svelte` (Sort and Plan only), the Invoices door and the Invoices header.
- **Also in this release: cash is kept out of the weekly allowance** (commit `ad6527e`, Dave 24 Dec: "let's just keep the cash out of it"). `allowanceWeek` in `money-month.ts` now leaves out every move between your own accounts, cash for your wallet included; the line under the allowance says so when there is a cash account. This replaces X-1's cash rule "the withdrawal counts once". A withdrawal nobody has pressed on still counts, as the ordinary payment it is.
- **Tested (24 Dec):** `tests/y1.test.ts` **50 passed** (places; where every kind of result lands; suggestions; the five doors; the blue rule) and `tests/y1-db.test.ts` **14 passed** on TEST (transactions found and landing on the right side; every result passing the Sort list's own filter for the words in its link; Bob finds nothing of Alice's through results or suggestions; a planted instruction in bank text comes back as plain text with its warning mark and changes nothing; `%` and `_` are plain characters). Type check 0 errors, build clean. **The full suite on this PC: 75 test files passed and 1 skipped; 1,211 tests passed, 1 skipped, none failed (30 minutes).** That run was before the five fixes below. After them: the 15 test files that read the changed files (**372 passed**, the database ones on TEST: `look`, `n1`, `n2`, `n3`, `o1`, `o2`, `q1`, `q2`, `r1`, `u1`, `v1`, `w1`, `x1`, `y1`, `y1-db`), the type check (0 errors) and the build. **The full suite was not run again on this PC after the fixes: GitHub runs all of it on the pushed commit.** Changed on purpose, in the open: `tests/q2.test.ts` (links carry `show=`, the box is `SearchBox`), `tests/w1.test.ts` and `tests/x1.test.ts` (four doors became five; the header is `MoneyHead`; the plain blue became the business blue, with new contrast checks for blue and green lettering), `tests/money-screens.ts`.
- **Clicked through** as Test Alice with made-up data, at PC (1280) and phone (375) width, on a dark and a light background: the five doors and "← Money" from Invoices; typing "inv", "rent", "alerts" and a shop word, picking by keys and by tap, Esc, Enter by itself; results landing on the right row, opened and outlined (seen at both widths: a bill, a budget line, a bank transaction on each side, tasks in today's plan, tomorrow's, the Dump, the Someday shelf, the week board and its Done column and the calendar in another month, a task finished three weeks ago, a calendar event, a habit that is on and one that is off, a goal, a pantry item and a shopping item); a transaction found by five words and one found by a word typed with an apostrophe, both on the filtered Sort list; the Personal | Business switch still working after landing, with the device's remembered side left alone; the suggestions list clearing when its request fails (made to fail on purpose), with Enter still searching; the business side blue and the personal side green on the dashboard, Sort and Plan, with orange and red reading the same. The colour checker (blue beside orange and red): the light set passes every check; the dark set passes colour-blind separation and contrast and fails only the "lightness band" for the green and the orange, as X-1's set did (status colours, always with an icon and words). Blue lettering measures 5.1 to 1 or better on all six backgrounds.
- **Not checked:** Vercel's private test version (the pane's Vercel sign-in had run out again; address `around-the-sun-git-dev-y1-find-your-way-de-villiers-digital.vercel.app`); tablet width on its own (PC and phone only, as the plan said); a real phone. An orange and a red bar were seen on both sides (a made-up fuel payment took the personal Car line to 91%). The made-up click-through rows were wiped from TEST afterwards; `.claude/seed-x1.ts --cash` and `.claude/seed-y1.ts` (not in git) put them back, `--wipe` clears them.
- **The TEST database was put back to version 46 (24 Dec).** The parked X-2 work had run `0047` on TEST, which left TEST one update ahead of every other branch. Five tests (`o1`, `o3`, `o4`, `p1`, `p2`) compare the database's version with `DB_VERSION` exactly, and `tests/backup.test.ts` wants every table with a `user_id` on the backup list, so Y-1's run would have failed on them, here and on GitHub (same TEST database). Claude looked first (version 47, 47 on the update list, no sub-category rows), then ran a guarded put-back in the Supabase editor on TEST only (title checked, fingerprint matched, and the script stops if the table holds any row): the empty `money_categories` table and its one-level check function were dropped, `app_db_version()` went back to 46 and 47 came off the update list. Checked after: version 46, 46 updates, no table. REAL was never touched. **When X-2 resumes, run `0047` on TEST again first** (done the same afternoon: TEST is on 47 again, see the X-2 entry above). Lesson: a parked branch's database update has to come off TEST while another branch ships (see §13, 20).
- **Where the plan page (X-2) was parked** (picked up again the same afternoon and finished: see the X-2 entry above; the rest of this line is how it stood that morning)**:** commit `7d60644` on `dev/x2-money-plan` (this PC only, never pushed; it does not type-check yet). Done there: the `0047` file, sub-category folding in the month sums, the plain plan sums (`src/lib/money-plan.ts`), the server pieces (`plan.ts`, `plan-actions.ts`, `money.ts`, both loaders). Left: `MONTHS_AHEAD` into `money-screens.ts`; `DashSide.jobs` and `planLine`; the two plan actions into `moneyActions`; `DB_VERSION` 47; the backup list; the plan board on screen, sub-category rows in `BoxRow`, path labels in `CategoryBox`, a Sub-categories fold on Setup; `tests/x2.test.ts` and `tests/x2-db.test.ts`; the full suite, click-through, docs and ship report. It needs rebasing onto Y-1 once that is live (both touch `Work.svelte`, `money-screens.ts` and `theme.css`). The whole approved X-2 plan is in the appendix of the plan file.
- **Five fixes before shipping (24 Dec), three from reading the code through and two from the last click-through:** (1) a transaction's link now holds the words as they were looked for (`wordsAsSearched` in `src/lib/search.ts`: the first four, with the signs the lookups drop gone), and the Sort list filters with one shared rule (`hasEveryWord`), so a result is never hidden by the filter it opens with; (2) a task finished in an earlier week opens the calendar on its due day or its planned day (`taskHome`, which also reads the Done column's real cut-off: finished since the day before this week began); (3) a failed suggestions fetch clears the older list (`SearchBox.svelte`); (4) **the calendar hides a finished task on the day it was planned for** (it shows on its due day only), so fix 2 landed on an empty day on screen: the calendar now shows the one task the address asks for (`asked` in `calendar/+page.svelte`; with no `show=` it is exactly as before); (5) on a phone a bill or budget line opened by a result is taller than the screen, and centring it hid its name under the top bar: a row too tall for the screen now starts just below the bar (`showHit`, `scroll-margin-top` on `.hit-now`).
- **Found, not built (told to Dave in the ship report):** search doesn't look at events copied from Google Calendar (only the app's own `events` table; needs its own small plan: outside text, and the copy's ids change on every sync); typing an apostrophe can hide a result (`likePattern` drops it; that function is guardrail code, so it needs his OK); a finished task that never had a day or a due date (ticked straight from the Dump) is on no screen, so its result opens the board's Done column with nothing outlined (a "finished" list would give it a home: wish list 122); the browser tab's title can keep the last page's name (only some pages set one; older than Y-1; CODE-HEALTH pass 34).
- **Small differences from the plan as approved, for the ship report:** a task result lands where the task is today (six possible places) rather than on one list; calendar links name the month as well as the day; green lettering on light backgrounds got its own deeper shade and the squares on chosen buttons their own shades (contrast); the phone's search screen shows the suggestions under its own box (the top bar's box is PC only, as before); the Invoices pages got their own tab title. One wording gap, told to Dave after the release: the plan's "It works when" line said typing "inv" and Enter opens Invoices; as built (and as the plan's own picture said) Enter by itself opens the full results page, with the place first, and the down arrow then Enter, or a tap, goes straight there. If he wants Enter by itself to open the first suggestion, that is a small change with its own OK.
- **GitHub's run on `main` at `3ea2117` (X-1) passed** (seen 24 Dec).

**Before that (23 Dec 2026, night):** batch **X-1, the Money dashboard and cash**, is **LIVE since 23 Dec 2026, about 7:55 pm** (Dave's "ship it"; update `0046` run on REAL first and checked: version 46; `main` = `3ea2117`, the same commit GitHub passed on the dev branch; Vercel built it in under a minute; the live app was looked at as Dave, look only: the dashboard and all four working pages load, old tab links land on the right page, no red strip, 18 quick checks waiting for him). Built on branch `dev/x1-money-dashboard`, on top of W-1's tip `1491f8d`; plan "Money redesign: one dashboard, three boxes, green / orange / red" approved by Dave in the plan dialog on 23 Dec 2026, plan file `concurrent-nibbling-heron-of-da67b50a…` in Claude's plans folder; it covers X-1, then X-2 the plan page, **each with its own "ship it"**; the aim is X-1 live before Fri 2 Jan 2027).
- **The database:** update `0046_cash_and_one_off_costs.sql` **is on TEST** (run 23 Dec 2026 about 6 pm, after Dave signed in to Supabase in the browser pane; 2497 characters, sha256 starts `ecbcad51919f6b8e`, matched in the editor; checked after: version 46, Cash and one-off allowed, the bills' list untouched, `next_due` is a date). **It is on REAL too** (run 23 Dec 2026 about 7:50 pm, after Dave's "ship it" and before the code went live; same fingerprint matched in the editor; "Success"; checked after with one look-only query: version 46, 46 on the update list, Cash and one-off allowed, the bills' list untouched, `next_due` is a date, and none of his rows changed). `DB_VERSION` is 46 in the code. `tests/x1-db.test.ts` is in git and passes.
- **Signing in:** the pane's Supabase sign-in runs out every so often (it held this batch up for hours). At the start of any batch with a database update, check the Supabase tab and ask Dave to sign in straight away. On 23 Dec the dashboard also showed a notice that Supabase's Terms of Service change on 1 Jan 2027: Claude did not click it; Dave has been told.
- **What X-1 is:** Money opens on one dashboard (`/money`, `loadDashboard` in `server/money/dashboard.ts`; sums in `src/lib/money-month.ts`, words in `money-dash.ts`, parts in `components/money/`): Personal and Business side by side, each "spent of budgeted this month" with three boxes that open (Bills, Everyday, Now and then), green / orange / red (`--ok`, `--warn`, `--over`, plain `--data`), four views (Over or under, Where it went, Pace, In and out), Coming up, accounts with Cash, quick checks. The six tabs are four working pages (`/money/sort`, `/money/plan` with `?tab=bills`, `/money/tax`, `/money/setup`; one file `Work.svelte` behind thin route pages; old `?tab=` links redirect, `OLD_TAB_HOME` in `src/lib/money-screens.ts`). Cash (`server/money/dash-actions.ts`): Spent cash, Count it, "This was cash for my wallet" / "Not cash" on withdrawals; typed records only, through the gated actions the money helper already has (no new entry in the registry).
- **Nine cash rules to know before touching it** (all tested in `tests/x1.test.ts`; the database side in `tests/x1-db.test.ts`): (1) `cashExpected`: on the day of a count the app only ever takes cash off, never adds it (money in dated the count day is taken as already counted), so a wrong guess shows as "more than expected" (a message), never a shortfall to record as spending. (2) `cashOutOffers`: a withdrawal is offered when it is not sorted yet (last 60 days), or already filed under a category on or after the day the first cash account was added (a rule may have filed it; left alone it would be counted twice). Never offered: transfers, splits, other currencies, and any answered "Not cash" (`notCashKey`, kept with the other "don't suggest again" keys). (3) **The app never decides by itself that a cash row is a move between accounts:** `linkTransfers` hands the cash accounts to `findTransfers(txs, leaveOut)` and `applyTransferRules` skips them (`cashAccountIds` in `server/money/money.ts`), so a $50 cash purchase can't be matched with an unrelated $50 coming into a bank account and dropped from the sums, and a "counts as a transfer" rule on a word like "cash" can't swallow typed cash. Only "This was cash for my wallet" (which marks both halves by hand, through the gate) or the transfer switch on Sort does it. This touches the shared import path, but only for accounts whose job is `cash`, which don't exist before X-1. (4) **Saving the cash account on Setup is not a count:** its form there has no balance box (it links to Count it), and `saveAccount` leaves `balance_cents` / `balance_at` alone when a cash account comes back with the figure it already has (`sameCashCount`); without that, a new nickname would have stamped the count "now" and forgotten the cash spent since. `countCash` writes the count itself, so counting the same figure twice is still a fresh count. (5) **Cash is never read from a bank:** `linkAccount` (`bank.ts`) refuses a cash account before changing anything, `saveAccount` refuses to make a bank-linked account Cash (`readByBank`), and Setup's "Link to…" list leaves cash out. (6) **The Spent cash form is never cleared wholesale** (`CashForms.svelte`): `CategoryBox` keeps its own choice, so a whole-form reset left the screen showing "Sort it later" while the last category was still being sent. The amount, words and category are cleared by name, the box is made afresh (`{#key round}`), and the day stays where it was put. **Never put a clearing form (`addForm`, a plain `use:enhance`) around a `CategoryBox`.** (7) **The week's allowance still counts cash taken out** (`allowanceWeek` in `money-month.ts`): a withdrawal from the spending account that went into Cash (found by the cash record's own mark, `cashRef(txId)`, and its amount) still counts, once; what the cash buys is not counted there again. Before this, pressing "This was cash for my wallet" would have handed the money back to the allowance. (8) **What reads as cash out** (`looksLikeCashOut`): "ATM", "cash out", "wdl", or "withdrawal" with "cash" in the same text. The plain word "withdrawal" alone does not count: some banks write it on ordinary online payments and transfers (found by counting, look only, on REAL). (9) **A count's difference is never dropped or doubled** (`countCash` in `dash-actions.ts`): the difference is a typed row, and the import skips a typed row with the same day, amount and words as one already there. So when that happens `countCash` reads the figure again: a shortfall that still stands is a NEW difference (a second count that day, short by the same amount) and gets a row of its own ("Cash spent, not recorded (2)", up to 9 a day); no shortfall left means the same press arrived twice, and nothing more is added. The count is then stamped after the newest difference row of the day, whoever added it, so none is taken off the new count again.
- **Tested (23 Dec, night):** the full suite against TEST at version 46, on commit `d277ddc`: **1,147 passed, 1 failed, 1 skipped** (29 minutes). The one failure was a database test whose made-up bank text used the plain word "withdrawal", which cash rule 8 no longer offers; its text now reads as cash out. After that fix and cash rule 9: the type check (0 errors), the build, `tests/x1.test.ts` with `tests/look.test.ts` (**120 passed**) and `tests/x1-db.test.ts` (**31 passed**). **The full suite was not run again on this PC after those two changes: GitHub runs all of it on the pushed branch.** Clicked through as Test Alice with made-up data at PC (1280), tablet (768) and phone (375), dark and a light background: the dashboard, each box, each view, the month stepper, the quick checks, all four working pages, old links, and cash end to end (add, spend, count with a gap, the same shortfall twice in one day, cash out of an ATM, "Not cash", the Setup row), a one-off cost and a due date on a line. **Not tried on screen:** filing the "Cash Spent" group on Sort after a count (Sort's own flow, unchanged). The made-up click-through data was wiped from TEST afterwards; `.claude/seed-x1.ts` (not in git) puts it back (`--cash` adds the cash rows, `--wipe` clears it).
- **How it went live (23 Dec, night):** the branch was on GitHub at `3ea2117` and GitHub's full run passed on it (type check, build, every test). Vercel built its private test version (`around-the-sun-git-dev-x1-money-dashboard-de-villiers-digital.vercel.app`), but it was **not opened**: the browser pane's Vercel sign-in had run out, and Dave shipped without it (so a rollback from the pane would not have been possible; none was needed). Ship report in chat → Dave's "ship it" → 0046 on REAL → the branch became `main` → the live version changed within a minute → looked at as Dave.
- **One thing seen on the live check, not a fault of the app:** the pane's console says the service worker could not be registered ("unknown error when fetching the script"). In the pane that happens for ANY service worker file on an outside site, even one that does not exist (on localhost a missing file gives the normal "404" message and the real one registers). From the server's side the live file is fine: it answers 200 with the right type also when asked the way a browser asks for a service worker, it parses, and all 352 files it lists are served. So: the pane cannot be used to check the live service worker; a real browser or Dave's phone can.
- **After that:** GitHub's run on `main` at `3ea2117` passed (seen 24 Dec). X-2 (the plan page) was started on `dev/x2-money-plan` and then parked on 24 Dec for batch Y-1 (see the 24 Dec entry above). Dave still has to sign in to Vercel in the pane before the next release.
- **What a look at REAL showed (23 Dec, counts only; nothing changed, no figures taken):** no cash account yet and nothing waiting on Sort; most bills have no due date in the app yet, so "Coming up" starts thin and the first-time quick checks are a longer list than a handful (mostly "when is this yearly cost due?"); the plain word "withdrawal" is not a cash word in his bank text (rule 8 above); half the pockets under his currency cards are in dollars (so the fold says "pockets" unless every one is another currency).
- **Differences from the approved plan, to list in the ship report:** the four working pages share one file; a side's orange always comes from a box, and row words tell "close to the limit" (90%) from "heading over" (pace); Now-and-then rows never go orange; a bill with no due date that comes monthly or more often gets its usual month's worth as its limit, flagged "no due date set"; a count that finds more cash than expected only gets a message; the week strip's "Look" step became "Cash"; "Bills due" moved to Plan › Bills, "Projections" to Plan › Budget, "Moved between your own pockets?" to Sort; near-double names use a small list of same-meaning words and are a fold on Setup (Keep A / Keep B, asked once, "Not doubles"); the pace chart's today marker is a square; the dashboard writes whole dollars (exact cents on hover); "don't suggest again" reuses the bills' dismissal kind with prefixed keys; a business ATM withdrawal moved into personal Cash shows as a plain transfer, not "paid yourself"; the budget-line form gained a due date and "One-off (on a date)"; `BarChart.svelte` is gone (the drawing's graphs are drawn differently); "It's paid another way" also clears a bill with no statement words; the light-background orange is `#d07000` (the plan said `#d97706`; changed for contrast); amounts on the working pages use the number typeface and money in is the plain blue; one name for a category typed two ways; on a phone both totals come first and the strips sit two by two; the two drawn graphs follow their width; the projections table scrolls in its own box on a phone (that overflow was already live from W-1); `?tab=overview` stays on `/money`; the three cash rules above; the answer to a press on a withdrawal is kept in the cash block (`keepFormThen` in `forms.ts`), because the row it was pressed on goes away; a withdrawal moves into Cash whole, so **a card payment that was part shopping, part cash out can't be divided yet** (say so; offer it as a wish-list item). **Added on the last day (23 Dec, night):** Setup shows cash's "last count" and a link to Count it, not a balance box; a cash account can't be linked to the bank feed and a bank-read account can't become Cash; after a cash spend is added the day stays where it was put (the amount, words and category clear); the week's allowance line counts cash taken out for the wallet and says how much; the plain word "withdrawal" is not offered as cash; pockets are called "other currencies" only when every one is; the category chooser has the same border as the boxes around it (Sort and Plan too). **A choice for Dave to overrule:** the allowance counts cash when it leaves the spending account, not when it is spent, so cash he already had at home never counts against it.
- **Found in passing, not fixed (outside this plan):** `src/lib/components/FoodList.svelte` still uses `data-sveltekit-noscroll` / `keepfocus`, which this SvelteKit (3.4) no longer reads, so the food list jumps to the top when a letter or page is picked. The replacement is `data-sveltekit-reset="false"`. Tell Dave; it is a one-line-each fix for a clean-up.

**Before that (22 Dec 2026, night):** batch **W-1, Money revamp stage 1**, is **LIVE since 23 Dec 2026** (Dave's "Ship it"; `main` = `99977e6`; no database update; Vercel built it, signed-out pages answer; GitHub's run on the same commit passed. Built on branch `dev/w1-money-revamp`; plan approved by Dave 22 Dec; SPEC v0.26). **Dave still to look at it on his real data.** Dave asked for the whole Money revamp (ADD-LATER 120) overnight; it is split into four stages and only stage 1 is approved.
- **What changed:** Money pinned in the menu (`PINNED` in `sections.ts`, `ConsoleNav.svelte`: phone bar after Review, side menu under the stages); "This week's money" strip (`moneyWeekSteps` in `money.ts`; fold `money-week`); Transactions has "By shop" beside "One by one" (`groupByShop`, `suggestCategory`; page actions `categoriseMany` / `undoCategoriseMany`, server `categoriseMany` runs `money.categorise` per row through the gate, max 100 a press); graphs on the Dashboard (`BarChart.svelte`, `weeklyInOut`, `budgetVsActual`); Overview is now labelled Dashboard (id still `overview`); tax label "Other income (not taxed)"; a one-line description under each view.
- **Tested 22 Dec:** `tests/w1.test.ts` 27 passed (sums, nothing-lost list, guardrail tests 1, 4, 5, 7 on TEST); type check and build clean; full suite 1,005 passed, 1 skipped, 2 failed on the first run (a round step number against the no-pills rule, and a count of category boxes), both fixed and those files re-run green. Clicked through as Test Alice with made-up data at PC and phone width: menu, strip, a shop filed and undone, the three graphs, every old view opened.
- **Not proven:** an exact 375-wide phone (the pane emulated 431 wide; six bar spots measured 72 px each with no overflow); Dave's real data (shop grouping depends on his banks' text).
- **Next stages (each needs its own plan and OK):** 2 nested categories (119), near-double tidy, budget lines following real payments, changing income; 3 renewal dates (118) and cash (110); 4 talk-back (AI cost, propose-then-confirm).
- **Also 22 Dec, seen and not fixed (Dave: "Not now"):** Google's weekday "Home" working-location entries and declined events are copied into the calendar.

**Before that (22 Dec 2026, afternoon):** batch **V-1, the app tells you when a bank stops coming through**, is **LIVE since 22 Dec 2026** (Dave's "ship it"; no database update; `main` = `efec708`; Vercel built it, signed-out pages answer. **U-1 and V-1 are both live; REAL and TEST are on 45.** Built on branch `dev/v1-bank-health`, on top of U-1; plan approved by Dave 22 Dec; SPEC v0.25). **To do after his next daily bank read:** look (only) at `bank_connections.found` on REAL to see whether BankSync's real answer carries `fresh_at` and, when a bank is next flagged, `bank_state`. Next builds: plans for ADD-LATER 113+115, then 112+111, 116, 117, 110; the Money revamp (120, with 118 and 119) when he asks.
- **What changed:** `bankHealthOf()` and `BankState` in `sources.ts` (a known code and a date from BankSync's list of banks; `fresh_at` from `balanceAsOf`); `sync()` in `bank.ts` keeps them in `found` and adds "N banks need attention" to its note; `bankProblems()` in `money.ts` (pure) makes the lines; `moneyGlance().bankFixes` (Today, sign-ins only); the weekly review's "Banks needing attention"; Money's status lines. The pretend bank takes `PRETEND_BANK_FLAG` (signin, stalled, problem) on test versions. Tests: `tests/v1.test.ts`.
- **Tested 22 Dec:** the full suite on this branch (it holds U-1 too): 974 passed, 1 skipped, 29 minutes. Clicked through as Test Alice with the pretend bank flagged "sign in again": the line shows on Money (top and Bank feed), on Today at phone width, and in the weekly review. GitHub's run on the U-1 branch gave no verdict (cancelled at its 45-minute limit on a slow day; type check and build had passed).
- **Not proven yet:** BankSync's real REST answer for `/banks` may name the health fields differently from what its connector showed on 22 Dec (`reauthPendingAt`, `connectionStatus`). After it's live, check Dave's first real read.

**Before that (22 Dec 2026):** batch **U-1, Centrelink counts toward your tax**, is **LIVE since 22 Dec 2026** (Dave's "ship it"; `0045` run on REAL, version 45 checked; `main` = `e134808`; Vercel built it, signed-out pages answer. Then, with the SQL he was shown: one rule on REAL (those payments → Social security, no category) and his six payments so far tagged; checked after: six tagged, each once, his categories untouched. The rule's words are private. **REAL and TEST are both on 45.**) It was built as (branch `dev/u1-social-security`, on top of T-1; plan approved by Dave 22 Dec, plan file `concurrent-nibbling-heron`; SPEC v0.24).
- **What changed:** income type `social_security`; `grossFromNet()` in `money.ts`; `setAsides()` takes social security payments and returns `benefits` and new totals (`tax` = `invoiceTax` + `topUp`); `loadBankIncome()` (was `loadWages`); setting `social_security_withheld_pct`; Money → Income & tax has a "Centrelink this year" list; the setting is in Accounts → Allowance and set-aside. `0045_social_security_income.sql` (fingerprint 2577 / `b31742897aafde79`). Tests: `tests/u1.test.ts`.
- **Where it stands (22 Dec, afternoon):** `0045` is on TEST (version 45). The U-1 tests and the 14 other test files that touch money, versions or backups pass (the bank feed file timed out once when 15 files ran together; it passes alone, 27 of 27). Clicked through as Test Alice at PC and phone width: tag a made-up payment, see the list and the top-up ($252 after $60,000 of wages, by hand too), change the percent to 20 and back. Pushed as `dev/u1-social-security`; GitHub's run is the full suite. Then the ship report. **REAL is on 44 until his "ship it".**
- **Seen on REAL (look only, 22 Dec):** his Centrelink payments come into one Westpac account with the same opening words each time, so one rule covers them; one of them is tagged Employee wages already and needs re-tagging. The words are private: not in this repo.
- **After his "ship it":** `0045` on REAL, push `main`, then look (only) at how Centrelink shows on his feed and add one rule on REAL (those words → Social security), shown to him in the report first. He chose: top-up shown; wages unchanged (bank amount); Centrelink lands in an account in the feed.
- **Also 22 Dec:** BankSync had flagged his Revolut ("refresh stalled" since 15 Dec) and ING (new sign-in needed since 10 Dec); the app showed nothing. Dave reconnected both the same day. **Next batch V-1 (plan approved 22 Dec): the daily bank read notices a flagged or stale bank and shows a quiet line** (Money, Today if he can fix it, weekly review). No database update. The feed only reaches back 90 days from the first read, so his real money data starts mid-September 2026; he said that is fine (no wages before then this year).

**Before that (17 Dec 2026, late):** batch **T-1, habit order and skip**, is **LIVE since 22 Dec 2026** (Dave's "ship it"; `0044` run on REAL, version 44 checked, `habit_skips` has its 3 row rules and forced RLS; `main` = `7b4176c`; Vercel built it, signed-out pages answer. Dave's own data then loaded on REAL with the script he was shown: 21 habits put in order, 2 new habits, 14 paper-list tasks, the monthly review task, one task ticked; checked after: 23 active habits all placed, 15 tasks added, no doubled names. The script is private and is not in the repo. **All three waiting releases (R-1, S-1, T-1) are now live; REAL and TEST are both on 44.** Next: plans for ADD-LATER 113+115, then 112+111, 116, 117, 110, each with Dave's OK). It was built as (branch `dev/t1-habit-order-skips`, on top of S-1 and R-1, which go live first, each with its own "ship it"; plan approved by Dave 17 Dec, plan file `concurrent-nibbling-heron`, which replaced the S-1 plan there; SPEC v0.23). `0044_habit_order_skips.sql` (fingerprint 3588 / `5e45e9a4e96fb7f9`) is on TEST only; it needs 0042 and 0043 first on REAL.
- **What changed:** `habits.sort_order` + `inOrder()`; `habit_skips` + `skipHabit`, `skipRoutine`, `unskip`, `undoSkips`; `habitBlocks()` splits a routine around a set-time habit; `consistency()` and `habitHistory()` leave skips out; `pastBedtime()`; `dueVerySoon()` in the Dump's "urgent" sort; `updateTask` keeps `repeat_anchor` when neither the date nor the repeat changed.
- **Dave's own data goes in with this release:** his habit order and his paper list, listed in the ship report. It's private: see Claude's memory `paper-list-to-load` and `habit-routine-order`. Never in this repo or on TEST.
- **Next, in order (Dave, 17 Dec: "very important", each needs its plan and OK):** ADD-LATER 113 + 115 (task details, subtasks, appointments) → 112 + 111 (weekly jumble, still-open nudge) → 116 (monthly review) → 117 (music, ask him first) → 110 (cash).

**Before that (17 Dec 2026):** batch **S-1, connect the real Google Calendar**, is **LIVE since 20 Dec 2026** (Dave's "ship it" 20 Dec; `0043` run on REAL, version 43 checked; `main` = `e89620c`; Vercel built it, signed-out pages answer. **Real Google still untested**: Dave has not made the Google keys yet, so nothing is connected. GitHub's run on `main` shows red until T-1 is live, because TEST is already on 44). It was built as (branch `dev/s1-google-calendar`, on top of R-1, which must go live first with its own "ship it"; plan approved by Dave 17 Dec, plan file `concurrent-nibbling-heron`; SPEC v0.22). `0043_google_sync_start.sql` (fingerprint 1302 / `0672e3371e0eabd2`) is on TEST only; run it on REAL after "ship it" and before the push. Dave wants everything ready for the new year.
- **What changed:** `google/sync.ts` (`SYNC_WEEKS` 26, `BACK_DAYS` 31, `claimSync`, `googleState`, `googleLine`), all pages read, `/calendar/sync` + `GoogleSync.svelte` sync behind the screen, `Fold` has `show` (opens for `/settings?google=…`). This replaces the older notes below that say 8 weeks and "called when pages load".
- **Dave's part (his PC, his own hands):** Google's Personal mode page (`console.cloud.google.com/auth/overview/personal`; Web application; return address `https://around-the-sun-tau.vercel.app/settings/google/callback`), Enable the Google Calendar API in the same project, then `GOOGLE_CLIENT_ID`, `GOOGLE_CLIENT_SECRET` and `TOKEN_ENCRYPTION_KEY` in Vercel Production. New keys only reach a new build. Personal mode has no 7-day sign-in, so the "testing mode" note in §2 is out of date; it can't be shared with other people later.
- **Then, live:** Connect, tick calendars, approve; check days and times, one made-up event out and back, the activity log, and that his own calendars are unchanged.

**Before that (14 Dec 2026, later):** batch **R-1, tax and super on every invoice payment**, is **LIVE since 20 Dec 2026** (Dave's "ship it" 20 Dec; `0042` run on REAL, version 42 checked; `main` = `104df14`; Vercel built it, signed-out pages answer; Dave still to set his super percent, whether super sits in the tax account, and the earlier-years amount in Money settings). It was built as (branch `dev/r1-tax-set-aside`; plan approved by Dave 14 Dec, plan file `concurrent-nibbling-heron`; SPEC v0.21). **`0042_tax_set_aside.sql` (fingerprint 1756 / `f479cc2766e5036a`) is on TEST only** (17 Dec 2026, "Success. No rows returned"); it must run on REAL after Dave's "ship it" and before the push. Dave signed in to Supabase and Vercel in the browser pane on 17 Dec. If tests fail with HTTP 526, the TEST project is briefly unhealthy at Supabase (17 Dec: it recovered by itself in minutes), not the code. What it does: `src/lib/tax-set-aside.ts` (`paymentsIn`, `setAsides`, `taxAccountCheck`, `setAsideLine`), `src/lib/server/money/set-aside.ts` (`loadSetAside`, `buildSetAside`, `justPaidLine`); invoice payments are the one record of sole trader income; each payment shows tax by the ATO brackets, the flat % and super %; Money → Income & tax has "Tax account check"; new settings `super_pct`, `super_in_tax_account`, `tax_opening_cents`; `/money?tab=income` opens that tab.

**Newest (11 Dec 2026, evening):** batch **O-4, alerts you choose**, is **LIVE** (Dave's "ship it", 11 Dec 2026; main at 3c8e9f6; `0039_alerts.sql` run on TEST and REAL, fingerprint 19495 / `92bdc55e91727e3b` matched; `alerts_schedule.sql` run on REAL with the live address, schedule `alerts-every-5-min` is job 1; plan approved by Dave 11 Dec, including the rule change: CLAUDE.md v0.5, SPEC v0.17). **Still open:** when it went live, `/api/cron/alerts` answered 503, which means `ALERTS_SECRET` was not yet in Vercel Production, so no alert can be sent until Dave adds the two keys (RELEASES.md "Alerts: the two secret keys") and Vercel is redeployed (a new key only reaches a new build); then Dave presses "Send me a test alert" on his iPhone, which nobody has checked yet. **Q-1 (the loose ends) is LIVE** (14 Dec 2026, Dave's "Ship it"; main at 71153cc; no database update; Vercel completed; plan approved by Dave 14 Dec, plan file `concurrent-nibbling-heron`; SPEC v0.19; `tests/q1.test.ts`; Dave still to try dragging with a real mouse and to look at the new screens). **Q-2 (search in the top bar) is LIVE** (14 Dec 2026, Dave's "Ship it"; main at ce2b6fc; no database update; Vercel completed; the live `/search` address answers; SPEC v0.20; `tests/q2.test.ts`). **The Q-1 and Q-2 plan is finished.** Still waiting on Dave (when he's home): the two alert keys, Redeploy, the iPhone test. What's left to build is in ADD-LATER (105, 106 and the parked list in the plan); each needs its own plan. **P-1 is LIVE** (12 Dec 2026, Dave's "ship it" plus his separate "Yes, replace it" for the one replaced habits rule; main at 7dfba94; `0041_habit_times.sql` run on TEST and REAL, fingerprint 2817 / `9bef94c451d45303` matched; Vercel success; Dave still to look at the new menu on his phone). **P-3 is LIVE** (11 Dec 2026, Dave's "ship it"; main at 292c140; no database update). **P-2 is LIVE** (11 Dec 2026, Dave's "ship it"; main at aa38021; `0040_money_adds_up.sql` run on the real database, fingerprint 1679 / `0db27e95623ffcc0`; one change from the plan: currency moves inside a card are asked about instead of marked automatically; Dave still to check his real projections). **Next (plan approved by Dave 11 Dec, plan file `concurrent-nibbling-heron`):** Job 0 Dev board clean-up on the live app (needs Dave signed in to the browser pane; mark built cards Live with batch and date, new card for unbuilt halves, delete nothing); **P-2** money that adds up (projection breakdown, "that's a transfer", Wise/Revolut pocket top-ups as transfers, personal and business apart, bills matched to real payments with "Update the bill"); **P-1** fewer areas (Tasks and Calendar leave the menu, Plan gets a Scheduled tab, "Body & Mind" with Habits · Goals · Food · empty Workout tab, weekly and monthly habits with a time and duration, starter habit Weekly shop Sunday 3pm; `0040` widens one rule on habits and needs Dave's separate OK); **P-3** a much bigger air fryer guide, sourced rows only. **How O-4 was set up (as written before shipping):** (1) Dave adds the two secret keys himself (RELEASES.md "Alerts: the two secret keys": `ALERTS_SECRET` in Vercel Production and in the REAL project's Supabase Vault as `alerts_secret`; `VAPID_PRIVATE_KEY` in Vercel Production); (2) on his exact "ship it": run `0039_alerts.sql` on REAL, then `supabase/schedules/alerts_schedule.sql` on REAL with the live address filled in, then push. `0039` is on TEST only. How it works: Supabase's scheduler (pg_cron + pg_net) calls `alerts_ping()` every 5 minutes, which calls the live app's `/api/cron/alerts` with the secret; the app calls `alerts_claim` (the database decides what's due: settings, each person's time zone, quiet hours, pause switch, one a day via `alert_sends`), sends with `web-push` (`src/lib/server/alerts/send.ts`), then `alerts_report` writes "sent" / "failed" and the activity log. Settings → Alerts is `AlertSettings.svelte` + `src/lib/server/alerts/actions.ts`; kinds, wording and checks are in `src/lib/alerts.ts`. The public alert key is worked out from the private one at run time, so there is nothing else to set. Alerts only go to Apple, Google, Mozilla and Microsoft alert services (app check and database check). A test version never sends. Not built: calendar reminders (a named kind, shown as "Coming later"). Dave's to check once live: "Send me a test alert" on his real iPhone (the app must be on the Home Screen).

**Before that (10 Dec 2026):** batch **D-4, main accounts with currency pockets**, is **LIVE** (Dave's "ship it"; `main` at `9712345`, 0034 run on TEST and REAL). Dave: Wise and Revolut are one card each, so their AUD account is the main account and every other currency sits inside it ("8 Australian accounts, the others nested under their card"). `0034_money_pockets.sql` (fingerprint `75ea3dd0d7f2f0fc`) adds `money_accounts.parent_id` (a pocket of a main account of the same person; deleting the main account makes its pockets main accounts again). Bank feed: "Add Wise as one account with pockets" (`bank.linkAsCard`) makes the AUD account (by name first, since Revolut reports every pocket in AUD) the main one named after the card, puts the rest inside, reuses accounts already linked, and does nothing twice. Each account's settings have "Pocket of" (one level only, checked by `pocketProblem`). Pockets follow their main account to Personal or Business. On screen: Balances and Your accounts list main accounts with "N other currencies" folded underneath; pick lists say "Wise · ZAR".

**Newest (11 Dec 2026, later):** batch **O-3, the workflow loop**, is **LIVE** (Dave's "Ship it", 11 Dec 2026; main at 42d3827; `0038_week_board.sql` run on TEST and REAL, fingerprint 2516 / `df166ec09503f5cc` matched; Vercel completed). 0038 also names the two new task fields the app may change (the tasks table only allows named fields: any new task column the app updates needs its own `grant update (...)` line). The menu now leads with the four stages: **Capture** (`/capture`, new: one box, talk or paste, and only what still needs you; uses the Plan screen's own actions), **Plan** (`/week`, new: the week board, Backlog · This week · Today · Done, moved by buttons; hours picked against free hours from today to Sunday, labelled an estimate; last week's unfinished picks wait in "Left from last week" until you say keep or backlog), **Do** (`/today`, with the **morning check-in** panel on the first open after your wake time, once a day: fixed today, light up your three, anything new, Start my day / Skip; no alert until O-4), **Review** (`/plan/review`, the nightly review, with new This week / Backlog buttons on leftovers and a "lit today" count; the weekly review at `/review` counts as Review too). The old Plan screen is **Tasks** at the same address `/plan`. The phone's bottom bar is the four stages plus More. New fields: `tasks.sprint_week` (a Monday), `tasks.sprint_state` ('committed' | 'doing'), `profiles.morning_checkin_on`. Logic lives in `src/lib/week-board.ts`, `checkin.ts`, `capture.ts`, `sections.ts` (`STAGES`, `AREAS`). **Different from the plan, said plainly:** board moves and the check-in are your own taps (like ticking a task), so they are NOT gate actions and keep working while everything is paused; no agent has any action that moves a task on the board (a test checks this). **Not in O-3:** dragging cards on a PC (buttons only), the Dump's icon row trim, feeding the nightly results into the Sunday review.

**Before that (11 Dec 2026):** batch **O-2, the console shell**, is **LIVE** (main at 64ea2db; no database update). Next work is on branch `dev/o3-workflow`. The section wheel is gone. `ConsoleNav.svelte` is the menu: a side menu from 900px wide (every area, then Settings, Safety and Dev for developers) and a bottom bar on phones (Today, Plan, Calendar, Money, More; More opens the rest). A top bar says where you are and has a status light (green "All good"; amber when everything is paused, a backup has a problem or a database update is missing; it goes to Settings where the pause switch is), with the one mic and Ask at its right instead of floating over the page. Pickers (`WheelSelect`, `WheelPicker`, now with `PickerSheet.svelte`): a plain drop-down on a PC; on a phone a field that opens the scroll wheel in a sheet with Done, chosen row lit. No wheel sits open on a page. `FoldField` is now just a label over its control. The "Bars" menu icons part now works. The favourites setting is removed (the `profiles.wheel_favourites` field stays in the database, unused). `sections.ts` is still the single list (`SECTIONS`, `EXTRAS`, `PHONE_BAR`, `areaOf`, `areaLabel`). Every address is unchanged. Tests: `tests/o2.test.ts`. **Not in O-2, said plainly:** search in the top bar (the app has no search yet; ADD-LATER 99); the phone bar holds four areas until O-3 makes them the four stages; folds are not restyled as panels yet.

**Before that (10 Dec 2026, late night):** batch **O-1, the look built from parts**, is **BUILT, NOT LIVE** (branch `dev/o1-look`, on top of N-4; **database update `0037_look_parts.sql` is on TEST only**, it must run on REAL before the push; needs its own "ship it"). The two fixed looks (Sci-fi / Clean) are gone. The look is eight parts, each its own attribute on `<html>` (`data-accent`, `data-base`, `data-type`, `data-corners`, `data-mark`, `data-glow`, `data-icons`, `data-density`, plus `data-theme` dark/light from the background). **One list: `src/lib/appearance.ts`** (parts, presets Lumen / Signal / Forge / Slate, `parseParts`, `isParts`, contrast helpers); the colours are blocks in `src/lib/theme.css` and `tests/o1.test.ts` checks the two agree and that every mix is readable (4.5 to 1). Saved in `profiles.look_parts` (jsonb, only the eight names allowed) and a `parts` cookie (eight words) so the first paint is right; `hooks.server.ts` puts only checked values on the page; the app layout corrects a new device from the profile. Settings → Look is `LookBuilder.svelte`. **`Mark.svelte`** is the one done / not-done button (tasks, sorting, habits): lit, filled or tick by the look, always a real button with pressed / not pressed. `.lit` and `--lit` (glow size) are there for anything else that should shine. Fonts added: Manrope, Space Grotesk (IBM Plex Mono is the Terminal lettering; JetBrains Mono was approved but not needed). Spacing "Compact" shrinks the root font size (everything is in rem). Menu icons: Line / Solid apply now; Bars waits for the labelled menu in O-2. SPEC is v0.16 and CLAUDE.md v0.4 (no guardrail text changed).

**Before that (10 Dec 2026, night):** batch **N-4, invoice PDF share** (ADD-LATER 86/97), is **BUILT, NOT LIVE** (branch `dev/n4-invoice-pdf`, on top of N-3; no database update; needs its own "ship it"). On an invoice, "Share invoice (PDF)" makes the PDF on the device (`src/lib/invoice-pdf.ts`, free add-on `pdf-lib`, approved by Dave 10 Dec 2026): a phone opens its own share sheet with the PDF attached; a PC saves it to Downloads and opens the email draft. "Download PDF" sits beside "Save as PDF / print". The app still never sends anything. Tests: `tests/n4.test.ts` (8, no database). Dave's to check on his phone: the share sheet and Gmail attaching the file (can't be tested in the build browser).

**The console build (plan approved by Dave, 10 Dec 2026, night; plan file `concurrent-nibbling-heron`):** order is N-4 → **O-1** the look built from mix-and-match parts (accent, background, lettering, corners, done mark, glow, menu icons, spacing; Dave's starting mix: Green · Forest · Clean · Small · Lit · Soft · Bars · Roomy; `0037_look_parts.sql`; three font add-ons approved) → **O-2** the console shell (side menu, phone bottom bar, top bar, `Picker`, section wheel removed) → **O-3** the workflow loop Capture → Plan → Do → Review with a week board and a morning check-in (`0038_week_board.sql`) → **O-4** alerts Dave switches on (changes the "no push alerts" rule; needs its own short plan first; `web-push` approved in outline; Dave adds two secret keys himself). Each is its own release and "ship it".

**Before that (10 Dec 2026, later still):** batch **N-3, the catch-up batch**, is **BUILT, NOT LIVE** (branch `dev/n3-catch-up`, on top of N-2 which is now live, no database update; needs its GitHub run green, its own report and its own "ship it"). In it: Transactions → "Move one category into another" (`money.merge_category`, in_app; transactions, split parts, budget lines, rules; asks once; nothing deleted); Overview shows "After this month's super" beside Safe to spend; Settings sub-parts (Download my data, Recently deleted, Google Calendar) are h3 folds. ADD-LATER 30 and 54 were already built (marked). **Item 86 (invoice PDF share) waits for Dave's OK on a PDF add-on (ADD-LATER 97).** tests/n3.test.ts (8).

**The console overhaul (plan approved by Dave, 10 Dec 2026; plan file `concurrent-nibbling-heron`):** Dave wants "a strong modern console … a life CRM … robust and rigid", a one-week Sprint board, a side menu, and the section wheel gone; scroll wheels only as tap-to-open pickers on phones (PC gets plain drop-downs); folds stay. Order: N-2 ship → N-3 → three mock-ups (Dave picks one look, replacing Sci-fi and Clean) → short follow-up plan → console shell → Sprint board (0037, adds `tasks.sprint_week`, `tasks.sprint_state`) → every screen onto the new parts. SPEC and CLAUDE.md change-log lines are approved with the plan but not written yet (write them with the shell release).

**Before that (10 Dec 2026, late):** batch **N-2, one mic button and real category drop-downs**, is **LIVE** (Dave's "Ship it", 10 Dec 2026; `main` at 751b822, Vercel deployment completed; no database update; branch `dev/n2-mic-categories`). Real talking into the mic is Dave's to check on PC and phone (the test browser blocks the microphone). What it does: (1) the 🎤 is now ONE fixed button on the right edge of every screen, just above Ask (`VoiceAnywhere.svelte`); tap a box you can type in (it gets a dashed outline, `[data-voice-target]` in theme.css), then the mic; nothing is drawn over boxes any more and the N-1 nudge/padding is gone; (2) every category box on Money (transaction, split part, budget line, rule add and change) is `CategoryBox.svelte`, a real drop-down with every category plus "＋ New category…", so a sorted transaction can be changed again; no `<datalist>` left in the app (tests/n2.test.ts scans for it); (3) 'Fitness' removed from `COMMON_CATEGORIES` (duplicate of 'Health & Fitness'; existing data untouched); (4) page bottom padding 7.5rem so the last control clears the mic. Click-through sweep at phone, iPad and PC width (19 screens, ~540 controls): nothing covering a control. Not testable here: real talking (the built-in browser blocks the microphone); Dave checks on PC and phone.

**Before that (10 Dec 2026, night):** batch **N-1, transactions, rules, categories and "Saved" everywhere**, is **LIVE** (main at 258f8c8, 0036 ran on REAL, Vercel success, 10 Dec 2026; branch `dev/n1-transactions`; plan `concurrent-nibbling-heron`, approved by Dave in chat). `0036_transactions_rules.sql` (fingerprint `f28ef7a87a465701`, on TEST and REAL) adds `transactions.rule_id` (which rule sorted it; cleared when sorted by hand or split; `on delete set null`) and widens `income_type` to include `'other'`. What's in it: rules sort existing and later transactions and tag them with `rule_id`; saving the same words again changes the rule (no duplicate) and moves what it sorted; **Change**, **Undo rule** (back to To sort) and **Remove, keep sorted** on each rule; "Undo this rule" right after saving one; **Tidy up** on Transactions (`money.tidy_up`); new gate actions `money.edit_rule`, `money.undo_rule`, `money.tidy_up` (all in-app); sorting by hand always wins; longest match wins between rules. New categories (Friends & family, Loan out, Loan in, Booze, Events, Restaurants & bars, Clothes & grooming). Income type **Other** (never taxed, no set-aside, not in the bracket total). The 🎤 sits left of a drop-down arrow (`input[data-mic][list]`). **Saved everywhere:** `keepForm` now equals `saveForm`, `addForm` replaces bare `use:enhance` (a test forbids the bare one), and `SavedNote.svelte` in the layout shows a brief line at the top when a form couldn't say it beside its button. "Read now" shows "Reading…" then "Finished reading. …". The bank feed list folds a card's other currencies under its main account. **Collapse all / Expand all** (`FoldAll.svelte`, `fold-all.svelte.ts`) on any screen with 3+ folds. Backup order: `money_rules` now before `transactions`.

**Before that (10 Dec 2026, evening):** batch **N-0, money tweaks, everything folds, cooking guide and food list**, is **LIVE** (main at c244113, 0035 ran on REAL, Vercel success, 10 Dec 2026; branch `dev/n0-money-food-folds-2`) (plan: `adaptive-painting-beacon` in Claude's plans folder, approved by Dave in the "Local host build" chat, which was paused for D-4; finished in the D-4 chat after D-4 went live). `0035_super_monthly.sql` (fingerprint `67edfe86b3868c3e`, run on TEST only) adds `money_settings.super_monthly_cents`. What's in it: Bills due over 7/30/90 days (remembered per device); every titled section folds (`Fold`, keys unique, tested), except the "Pause all AI and syncs" switch, which stays in plain sight; the budget word dump (`budget-dump.ts`, Haiku, feature `money_budget_dump`; OK / OK all through the gate as `money.add_budget_line`; Undo is `money.undo_budget_line` and only reaches lines made in the last 24 hours); "Super each month" with the year-to-date total on Income & tax; the Food page's **Cooking guide** (`cooking-times.ts`: about 120 times for oven, air fryer, microwave, stove, grill, toastie maker, toaster and kettle, from USDA FSIS pages, the Philips air fryer chart, a Sharp 900 W microwave manual and Breville manuals, each an estimate with source and date, with the Australian safe temperature beside meat, poultry and fish) and **Food list** (1,588 foods from FSANZ AFCD Release 3 with AUSNUT 2023 servings, © FSANZ CC BY 4.0, calories = kJ ÷ 4.184, searched on the server). The old `dev/n0-wip` branch is no longer needed.

**Before that (10 Dec 2026):** batch **D-3, Wise, Revolut and other currencies**, is **LIVE** (Dave's "ship it"; `main` at `1d9e358`). Everything comes through BankSync (Dave: "just get the bank sync data"); **no exchange-rate service**. `0033_money_currencies.sql` (fingerprint `3cdcaf8b5ca610f9`, run on TEST and REAL; REAL checked: version 33, Dave's 6 accounts AUD, 18 bills, 30 lines): each money account has a `currency` (AUD unless set) and a `bank_read_at`; the bank's found list may hold 60 accounts. Money in other currencies shows in its own currency (`formatIn`) and is left out of the AUD totals (tax, projections, budget vs actual, untagged income, spotted bills). Bank read: account names get the bank's short name in front ("Wise ZAR"), Revolut's `POCKET:…` ids work (refs split at the first colon; ids URL-encoded), linking takes the bank account's currency, and "+ Add as a new account" creates a linked account from a bank account. Reads go in batches: about 90 seconds of transaction reading per run, oldest-read accounts first; the rest carry on when the app is opened again a few minutes later (`syncIsDue`, `readsWaiting`). Dave has Wise (UK option in BankSync, 9 currency pockets) and Revolut (9 pockets, all reported in AUD) connected in BankSync as well as Westpac and ING.

**Before that (10 Dec 2026, fix):** the bank feed now reads BankSync's real account names (`accountName`; its guide says `name`) and ING's 86-character account ids (the old check allowed 80, so ING's 3 accounts were skipped). `main` at `47f008b` after Dave's "ship it"; code only, no SQL. Dave to tap Read now (should find 6) and link the six accounts. BankSync showed ING as "re-authorisation pending" (10 Dec, 12:31) though it still read fine: if ING stops updating, Dave re-approves it on BankSync's site.

**Before that (10 Dec 2026):** batch **D-2, account nicknames**, is **LIVE** (Dave's "ship it"; `main` at `312b3d8`, Vercel deployment completed). `0032_account_nicknames.sql` (adds an optional `nickname` to `money_accounts`; database version 32; fingerprint `a088d7495efd4bdd`) run on TEST and REAL. The app shows the nickname where set, the real account name small underneath (`accountLabel` in `src/lib/money.ts`). Done after "ship it": the **private** `accounts-live.sql` in the scratchpad (fingerprint `6626fb42a08fa006`): renames Dave's five accounts in place to Westpac Choice Basic, Westpac Life (nickname Tax Withholding, Business section), Westpac Business One Plus, ING Orange Everyday, ING Savings Booster, and adds ING Savings Accelerator. Checked on REAL: 6 accounts, all 18 bills and 30 budget lines still linked.

**Latest before that (10 Dec 2026):** batch **D-1, the Money section, is LIVE** (Dave's "ship it"). `0031_money.sql` run on TEST and then on REAL (fingerprint `eef73cad77782e04` matched both times; all 9 money tables have forced row-level security; database version 31). `main` at `375ffd3`, Vercel deployment completed, `/money` live. Dave's starting data seeded on REAL (seed fingerprint `933d3794bef533c2`): 5 accounts, 30 budget lines, 18 bills all linked to their lines, $200 weekly allowance, and the task "Renew the BankSync key" (due 10 Dec 2027, Money category). Money replaces Invoices in the wheel (Invoices open from Money → Business). Dave's own budget (30 lines, 18 direct debits, from his Google Sheet) and a renew-the-key reminder is in a **private seed file in the scratchpad, never committed and never run on TEST**; it runs once on the real database after "ship it". BankSync: Dave added the **BankSync connector to Claude** (10 Dec); it is not used by the app or the build. The app needs its own read-only key (`BANKSYNC_API_KEY`, `banks:read`) that Dave adds in Vercel after signing up.

**Before that (8 Dec 2026):** batch M-0 is **live** (Dave's "ship it"): `0030` run on real (fingerprint `2473189d9246976d` matched), `main` at `0d733b6`, Vercel Ready. Follow-up release (Dave's "ship it", 8 Dec): the GitHub checks fix (build and tests get the TEST public settings) and the font fix (small font files were inlined as `data:`, blocked by `font-src 'self'`; now always separate files) are live, `main` at `fb99a0a`, no database update. Dave's 4 GitHub secrets are in (the tests started on GitHub). The older notes below are history.

As of 3 Dec 2026, late evening Adelaide time (after batch J-0, built in the "Build Nexus" chat).

### Built and live

- **Live app:** https://around-the-sun-tau.vercel.app. This is the main address Dave gave on 28 Nov; confirm in Vercel → Settings → Domains if in doubt. Never use an old one-off Vercel version address.
- **Live code:** the newest pushed commit is `cdda89a` (handoff notes; the newest app change that's live is `ec34e23`). Vercel auto-deploys every push to `main`.
- **In use:** Dave uses the live app every day, with his own tasks, on his iPhone (installed app). He'll do nightly reviews on a 12.9" iPad Pro (2019) in Chrome.
- **Real data:** it's in the real Supabase project (`around-the-sun`). **No outside account (Google, email, bank) is connected.** That only happens after the Gate (§2).

### Update, 2 Dec 2026 (Build Nexus chat)

- **Batch E-0 is live.** Dave ran `0018` on both projects and pushed `5906f8b` (1 Dec). Checked: the live site sends the new security headers, and the red strip is gone.
- **Backups:** Settings showed the nightly backup had run. **But `BACKUP_ENCRYPTION_KEY` was never in Vercel** (Dave found no such variable), so that run can't have made a readable file. On 2 Dec Dave made a new key, saved it in his password manager, put it in `.env.test` (checked: 32 bytes), and added it in Vercel (Secret, Production) and redeployed. **Next:** after the next 02:30 run, download the newest `.atsb` from R2 and run `scripts/restore-backup.ts` (§2). Ask Dave what Settings → Backups says first.
- **Batch F-0: the Invoices tab** is live (Dave ran `0019` on both projects and pushed). He used it: works well, but wanted first/last client names, and "Open in Mail" did nothing.
- **Batch F-1: invoicing, properly** (plan approved by Dave 2 Dec, after his answers to `INVOICING-PLAN.md` §6): pushed 3 Dec (see the next line). Details in §2 item 0c.

- **Batches F-1, G-0 and H-0 are pushed** (`9ffc654`, 3 Dec). Dave said "Looked right" after pushing. **Confirm with him that `0020` and `0021` were run on the real project** (a red strip across the top means one wasn't).
- **Batch I-0: daily-use polish** (plan approved by Dave, 3 Dec): **pushed 3 Dec (`72ea1b3`)**. `0022_repeats_day_end.sql` is run on the **test** project; **check with Dave that it's run on the real one** (if not, task lists show "Couldn't load" and the red strip shows). Details in §2 item 0.
- **Clean-up pass 1** (Dave asked, 2 Dec): see `CODE-HEALTH.md`. Four commits, no behaviour change. Then two safety fixes Dave approved ("Yes, fix both"): the restore check reads every row (it stopped at 1,000 per table), and the permission list uses the shared id check.

### Backups working, 3 Dec 2026 (evening)

- First real backup and restore, 3 Dec 2026 (evening): the backup had never run because Vercel was missing `CRON_SECRET` and all four `R2_*` settings, and `BACKUP_DATABASE_URL` still held a placeholder project id (`backup_reader.abcdefgh`). Dave made a new bucket-scoped R2 token (Object Read & Write, `around-the-sun-backups`), set a new `backup_reader` password (SQL editor) and the shared-pooler address (`backup_reader.<ref>@aws-0-ap-northeast-1.pooler.supabase.com:6543`), and a new `CRON_SECRET`; manual run gave STATUS 200 `{"ok":1,"skipped":0,"failed":0}`, Settings showed "Last checked backup 03/12/2026, 23:01". The downloaded file restored into Test Alice on the test project: 170 rows, "✓ Every table matches the backup (33 tables)". The copy was then wiped and Alice's own settings put back. Note: Supabase's Connect panel now writes the placeholder as `[YOUR-DATABASE-PASSWORD]`.
- **Signed off by Dave (3 Dec):** test 6, the test 3 fail-safe, Phase 4 and the +US$1 boost. **The Gate is passed.** Dave to delete the old 30 Nov R2 token and the stray `sb_publishable_…` Vercel variable.

### Batch K-0: the Dev tab and releases (6 Dec 2026)

- **LIVE, 6 Dec 2026** (the first release through RELEASES.md). Dave sent "Ship it"; Claude ran `0024` and the one-account developer line on the **real** project ("Success"; `app_db_version()` = 24, 1 developer), fast-forwarded `main` to `f76cfaf` and pushed it. The catch let that push through and then blocked a second one (ticket used up). The live app serves the new version. Not yet seen behind the login (Claude's pane isn't logged in to Dave's real account): **ask Dave whether the Dev link shows beside Settings and Safety.**
- `0024_dev_board.sql` is run on **both** projects.
- **Vercel settings changed with Dave (6 Dec):** `PUBLIC_SUPABASE_URL` and `PUBLIC_SUPABASE_PUBLISHABLE_KEY` were deleted and added again as Config: Production = real values, Preview = test values. The stray `sb_publishable_…` variable is deleted. Real keys, backup settings and the AI key were already Production-only. The live app is unchanged until the next production deploy.
- **The ship-it catch is on** (`.claude/settings.json`, local only). It blocked a test push to `main` and a chained dev push.

### Batch K-1: a cleaner Dev board (6 Dec 2026)

- **LIVE, 6 Dec 2026.** Dave sent "Ship it"; Claude ran `0025` (fingerprint matched; "Success"; `app_db_version()` = 25) and the history file (27 cards) on the **real** project, fast-forwarded `main` to `af7b707` and pushed it. Not yet seen behind the login (Claude's pane isn't logged in to Dave's real account): **ask Dave whether the board shows the four sections and Done holds 27 history cards.**
- Built and checked first: branch `dev/dev-board-batches` (pushed; test version `around-the-fy8kch27a-de-villiers-digital.vercel.app`, checked as Test Alice). Plan approved by Dave 6 Dec, with his changes: headings only, four sections (Planned / In progress / Done / Parked), a Build button on every row, tick boxes and "Build these together", "Saved ✓" by the Save button, and the whole history in Done.
- `0025_dev_board_queue.sql` (status `queued`, column `batch`, version 25) is run on **both** projects.
- `supabase/data/2026-12-06_dev_board_history.sql` (27 Done cards, `screen = 'history'`) is run on **real** (6 Dec). On test, `scratchpad/seed-k1.ts` re-seeds Test Alice (the board tests wipe her cards when they finish).
- Going live with it: docs commits `02b88b3` and `04a7339` (already on `dev/developer-tab`, which this branch was made from).

### Batch L-0: fix what you use every day (6 Dec 2026)

- **LIVE, 6 Dec 2026.** Dave sent "Ship it"; Claude ran `0026` on the **real** project (editor text matched the file's fingerprint `082043db…`; "Success"), then checked: `app_db_version()` = 26 and `db_updates` lists 18–26 (nothing skipped). Fast-forwarded `main` to `4099347` and pushed it; the live app's version changed about 40 s later and `/login` and `/offline.html` answer 200. Claude asked Dave to check "Saved ✓" beside Save in Settings, the offline page in airplane mode and the meal slider on his iPhone (ADD-LATER 80 d). **Dave, 7 Dec: "that's all fine."**
- Built and checked first: Dave said "You pick and start building"; plan approved 6 Dec. Branch `dev/everyday-fixes` (test version `around-the-4t3ttql4c-de-villiers-digital.vercel.app`, checked as Test Alice).
- **What's in it:**
  - "Saved ✓" beside the button (`saveForm`)
  - the 🎤 inside its box
  - `0026_db_updates.sql`: a list of the updates run, and a strip that names a skipped one (run on **both** projects)
  - wheels only move on purpose (`wheel-guard.ts`)
  - Settings tidy (Pause at the end, switches, folded)
  - weekly review tidy
  - 12 px minimum text
  - error boundaries (`SafePart`)
  - an offline page
- **Checked on real before building (look only):** updates 0020, 0021 and 0022 had all run, and the version was 25.
- **Left out on purpose:** "Recently deleted" emptying (automatic permanent deletion needs its own decision from Dave).

### Batch L-1: the big catch-up (7 Dec 2026)

- **LIVE, 7 Dec 2026.** Dave sent "Ship it"; Claude ran `0027` on the **real** project (editor text matched the fingerprint `853915a6…`; "Success"), then checked: `app_db_version()` = 27, `db_updates` lists 18–27 (nothing skipped), the 3 new tables exist. Fast-forwarded `main` to `951b927` and pushed it; the live app changed version about 30 s later, `/login` and `/offline.html` answer 200. Dave checked the 🎤 and the no-jump fix on his iPhone: **"both work" (7 Dec).**
- Built first: Dave: "make it as big as you possibly can"; plan approved 7 Dec. Branch `dev/big-catch-up` (test version `around-the-pjk3jes0r-de-villiers-digital.vercel.app`, checked as Test Alice: water saves, week view). `0027_big_catch_up.sql` run on **TEST only** (plus its PayID grant line). Real waits for "ship it".
- **What's in it (12 items):**
  1. No jump to the top after a press (`scroll-hold.ts`, app-wide). Real cause found in the browser: while a list redraws, the page is shorter for a moment, the browser pulls the scroll up without a scroll event, and it stays up when the page grows back. The guard checks every frame for 4 s after a press (cancelled by any touch, scroll or key).
  2. The 🎤 follows its box when a form opens up (ResizeObserver), and keeps its spot while you tap it.
  3. Four meal grades: 0–24 Junk food, 25–49 Not healthy, 50–74 Healthy, 75–100 Very healthy (taps 12/37/62/87).
  4. Water: glasses on Food and in the nightly review; goal in Settings → Food and water, beside the official figure (eatforhealth.gov.au, checked 7 Dec 2026). The nightly review's "Food today" line.
  5. Energy tags (Today puts matching tasks first after the check-in). 6. Focus mode (`/focus/[id]`, ◎ on Today rows). 7. "Waiting on (name)" (off Today, own shelf on the Dump). 8. Someday, plus "Still want this?" after 60 days (Keep / Someday / Delete; `tasks.kept_at`). 9. Frog glow when done (skipped with reduce motion). 10. "Break it down" (AI suggests 3–6 steps, `break_down` in the cost log; only ticked steps go to To sort, through the dump agent and the gate). 11. "Show it on Today early" for repeats (0–60 days).
  12. Tidy-ups: monthly check in the first weekly review of the month; Settings → Backups → Download my data (CSV per area, fixed list, own rows); Calendar Week | Month; invoice part-payments (paid automatically at $0 owing, removing one reopens it) and an optional PayID line ("Reference: INV-0007"); a 7-day meal plan with "Add ingredients to shopping list" (skips what's on the list or in the pantry).
- **Database (`0027`):** tasks.energy / waiting_on / someday / show_early_days / kept_at; tick_task now copies energy and show_early_days onto the next repeat; profiles.water_goal; business_profiles.payid; new tables water_days, meal_plan, invoice_payments (row-level security, own rows; in the backup list). Version 27.
- **Checks:** full suite 528 passed, 1 skipped (live AI) before the click-through fixes; then type check, build and the batch's test files (84) again after them. Click-through at phone and iPad size on the local test copy, with the Browser pane on screen (a hidden pane pauses animation frames, so the jump guard can't be checked while hidden).
- **Fixed during the click-through:** the glass row split over two lines; meal-plan selects had no names for screen readers; the focus page's tab title stuck after leaving; the download file name used the UTC date; a recorded part-payment left its amount in the box (a second tap could record it twice); "US$0.00" for tiny AI costs now says "under US$0.01"; the jump guard (above).
- **Not checked here:** the 🎤 and the jump fix on Dave's iPhone (the test browser is a desktop emulator).

### Batch L-2: habits in the day, voice changes tasks, business extras, Recently deleted (7 Dec 2026)

- **LIVE, 7 Dec 2026.** Dave sent "Ship it"; Claude ran `0028` on the **real** project (editor text matched the fingerprint `01761e7c…`; "Success"), then checked: `app_db_version()` = 28, `db_updates` lists 18–28 (nothing skipped), both delete rules and all 5 new columns exist. Ran the Dev board update (17 cards found as "new" first; now L-0 ×7, L-1 ×8, L-2 ×2 live). Fast-forwarded `main` to `7dad7fd` and pushed it; the live app changed version about 30 s later, `/login` and `/offline.html` answer 200. **Ask Dave:** set his habit times (Settings → Awake hours) and tap "Make it a repeating task" on Gym; whether the habit blocks look right on his iPhone.
- Plan approved by Dave 7 Dec (his picks: voice changes tasks, business extras; not registered for GST; Recently deleted 90 days; mark built Dev board cards done after ship it). Then Dave's voice note (approved as plan §1b): habits sit in the day as morning / midday / night blocks at set times; the workout becomes a repeating task, not a habit; **no workout log** (Grow State, later Henry's Grow State PT, does the details; a workout builder from the Grow State CSV template is "maybe later", ADD-LATER 62).
- Branch `dev/l2` (made from `dev/big-catch-up`; test version `around-the-418asr6lg-de-villiers-digital.vercel.app`, checked as Test Alice). `0028_l2.sql` run on **both** projects (real 7 Dec, after "ship it"). Dev board SQL for after ship it: 17 cards (L-0 ×7, L-1 ×8, L-2 ×2), kept in the chat's scratchpad and quoted in the report.
- **What's in it:**
  1. **Habit blocks:** Settings → Awake hours has three start times (defaults 07:00, 12:30, 20:30: Claude's guess, Dave changes them). Plan and Today show "Morning habits 07:00–07:45: names" as a fixed block; its length is the due habits' set times added up; it comes out of free time like a work block. A routine with no start time counts as planned time instead. Plan's load box names the blocks. Code: `habitBlocks()` / `habitTimesOf()` in `load-check.ts`. This replaced the plan's first idea (a "Gym 2 h" list in the load box).
  2. **"Make it a repeating task"** on each habit (Habits → Edit; Dave's tap): `habits.taskFromHabit()` makes a repeating task (same name, area, days, time; rank Important; first due the next matching day) and switches the habit off (history kept). Dave taps it on Gym himself; Claude doesn't change his real habits.
  3. **Ask changes tasks:** Ask's "changes" go to the G-0 "Change my tasks" step (`suggestEdits`, cost feature `ask_change`), a tick list, Apply (dump agent through the gate, no new permissions), Undo all. Jobs `edit` / `applyEdits` / `undoEdits` in `voice-api.ts`.
  4. **Business:** set-aside % (0–60, Business details; "a reminder, not tax advice"), "Put aside $X (Y%)" on each payment, a financial-year total, "Who owes me" (part-payments counted, days overdue). Helpers `receivedIn`, `owingOn`, `setAsideCents`, `whoOwes` in `invoices.ts`.
  5. **Recently deleted** (Settings → Backups → Recently deleted): deleted tasks and events, Restore. **Changed from the plan:** the 90-day removal runs from Today's load (`purgeOldDeleted`, once a day, `profiles.purged_on`), not from the nightly job, because the backup job's database login is read-only. Same rules: only after a checked backup in the last 48 h, never while paused, logged first (agent `app`, `remove_old_deleted`). The database itself only lets you remove your own rows deleted more than 90 days ago (two delete policies in 0028). Dates show in Adelaide time (`localDate`).
- **Database (`0028`):** `business_profiles.set_aside_pct`; `profiles.purged_on`, `morning_habits_at`, `midday_habits_at`, `night_habits_at`; delete policies on tasks and events (own, deleted > 90 days) plus `grant delete`; version 28.
- **Checks:** `tests/l2.test.ts` (22, plus local-date checks); full suite **550 passed, 1 skipped** (the live AI test), about 17 min; type check 0 errors; build OK, click-through at phone and iPad size (habit blocks on Today/Plan, habit times save, convert to task, Recently deleted + Restore, who owes me, set-aside).
- **Fixed during the click-through:** strip labels cut off ("MORNING HA"), the converted task landing in To sort, a raw date in the convert message, habit times always refused (a regex lost its backslashes), Recently deleted dates in UTC (showed Sunday on a Monday).

### Batch L-3: PIN login and "paste your login link" (7 Dec 2026)

- **LIVE 7 Dec 2026** (Dave's "Ship it"): `0029` run on **real** (fingerprint `bcceff5f…70a54c3` matched; version 29, updates 18–29, `pin_locks` + 3 functions + `pin_set_at` checked), `main` at `cd352f5`, live `/login` shows the PIN box and the paste box (so the backup-key pepper works). Dave's first login is the real test of pasting an emailed `pkce_` link.
- After L-2 went live Dave was logged out of the installed iPhone app: tapping the emailed link opens Chrome, and because the app asks for links with a one-time PKCE code, a link only works in the browser/app that asked for it. Dave: "a 4-digit PIN, and if it's typed wrong 3 times, a paste-login-link." Plan approved 7 Dec (security trade-off spelled out: 3 in 10,000 per lock; anyone with the email can lock it).
- Branch `dev/pin` (from `dev/l2`; test version `around-the-1fq24aoi0-de-villiers-digital.vercel.app`, link login and the no-pepper login screen checked as Test Alice). `0029_pin.sql` run on **TEST only** (plus its `service_role` grant line).
- **How it works:** `src/lib/server/login.ts`.
  - `pinPassword()` = "Aa1!" + HMAC-SHA256(`PIN_PEPPER`, email + PIN), used as the Supabase password (`signInWithPassword`). No admin key in the app.
  - `pin_try(email)` counts a try **before** checking (3, then -1 = locked); `pin_locked(email)`; `pin_clear()` after every good login (link, paste or PIN), own count only. `pin_locks` holds sha256(email), no direct access, not backed up.
  - Paste: `readPastedLink()` accepts only this project's `/auth/v1/verify` link or the app's `/auth/callback`. A `pkce_` link is fetched without following (`redirect: 'manual'`) and the code from its Location is swapped with this device's code-verifier cookie, so it must be pasted into the same app that asked for the link.
  - Settings → Account → Login PIN: set/change (typed twice), turn off (random password). Both logged (`pin_set`, `pin_off`); PIN logins log `login_pin`. Email remembered in an httpOnly cookie on `/login`.
- **Secret (changed 7 Dec, Dave was out: "get rid of the need for the code", proper version = ADD-LATER 85):** no new Vercel setting. `serverPepper()` uses `PIN_PEPPER` if ever set, otherwise HMAC(`BACKUP_ENCRYPTION_KEY`, "around-the-sun login PIN v1"). The backup key is Production-only, so **test versions show no PIN box** (links and paste only); the PIN itself is tested locally. Changing the backup key breaks PINs until set again. Locally: `TEST_PIN_PEPPER` in `.env.test` (test only), passed in by `scripts/dev-test.ts`.
- **Supabase settings checked (look only, both projects, 7 Dec):** email provider on, "Secure password change" off, no current password needed, minimum length 6. Nothing changed.
- **Checks:** `tests/pin.test.ts` 13 passed; full suite 560 passed, 1 skipped, 3 failed (the old callback test's stand-in Supabase had no `rpc`; fixed, and that file plus pin re-run: 20 passed), so 563 + 1 skipped in all; build OK; type check 0 errors; click-through at phone and iPad size on the local test copy (set PIN, wrong PIN "2 tries left", right PIN → Today, 3 wrong → locked screen, pasted Supabase link → logged in and unlocked, PIN works again). The real-email `pkce_` path is tested with a stand-in for Supabase only; Dave's own login after ship it is the first real check (fallback: ask for the link in Chrome and tap it there).

### Done locally, not pushed yet

- Nothing beyond the `dev/…` branches above (test versions; `main` waits for "ship it").
- **From K-0, pushing follows RELEASES.md:** Claude pushes `dev/…` branches; `main` only after Dave's "ship it" in chat.

### Not tracked by git (on purpose)

- `.claude/launch.json`: the browser preview's server setup. It now points at `scripts/dev-test.ts`.
- `henry-export/`: a one-file HTML showcase Dave is sending to his friend Henry. It can be deleted once he has sent it.
- `.env` and `.env.test`: secrets. They're git-ignored and must never be committed.

### Checks

- **Type check:** `npm run check` gives 0 errors and 0 warnings (3 Dec 2026).
- **Test suite (7 Dec 2026, batch L-2):** **550 passed, 1 skipped** (the live AI test), about 17 minutes. (L-1: 528.)
- **Earlier, test suite:** **434 passed, 1 skipped** (the live AI test, on purpose), in one go, about 15 minutes (3 Dec 2026, after batch I-0, with `0022` on the test project).
  - `batch-e0`'s "the TEST project has had every update run" fails whenever a new migration isn't run on the test project yet.
  - Details in §11.

### Work by other chats on 1 Dec (committed locally by that chat)

The "Add Later" chat did a full review using this handoff. It wrote **`REVIEW-2026-12-01.md`** and added **ADD-LATER items 39–71** (commits `ab29989`, `172ff4c`, `e0c4ba9`, `ca8db8a`):
- **39:** custom "every N days" repeats
- **40–64** (from the review), including:
  - "just you, or other people one day?"
  - a fallback backup scheduler
  - the AI cap failing open when it can't read the spending
  - empty lists hiding failed reads
  - Bank Sync research
- **65–71** (from its screen check):
  - 65: Plan on a phone with a Day | Dump switch
  - 66: Calendar month dots on a phone
  - 67: weekly review tidy (a bug where hidden categories are still listed; rate only categories you used)
  - 68: Settings tidy (Pause moved away from the Look buttons, quiet switches, folded by default)
  - 69: bigger tick boxes, event × and fold headers
  - 70: fold away the Safety page's practice actions
  - 71: starter habits don't notice same-name habits you made yourself

Read both files before planning.

**Dave's answers so far (1 Dec 2026, given in the Add Later chat and written into ADD-LATER):**
- **42–45: "Yes, add them."** They go into the next build batch with the backup fix (§2 item 1). That's a yes to the **scope only**: the batch still needs its own plan and Dave's OK before any code.
- **56: "BankSync now."** BankSync is the bank feed for the money section, with CSV import as the free backup. Sign up only after the Gate, and build against a pretend BankSync.
- **40: "Others too, maybe."** Other people might use the app one day. Nothing is decided and nothing gets paid for yet, but avoid single-user dead ends (memory `others-maybe`; checklist in ADD-LATER 40).

Every other item from 39–71 is still an open question for Dave. Nothing there is approved.

### Safety tests: the 7 must pass and be signed off before any real account connects

| # | Test | Status |
|---|---|---|
| 1 | Agent stays in its own area | Signed off, 28 Nov |
| 2 | Risky actions need confirmation | Signed off, 28 Nov |
| 3 | Spending cap blocks calls | Signed off, 30 Nov (live check on the real app) |
| 4 | Planted malicious email does nothing | Signed off, 30 Nov (live check on the real app) |
| 5 | Kill switch stops everything | Signed off, 28 Nov |
| 6 | **Backup restores correctly** | **Signed off, 3 Dec** (live run and restore). Real backup run (STATUS 200) and its file restored on the test project, every table matching (33 tables, 170 rows) |
| 7 | One user can't see another's data | Signed off, 28 Nov |

### The Gate: passed, 3 Dec 2026

- Dave signed off test 6, the AI cap fail-safe, Phase 4 (AI) as a whole, and the "+US$1 this month" boost ("sign off on all of them"). **All 7 tests are signed off.** Real accounts (Google Calendar next) may now be connected, each with its own plan and Dave's OK.

### Build phases (from the `SPEC.md` build order)

| Phase | Status |
|---|---|
| 1. Foundations | Done |
| 2. Safety core | Done |
| 3. Core app | Done |
| 4. AI | Done, signed off 3 Dec |
| 5. Backups | Done, proven live and signed off 3 Dec |
| The Gate | **Passed, 3 Dec 2026** |
| 6. Calendar | Google sync built and tested with a pretend Google only. Work blocks and roster are built and live |
| 7+. Add-ons | Food, money, workouts and email are not started |

**Near-term batches** (`SPEC.md` "Near-term order"):
- **A, B and C** are done. C part 2 is Google: built, not connected.
- **The D-0/D-1/D-2 batches** were Dave's ADD-LATER requests. They're done.
- **Next up:**
  - **The backup and review-fixes batch** (§2 item 1).
  - **Batch "D: Section 4, money and add-ons"**, which starts by asking Dave for his budget spreadsheet.
  - **Batch "E: polish".**

**`ADD-LATER.md`** (items 1 to 71).
- Items 1–38 are ticked off, except:
  - **18:** work and pay settings, to revisit
  - **29:** the bank feed, now settled by 56 (BankSync)
  - **30:** move the backup cron to Vercel Schedules
  - **31:** finish test 6
- Items 39–71 come from the 1 Dec review (above).

---

## 2. What to do next, in order

**Now (27 Dec 2026, afternoon): Z-2 "the day" is LIVE** (3:42 pm; `main` = `ee7ac55`; §1 has what it is, what moved and where the code is). Still open from going live: the look at the screens behind the sign-in (the browser pane is signed out; Dave was asked). If Dave has said anything about the new look, deal with that first.

**Z-3 "the areas" is built (27 Dec, evening; see §1).** Left to do: every test, the push, GitHub's run, the ship report, Dave's "ship it". What it covers, on `dev/z3-the-areas`, cut from Z-2 (its first commit is this go-live note). It is in the plan Dave approved, so it needs no new plan; it does need its own ship report and its own typed "ship it". Z-2's parts are ready to reuse (`Tile`, `Seg`, `StepList`, `RankEdge`, `addLine`):
- **Side by side:** Habits, Goals, Food, Workout and the Calendar as desks. (The Calendar's own one-line add box should move to `addLine` while it is open.) `HabitGrid` / `HabitRow` with seven-day blocks; `MealLog` as one row of four with only the pick lit (the fine-tune slider and the note open on tap, as now, and its ✕ stops dropping to its own line on a phone); `WaterLog` on one line.
- **Settings:** the existing folds listed on the left with the open one beside it on a PC, a plain list on a phone. **The pause block is not edited.** `tests/z1.test.ts` holds its fingerprint and where it sits; if the layout around it has to change, that part of the test changes only with Dave's OK.
- **Tidied onto the frame's parts:** Safety, Search, the Dev board, Invoices (its title row and its buttons), Recently deleted, the recipe page. The focus screen stays a centred single-task screen.
- **Money:** `MoneyHead.svelte` keeps its door row and shows it below 900 px only; from 900 px the doors are the menu's Money pages (listed there since Z-1). `tests/n2.test.ts` keeps its count of 13.

**After the look-and-flow plan, each with its own plan and OK:** search over the events copied from Google Calendar (ADD-LATER 122), ADD-LATER 113+115, 112+111, 116, 117 (ask him first what it holds). Only if Dave asks: money carried over from earlier months and "this comes out of savings" (ADD-LATER 123), and the plan board folding away. For Dave: sign in to vercel.com in the browser pane (the test version and a fast rollback need it), read Supabase's Terms of Service notice (they change on 1 Jan 2027; Claude never accepts terms for him), answer the limit questions on Plan, clear the quick checks on the live dashboard and add his cash account.

**Before that (24 Dec 2026, late afternoon): X-2 (the plan page and sub-categories) went LIVE** (3:57 pm; `0047` on REAL, version 47; `main` = `9e16517`). Both releases of the Money redesign plan are live and nothing is half-done. The going-live note (§1) is committed on `dev/x2-money-plan` on this PC only: cut the next batch's branch from there so it rides along. **Next, each with its own plan and OK:** search over the events copied from Google Calendar (ADD-LATER 122), ADD-LATER 113+115, 112+111, 116, 117 (ask him first what it holds). From X-2's own report, only if Dave asks: money carried over from earlier months and "this comes out of savings" (ADD-LATER 123), and the plan board folding away. For Dave: answer the limit questions on Plan ("Use it" / "Keep mine"), sign in to vercel.com in the browser pane (the test version and a fast rollback need it), read Supabase's Terms of Service notice (they change on 1 Jan 2027; Claude never accepts terms for him), clear the quick checks on the live dashboard and add his cash account.

**Before that (24 Dec 2026, afternoon): X-2 was built and tested on `dev/x2-money-plan`**, GitHub's full run on the pushed branch passed, and the ship report went to Dave at 3:50 pm.

**Before that (24 Dec 2026, morning): Y-1 ("Find your way": the Invoices door, search that lands on the thing, the business in blue) went LIVE (11:36 am, Dave's "Ship it").** **Next: back to X-2, the plan page** (parked at `7d60644` on `dev/x2-money-plan`; rebase it onto Y-1, run `0047` on TEST again, finish what §1 lists, then its own ship report and "ship it", which also covers `0047` on REAL). Offered to Dave in the Y-1 ship report as a small plan of its own, if he wants it before or with X-2: search over the events copied from Google Calendar (today search only looks at events made in the app). Then the queue, each with its own plan and OK: ADD-LATER 113+115, 112+111, 116, 117 (ask him first what it holds). For Dave: sign in to vercel.com in the browser pane (the test version and a fast rollback need it), read Supabase's Terms of Service notice (they change on 1 Jan 2027; Claude never accepts terms for him), clear the quick checks on the live dashboard and add his cash account.

**Before that (23 Dec 2026, night): X-1, the Money dashboard and cash, went live. Next was X-2, the plan page** (the second release under the Money redesign plan Dave approved 23 Dec: every dollar gets a job, limits that follow real spending, saving up for later costs, sub-categories; branch `dev/x2-money-plan`, migration 0047 on TEST first; its own ship report and "ship it"). Dave's open question from that night is answered (24 Dec): the weekly allowance keeps cash out altogether.

**N-3 is LIVE (11 Dec 2026, Dave's "Ship it"; main at 5588a70; no database update; Vercel completed).** **N-4 is LIVE (11 Dec 2026, Dave's "Ship it"; main at 8a5333a; no database update; Vercel completed; Dave still to try the real phone share sheet and a PC download).** **O-1 is LIVE (11 Dec 2026, Dave's "Ship it"; `0037_look_parts.sql` run on REAL first, fingerprint matched, "Success. No rows returned"; main at f8e9fce; Vercel completed).** **O-2 is LIVE (11 Dec 2026, Dave's "Ship it"; main at 64ea2db; no database update; Vercel completed).** **O-3 is LIVE (11 Dec 2026, Dave's "Ship it"; `0038_week_board.sql` run on REAL first, fingerprint matched, "Success. No rows returned"; main at 42d3827; Vercel completed).** **Waiting for Dave:** O-4 alerts (`dev/o4-alerts`): his two secret keys, then "ship it" (0039 on REAL, the schedule on REAL, push). **Before O-4 was built, the note here said:** a short O-4 plan in Plan Mode (alerts; changes the "no push alerts" rule; `web-push`; Dave adds two secret keys in Vercel himself). Dave to check on his real phone: the looks, the mic's new place in the top bar, the pickers, the invoice PDF share. Each branch sits on top of the one before. **Then:** O-3 (the workflow loop, `0038`), then a short O-4 plan (alerts; changes the "no push alerts" rule).

**Done (10 Dec 2026):** batch **D-2 (account nicknames)** is live. Dave still to pick nicknames for the ING accounts and Westpac Choice Basic / Business One Plus (in the app).

**Also:** batch **D-1 (Money) is live**; steps 1–3 below are done. Waiting on Dave for 4 and 5 (his BankSync key in Vercel; then Connect in Money → Accounts). Check after his first real bank read: accounts linked, balances in, the feed line quiet. The steps as run:
1. Run `0031_money.sql` on the real project (fingerprint `eef73cad77782e04` must match in the editor; Supabase's "destructive / no RLS" warning is expected: pick "Run without RLS", the file turns RLS on itself, then check all 9 tables show RLS on).
2. Push `dev/money` to `main` (fast-forward check first); Vercel Ready.
3. Run the private seed (scratchpad `seed-money.sql`, rebuilt by `seedgen/make_seed.py` from the downloaded sheet) once on the real project for Dave's account only (replace `DAVE_USER_ID` after checking it with Dave); show Dave the counts first. It also adds the task "Renew the BankSync key" (due 10 Dec 2027, shown from 26 Nov 2027): Dave said on 10 Dec 2026 his key lasts a year.
4. Dave: sign up to BankSync (about A$10 a month), create a **read-only** key (`banks:read`), add it in Vercel as `BANKSYNC_API_KEY` (Production) himself; then Money → Accounts → Bank feed → Connect, approve, and link each found account to one of his five.
5. Dave types his balances (or waits for the bank feed), sets his allowance and payday, and checks the tax brackets.

**Before D-1 (8 Dec 2026):** batch **M-0 is live** (`0030` on both projects, `main` at `0d733b6`). The GitHub checks and font fixes are live too (`main` at `fb99a0a`). Check that the first full GitHub test run passed (Actions tab). Done: **Dave added the 4 GitHub secrets** (TEST project only: `TEST_SUPABASE_URL`, `TEST_SUPABASE_PUBLISHABLE_KEY`, `TEST_SUPABASE_SECRET_KEY`, `TEST_PIN_PEPPER`; values from `.env.test`) so the GitHub checks run the tests (until then they skip the tests with a warning). After the first night on Schedules: check Settings → Backups shows a fresh checked backup, and restore that file on TEST (the restore test re-run). The old Cron job stops when the new deployment goes live (both would run the backup twice).

**Before M-0 (7 Dec 2026):** batch L-3 (PIN login, paste your login link) is **live** (`0029` on both projects), plus a follow-up release the same day (Dave: "this isn't working"): the login screen is now two plain sections (PIN; email link with the paste box under it), Login PIN is its own Settings section, and pasted links wrapped by an email app's link-checker work (`main` at `a1e1cce`, no database update). Dave asked for a fixed temporary PIN 3314: refused (a password in code anyone with his email could use); he sets it himself in Settings from Chrome. Ask Dave whether pasting the emailed link logged him in to the home-screen app, and whether he set his PIN (Settings → Account). Batch L-2 is live too (`0028` on both projects, 17 Dev board cards marked live). Ask Dave to set his habit times and tap "Make it a repeating task" on Gym, and how the habit blocks look on his iPhone. Still waiting on Dave: time zone, Face ID, GitHub checks, reminders (a or b), and the set-up items (Google, Gmail, money/BankSync).

Each item needs its own short plan (Plan Mode) and Dave's OK before code. Guardrail work, new vendors and costs always need Dave explicitly, even inside a batch.

0. **Batch J-0: voice anywhere, part 1 (3 Dec 2026, plan approved by Dave). Pushed 3 Dec; `0023` run on both projects (Dave).** ADD-LATER 76 part 1.
   - **Dave's answers:** "edit the whole program" = change his own things anywhere (app ideas saved as notes, the app never rewrites itself); changes outside the box = a tick list first; two batches (J-0 now, J-1 later).
   - **The 🎤 on every text box:** `VoiceAnywhere.svelte`, mounted once in `(app)/+layout.svelte`. Shows beside the focused text/search/url box or textarea (`wantsVoice`); never on email, password, number, date, read-only, or anything inside `data-no-voice` (the voice dump and Ask have their own). Tap, talk, tap: the words go to `/api/voice` (`fill`), the AI (`voice_field`) returns `words` (tidied) or `answer`; the text goes in at the cursor and fires an `input` event, so bound boxes update. Nothing is saved until the box's own Save. Answers show "AI answer: check it before saving". Paused / over cap / failure: the words go in as said, with the reason.
   - **Ask on every screen:** `AskPanel.svelte` (bottom right, beside the section button). Speak or type; the AI (`voice_ask`) returns answers, todos (dump item shape), ideas and changes. "Put in the Dump" posts the ticked todos (`dump`): re-checked with `validateSorted`, then `applySuggestions` (dump agent, gate). "Save ideas" posts `ideas`. Changes are only listed (J-1). Answers have Copy (tasks have no notes field, so not "into the Dump as a note" as first planned).
   - **App ideas:** `app_ideas` table, `src/lib/server/app-ideas.ts`, Settings → App ideas (list, ×, Copy all).
   - **Code:** `src/lib/speech.ts` (shared listening, now also used by `VoiceDump`), `src/lib/server/ai/voice.ts` (`fillField`, `askAnything`, `validateFill`, `validateAsk`, `readField`), `src/lib/server/voice-api.ts` (`voiceRequest`: login, JSON only, limits, jobs fill/ask/dump/ideas), `src/routes/api/voice/+server.ts`. `DAY_NAMES` moved to `days.ts`.
   - **Database (`0023_app_ideas.sql`):** `app_ideas` with row-level security, 1–500 characters; `app_db_version()` → 23, `DB_VERSION` = 23; in `BACKUP_TABLES`.
   - **Tests:** `tests/voice-anywhere.test.ts` (16). Full suite in one go: 450 passed, 1 skipped, 1 failed (the round 🎤 broke the no-round-shapes rule; fixed, and that file re-run: passing).
   - **Checked in the browser (phone and iPad):** "tomatoes" filled the Pantry box (US$0.0001); a tomato question filled in an answer with the note; Ask answered an egg question, put "Call Mum" (due tomorrow) in the Dump and saved an idea, listed "move the dentist" as a change; the 🎤 on task edit at iPad size; no 🎤 on email/password/number/date/tick boxes; no console errors. The test browser can't hear, so the microphone was stood in for; **Dave checked real speech on his phone after the push: "It works" (3 Dec).**
   - **Fixed along the way:** Ask missed "tomorrow" on a todo (prompt now spells out dates and "said"); the note under the 🎤 was squashed at the screen edge (now opens leftwards, and taps pass through it); the 🎤 was round (the look rules say no round shapes).
   - **Dave's steps:** 1. Run `0023` on `around-the-sun` (real; test is done). 2. `git push`, then "Update ready". 3. Try 🎤 on the Pantry box ("tomatoes", then a question) and Ask.
   - **Also 3 Dec (evening):** while wiping the restore-test copy from Test Alice, her starter categories were removed too; the backup tests caught it and they were put back (test data only).

0i. **Batch I-0: daily-use polish (3 Dec 2026, plan approved by Dave). Pushed 3 Dec (`72ea1b3`).** ADD-LATER 39, 46, 48, 49, 65, 66, 69, 70, 71.
   - **Custom repeats (39):** the Repeats wheel has **Custom…**: a number, days/weeks/months, and **after I tick it** (default) or **on a fixed schedule** (`RepeatCustom.svelte`, used by `DateRepeat` and `TaskEdit`). After-tick = the next copy is due N after the tick day, but never on or before the copy just ticked (then the day after it). Fixed = every N from the start date (`repeat_anchor`), month ends like the monthly repeat. Calendar ↻ dates for after-tick are labelled a guess. Code: `recurrence.ts` (`CustomRepeat`, `customOf`, `REPEAT_UNITS` with limits 365 days / 52 weeks / 24 months, the `custom` argument on `nextTaskDate`/`repeatDates`/`taskRepeatsOn`/`repeatLabel`), `tasks.ts` `updateTask` (`repeat_every`, `repeat_unit`, `repeat_from` = after/fixed) and `tick`.
   - **My day ends at (48):** `profiles.day_ends_at`, default **03:00**, choices midnight to 5 am (Settings → Awake hours). `todayIn(tz, now, dayEndsAt)` in `days.ts`; `todayFor()` passes it, so every "today" in the app follows it (ticks, reviews, "tomorrow", meals, workouts). Google sync's window still uses the plain date (`google/sync.ts` calls `todayIn` directly).
   - **Phone (65, 66, 69):** Plan's **Day | Dump** switch under 600px (remembered as `plan-side`; the Dump tab shows the "to sort" count); Calendar month cells show **dots** under 600px (filled = work, amber = shift, grey = event, outlined = task, dashed = Google); **tap targets** at least 32px on a phone. The shared **`.hit`** class in `theme.css` gives a small tick box a 32px tap area without changing how it looks.
   - **Header (49):** Settings and Safety are bigger (36px tall). **Log out** moved to Settings → Account with a "Log out?" check.
   - **Error page (46):** `src/routes/+error.svelte`: plain words, Try again, Go to Today.
   - **Safety page (70):** practice buttons folded under "Practice (for testing)", closed by default.
   - **Starter habits (71):** `ownHabitFor()` in `habit-library.ts`: a habit you made with the same name (and the same routine for "Brush teeth") shows as "on · yours", and switching the starter switches yours. Nothing new is stored and no permission changed.
   - **Database (`0022_repeats_day_end.sql`):** `tasks.repeat_every` (1–365), `repeat_unit`, `repeat_after_done`, all three set together only on `repeat_kind = 'every'` (`tasks_repeat_every_complete`); the repeat-kind check renamed `tasks_repeat_kind_ok`; `tick_task()` copies the three; `profiles.day_ends_at` (00:00–05:00); `app_db_version()` → 22, `DB_VERSION` = 22. New columns only, so no backup list change.
   - **Tests:** `tests/polish.test.ts` (31), including a habit ticked at 12:30 am (fake clock) landing on the day before.
   - **Dave's steps:** 1. Run `0022` on `around-the-sun` (the real project; test is done). 2. `git push`, then tap "Update ready". 3. Set the prescription task to Custom: every 47 days, after I tick it.

0a. **Batch H-0: Food, Workouts and the section wheel (3 Dec 2026, plan approved by Dave). Pushed 3 Dec (`9ffc654`).**
   - **Section wheel (Dave's idea: "one button and a scroll, like the Apple alarm"):** the bottom tab bar is gone. One button shows the section you're in; tap it and a wheel of every section slides up (`src/lib/components/SectionWheel.svelte`, list in `src/lib/sections.ts`, icons in `SectionIcon.svelte`). Tap a section to go, or scroll and press Go; Escape or a tap outside closes. The Plan "to sort" badge shows on the button. **Add a new section to `SECTIONS` and it appears in the wheel.**
   - **Food (`/food`):**
     - **Meals:** breakfast, lunch and dinner. Tap Healthy or Not so healthy, then a 0–100 slider (50 = the line), plus a note. A 7-day strip. The shared `MealLog.svelte` is also in the nightly review ("Meals today").
     - **Shopping list:** by aisle (9 aisles), tick bought, "Clear bought". Never the same thing twice (the database refuses).
     - **Pantry:** plenty / low / out. Low or out goes onto the list once; buying it sets it back to plenty; plenty again takes it off the list.
     - **Recipes:** title, serves, minutes, tags, ingredients with aisles, steps and source. "Paste a recipe" uses the AI (`ai/recipe-reader.ts`, feature `recipe_paste`) to fill a draft you check and save; planted instructions are flagged. Nutrition is optional and needs a source and date (app and database). One tap puts the ingredients on the list (no doubles). Your Settings dislikes are flagged (whole words). One recipe page: `/food/recipes/[id]`.
   - **Workouts (Habits screen, "Workouts" fold, `WorkoutsFold.svelte`):** weekly targets per type (strength, cardio, mobility, sport, other), each optionally linked to a habit. Logging a workout (type, day, minutes wheel, note) ticks the linked habit for that day (once). The week line reads "Strength 1 of 3". Removing a workout leaves the tick.
   - **Defaults Dave didn't choose (he can change them):** a workout log plus a weekly view; the recipe library starts empty (his own recipes plus paste-in).
   - **Code:** `src/lib/food.ts`, `src/lib/workouts.ts`, `src/lib/server/food.ts`, `src/lib/server/workouts.ts`, `src/lib/server/ai/recipe-reader.ts`, `RecipeForm.svelte`. `DB_VERSION` = 21, and the seven tables are in `BACKUP_TABLES`.
   - **Tests:** `tests/food.test.ts`, `tests/workouts.test.ts`, `tests/sections.test.ts`, plus the backup seed.
   - **Checked in the browser:**
     - a meal, Rice low → on the list → bought → plenty
     - a real recipe paste (US$0.0003; the planted line was flagged), saved, and its ingredients put on the list
     - the wheel's open, tap and Escape
     - a workout ticking the linked habit
     - "Meals today" in the review
     - no sideways scrolling at phone size
   - **Dave's steps:**
     1. Run `0021` on `around-the-sun` (the real project; test is done).
     2. `git push`, then tap "Update ready".
     3. Set the workout targets (link Strength to "Workout").

0b. **Batch G-0: change your tasks by voice (2 Dec 2026, plan and new permissions approved by Dave). Pushed 3 Dec.**
   - **What:** the Dump's voice panel has two choices: **Add new things** (as before) and **Change my tasks**. In the new mode the AI gets your words plus your newest 150 open tasks as labels T1, T2… (never ids), and suggests changes: title, category, rank, due date (set or clear), time needed, planned day (a date, or back to the Dump), done, delete. New things you mention are added to To sort as usual.
   - **Review list:** each change shows old → new with a tick box; **done and delete start unticked** and show in red. **Apply** runs only the ticked ones; **Undo all** puts every field back (ticks and deletes use the usual undo).
   - **Code:** `src/lib/server/ai/task-editor.ts` (prompt, schema, `validateEdits`, `suggestEdits`, AI feature `voice_edit`); `apply.ts` (`readTickedEdits`, `applyEdits` through the gate, `readEditUndo`, `undoEdits`); `registry.ts` (`dump.edit_task`, `dump.tick_task`, `dump.delete_task`, all `in_app`); `tasks.ts` `planFor()`; `plan/+page.server.ts` actions `voiceEdit`, `applyEdits`, `undoEdits`; `VoiceDump.svelte`. `dump-sorter.ts` now exports `itemSchema()`.
   - **No database update.** Tests: `tests/voice-edit.test.ts` (7).
   - **Dave's steps:** push (after F-1's `0020` is run on the real project), tap "Update ready", try it on a few tasks.

0c. **Batch F-1: invoicing, properly (2 Dec 2026, plan approved by Dave). Pushed 3 Dec.**
   - **Dave's answers (2 Dec):** "Open in Mail" failed in **Chrome on his Windows PC**; he bills both people and companies; **not GST-registered**; shifts not in the app yet (one so far, more coming); **PayID later** (he must set up a business PayID first).
   - **Why Open in Mail did nothing:** on his PC Windows hands `mailto:` links to Chrome (`UserChoice` = `ChromeHTML`), and Chrome has no email site set up to handle them. Fixed with "Open in Gmail" / "Open in Outlook" (web compose links in a new tab), "Open in mail app" (`mailto:`), and Copy address/subject/message buttons. The last-used way goes first (`localStorage`). "Mark as sent" is now its own step after opening, so nothing waits before opening mail (the iPhone side).
   - **Built:** clients with first name, last name and optional company ("Company, Attn: First Last"; the email greets the first name); saved services and rates (new `services` table); lines with an optional date and unit; **Bill my shifts** (pick dates and a service; your past work blocks become lines, hours × rate; a block can be on only one non-cancelled invoice); **Bill again**; overdue shown quietly (list, "Owed to you", one weekly-review line, no alerts); paid date (chosen when marking paid, never in the future); a **Tax year** fold (invoiced, received, still owed, GST if any) with a CSV download (`/invoices/export?fy=2026`; cells can't become spreadsheet formulas); a blank-ABN warning; search and filter; usual notes; due-date choices (days, end of month, end of next month).
   - **Enforced by the database (`0020_invoicing_more.sql`):** `services` has row-level security (own rows); `clients.name` is built from the parts by a trigger (old backups with only `name` keep it); `invoice_lines.block_id` must be one of **your own** work blocks (two-column link) and a trigger refuses a block already on another non-cancelled invoice; `invoice_guard()` now keeps `paid_on` only while paid; `create_invoice()` adds your usual notes. `app_db_version()` → 20, `DB_VERSION` = 20. `services` is in `BACKUP_TABLES`.
   - **Tests:** `tests/invoices-f1.test.ts` (21), plus the F-0 file and the backup seed updated.
   - **Dave's steps:** run `0020` on `around-the-sun` (the real one; test is done); `git push`; tap "Update ready"; check each client's first/last name (existing ones were split automatically: two words → first + last, anything else → company).
   - **Not in F-1:** PayID (Dave, later), part-payments, and everything in `INVOICING-PLAN.md` §5 (send from the app, PDF sharing, pay links, reminders: need his OK or the Gate). Logged as ADD-LATER 73.

0d. **Batch F-0: a simple Invoices tab (2 Dec 2026, Dave's request: he contracts and needs to bill). Live.**
   - **Built:** a sixth tab, `/invoices`. Business details (name, ABN with check-digit check, address, contact, "how to pay me" text, a PNG/JPG logo up to 300 KB stored in the database, never SVG, an accent colour, a GST-registered switch giving "Tax invoice" + 10% GST, number prefix and next number, payment terms). Clients. Invoices with lines (qty/hours × rate, whole cents), Draft → Sent → Paid (or Cancelled).
   - **Export:** `/invoices/[id]/print` (route group `(print)`, outside the menus, always white) and the device's own "Save as PDF". No PDF add-on.
   - **Email:** a draft panel (To, Subject, Message from an editable usual message with `{client} {number} {total} {due} {business}`), "Open in Mail" (a `mailto:` link; Dave attaches the PDF and sends himself) and "Copy". **The app sends nothing itself.** Sending from the app needs an email service and the Gate (ADD-LATER 72).
   - **Enforced by the database (`0019_invoices.sql`):** row-level security on all four tables; invoice numbers unique per person and taken in one step (`create_invoice()`); only a draft can be edited, have lines changed or be deleted; a sent invoice copies the business and client details onto itself (`snapshot`), so later edits can't rewrite it; status moves only draft→sent, sent→paid/cancelled, paid→sent; a client with invoices can't be deleted. `app_db_version()` is now 19 and `DB_VERSION` is 19.
   - **Backups:** the four tables are in `BACKUP_TABLES` (`business_profiles`, `clients`, `invoices`, `invoice_lines`, in that order).
   - **Later:** the tab moves inside "Business finances" with the money batch (ADD-LATER 58, 72).
   - **Dave's steps:** run `0019` on `around-the-sun-test`, then `around-the-sun`; `git push`; tap "Update ready"; fill in business details.
   - **Dave's feedback (2 Dec, after using it live):** works well. He wants first and last names for clients, and **"Open in Mail" didn't work**. He asked for a deep dive to make invoicing "top tier", with competitor research. **See `INVOICING-PLAN.md`:** the likely mail cause (opening Mail after waiting for the database loses the tap permission on iPhone), a competitor snapshot, an ATO rules check, the proposed batch F-1 (no new services), the later items that need his OK or the Gate, and 6 questions for him. **Answered and built as batch F-1** (item 0 above).
   - **Test suite, all at once:** it seemed to stall on 2 Dec, but after clean-up pass 1 it ran in one go (`npm test`) in 12 minutes: 384 passed, 1 skipped (the live AI test). See `CODE-HEALTH.md` for where the time goes.

1. **Batch E-0: built 1 Dec 2026, live 1 Dec; the backup run and sign-offs are still open (see §1 update).**
   - **The plan:** Dave approved it. It's saved in `C:\Users\Spade\.claude\plans\concurrent-nibbling-heron-of-da67b50a-a951-456b-b5b4-783c5ea63cc7.md`.
   - **1a. Backups cover everything** (test 6).
     - `work_series` and `work_blocks` are now in `BACKUP_TABLES`, both before `tasks`.
     - **Left out on purpose:** the three Google tables and `backup_runs`. They're listed with reasons in `BACKUP_LEFT_OUT`, and Dave approved this with the plan.
     - **Version tag:** `SCHEMA_VERSION` now equals `DB_VERSION` (`src/lib/db-version.ts`, now 18).
     - **The coverage test reads the database's own table list:** the test project's API description, fetched with its secret key. A new table can't be forgotten again.
     - **Different from the plan:** that table list replaced the planned `user_data_tables()` database function. So `0018` only adds `app_db_version()`.
   - **1b. The AI cap fails safe** (test 3).
     - If this month's spending, the boosts or the cap can't be read, the cap counts as reached (`budget().readable`).
     - If a billed call's cost can't be saved after one retry, the app turns on Pause everything and logs why (`pauseForUnsavedCost` in `ai/claude.ts`).
     - The Settings meter says "Couldn't check" instead of showing $0.
     - The tests use `breakTable()` in `tests/ai-helpers.ts`, which fakes an outage on one table.
   - **1c. "Couldn't load… nothing is lost", with Try again.**
     - It's on Today, Plan, Calendar, Habits, Goals and the nightly review (`loadTracker()` in `src/lib/server/load.ts`, and `LoadProblem.svelte`).
     - **Still treated as empty:** a failed background read (weekly-review extras, logs).
     - **Database update check:** `app_db_version()` (from 0018) is compared with `DB_VERSION`. If the database is behind, a red strip shows across the top of every screen.
     - **Every future migration must replace `app_db_version()` with its own number and bump `DB_VERSION`** (§9.3).
   - **1d. Security settings.**
     - A content security policy (`csp` in `vite.config.ts`): everything from `'self'`, `frame-ancestors 'none'`, inline styles allowed.
     - Safety headers (`src/lib/server/security.ts`, applied in `hooks.server.ts`).
     - `httpOnly` login cookies.
     - **Checked locally:** login, fonts, the voice dump (microphone allowed), every screen in both looks, no console errors.
   - **1e. "Update ready: tap to refresh":** one quiet line at the top. It uses `updated` from `$app/state`, which checks every 10 minutes and whenever the app comes back to the front. Not seen live yet, because a new version only exists after a push.
   - **Dave's steps, in order:**
     1. Run `0018` on the test project, then on the real one (§7.3).
     2. Run `git push`, wait for Vercel to say Ready, then fully close and reopen the app once.
     3. Check the real app: no red strip. After the next push, "Update ready" should appear.
     4. **Real backup run** (below).
     5. **Restore test** (below).
     6. **Sign-offs:** test 6, the test 3 fail-safe addition, Phase 4, and the +US$1 boost.
   - **The real backup run (test 6, ADD-LATER 31).** First ask Dave two yes/no questions (never the values): did he keep `BACKUP_ENCRYPTION_KEY`, and did he replace the R2 key (§3.3)? Ask Dave what Settings → Backups says now: the nightly cron is due at 16:00 UTC, which is 02:30 in Adelaide. If it still says "Backups aren't set up yet", follow the steps in `ADD-LATER.md` item 31:
       1. Make a new `CRON_SECRET`, copied to the clipboard, never pasted in chat.
       2. Save it in Vercel and redeploy.
       3. Trigger the backup from the Terminal with the PowerShell command in §7.6, and read STATUS 200/401/503/500.
     - **Then the restore test:**
       1. Dave downloads one `.atsb` file from the R2 bucket.
       2. `BACKUP_ENCRYPTION_KEY` must be in `.env.test` (§3.3).
       3. Run `node scripts/restore-backup.ts <file> test-alice@example.com`. It restores into the TEST project only. It ends with **"✓ Every table matches the backup"**, or lists the tables that differ (fixed 2 Dec: it used to stop counting at 1,000 rows per table).
       4. Compare row counts.
     - Then Dave signs off test 6.
2. **The Gate.** Ask Dave to sign off Phase 4, the +US$1 boost, test 6, and the test 3 fail-safe addition from E-0. Then record "all 7 signed off, Gate passed" in `GUARDRAILS.md` and the spec.
3. **After the Gate: connect Dave's real Google Calendar (batch C part 2, live step).**
   - **Dave's setup:**
     - A Google Cloud project in "testing" mode, with him as the only test user.
     - An OAuth client whose redirect address is `https://around-the-sun-tau.vercel.app/settings/google/callback`.
     - In Vercel: `GOOGLE_CLIENT_ID`, `GOOGLE_CLIENT_SECRET` and `TOKEN_ENCRYPTION_KEY` (32 random bytes, base64). Then redeploy.
   - **Then:** Settings → Connected accounts → Google, tick the calendars to read, approve. Check that it can't write anywhere except its own "Around the Sun" calendar.
   - **Note:** Google's testing mode needs signing in again about every 7 days.
4. **Batch D: money (Section 4).**
   - **First message of that plan:** ask Dave for his old budget spreadsheet (business and personal; see memory `budget-spreadsheet-first`).
   - **Bank feed: BankSync** (Dave, 1 Dec: "BankSync now"; ADD-LATER 56 has the details from BankSync's own pages).
     - CSV import stays as the free backup.
     - **Sign up only after the Gate.** Build and test against a **pretend BankSync**.
     - Read-only key, built as a **swappable source** (so an accredited provider can replace it if other people join; ADD-LATER 40).
     - The price still goes in the plan for Dave's OK.
   - **Fold in ADD-LATER 18** (work mode, pay cycle, recent payday).
   - **Xero** business dashboard: read-only, Starter tier, AUD 0.
   - **Money agent rule:** it has no action that moves money; AUD 0 autonomous spending is enforced by the registry.
5. **Still to come from the "everything else" plan** (`C:\Users\Spade\.claude\plans\tender-mixing-treasure-of-2fb72c90-….md`). Each gets a fresh plan:
   - Gmail (read, reply, send, archive, unsubscribe; email to Dump)
   - Food module
   - Workouts (basic tick plus a source slot; Grow State only if it has a public API)
   - calendar reminders for things due (the only notifications allowed)
   - travel time (Maps, off by default)
   - week view
   - passkeys
   - error boundaries per module
   - QA
   - **Superseded parts of that plan:**
     - the "4 tabs + More menu" idea (now 5 tabs; a More menu will be needed once Food, Money, Workouts and Email exist)
     - "Basiq" (now probably Bank Sync)
     - three-level habit ticks (now done / not done)
6. **Small open items:**
   - ADD-LATER 30: move the backup cron to Vercel "Schedules". Not urgent; needs a short plan.
   - Spec tidy-up (§3.5). It's a spec change, so it needs Dave's OK and a change-log line.
   - **Optional, not approved:** put dated items that are still unsorted into the Dump's "Has a date" group (§3.7). Dave said "Okay, I got you", which isn't a yes. Only build it if he asks.

---

## 3. Known problems, gaps and loose ends

### 3.1 Backups missed the work-block tables (FIXED in batch E-0, 1 Dec 2026)

Kept for history. The fix is in §2 item 1a. What's left for test 6 is the real run and the restore (§3.2, §3.3).

- `src/lib/server/backup/format.ts` → `BACKUP_TABLES` listed 19 tables. It was **missing `work_series` and `work_blocks`** (migration 0016) and the three Google tables (0017).
- `SCHEMA_VERSION` was still **12**, but the latest migration was **0017**.
- **Why it matters:**
  - Dave's roster (support-work shifts and his own blocks) isn't backed up.
  - Worse, `tasks.block_id` has a foreign key to `work_blocks` (`tasks_block_own`). Restoring a backup that has any task tucked into a block will **fail** with "Could not restore tasks", because the blocks it points at aren't restored.
- **Why the tests didn't catch it:** the "every table with personal data is in the backup" test in `tests/backup.test.ts` only checks a fixed list of 9 table names.
- **Fix:** see §2 item 1. It's guardrail work, so plan it, test it, and record it in `GUARDRAILS.md`.

### 3.2 The nightly backup has never run for real

- The Vercel cron (`vercel.json`: `/api/cron/backup`, `0 16 * * *`) shows Active, but "Invocations: —".
- Pressing Vercel's Run button didn't seem to do anything.
- `CRON_SECRET` is saved in Vercel but can't be revealed, so it may need replacing to trigger the backup by hand.
- Settings → Backups showed "Backups aren't set up yet". That's the `none` state: no `backup_runs` row yet.
- Steps: `ADD-LATER.md` item 31, and §7.6 for the command.

### 3.3 Backup secrets to confirm with Dave (don't ask for the values, only whether they exist)

- **`BACKUP_ENCRYPTION_KEY`:** without it no backup can ever be opened, and Vercel can't show it again.
  - Ask Dave whether he kept a copy in a safe place, as `.env.example` told him to.
  - If not, make a new one before the restore test, save it in his password manager, put it in Vercel, and redeploy.
  - It must also go in the local `.env.test` for `scripts/restore-backup.ts`. `.env.test` currently has only the three `TEST_SUPABASE_*` values.
- **R2 key:** an R2 access key was shown in a chat on 30 Nov, and replacing (rotating) it was advised. It's unknown whether Dave did. If he made a new key, Vercel must have the new `R2_ACCESS_KEY_ID` and `R2_SECRET_ACCESS_KEY`.
- **`backup_reader` password:** the read-only database login made by migration 0012. Its password is set by hand in the SQL editor (`alter role backup_reader with login password '…'`), and `BACKUP_DATABASE_URL` in Vercel must use it.

### 3.4 Sign-offs still open

- Phase 4 as a whole
- the +US$1 boost
- test 6

`GUARDRAILS.md` has no rows for the D-0, D-1 and D-2 batches. They added no tables, no permissions and no agent actions (D-1's "Make this a habit" is the person's own action, `habitFromTask`), so nothing needed sign-off. Still, say so if Dave asks.

### 3.5 Spec text that's out of date (needs Dave's OK to change; it's the master copy)

- **Habits section:** `SPEC.md` still describes the **three-level tap box** (red ⅓, orange ⅔, green full). Since v0.10 a habit is **done or not done**: one tap fills the box in the accent colour, and older part-done ticks count as done.
- **Nightly review step 1:** still says "same tick levels as Today".
- **Money → Bank feed:** still says "decided: Basiq". Dave chose **BankSync** on 1 Dec (ADD-LATER 56), so the spec needs updating (a spec change: Dave's OK plus a change-log line).
- **"Calendar and shifts":** says "Two-way sync". The built design reads the calendars you approve and writes only into the app's own "Around the Sun" calendar (v0.10).

### 3.6 Small things noticed, not fixed

- **App colours:** `static/manifest.webmanifest` still uses the old colours (`#1f2a44`). `src/app.html` uses `#05080d`. This is cosmetic (the splash/title-bar colour of the installed app).
- **Seen once, never reproduced (batch A):** after picking a category, an item left To sort but didn't appear in the sorted list until a reload. The save had worked.
- **Vercel notice:** Vercel says "Cron jobs" are being replaced by "Schedules" (ADD-LATER 30). The cron is still Active.
- **Never checked on real devices:** iPhone, iPad and real Google sign-in. All local click-throughs were in the desktop app's browser, set to phone or iPad sizes.

### 3.7 The open Dump question (no change agreed)

- Dave asked why an item with a date (e.g. a Friday thing) still sat at the top of the Dump.
- **The answer given:**
  - The "Has a date" group only covers **sorted** items.
  - An item still in **To sort** stays up top until its category is picked.
  - A date the AI only *guessed* isn't a real due date until accepted (✓ Looks right).
- **Offered:** move really-dated items into "Has a date" even while unsorted. Dave said "Okay, I got you": **not approved**. Don't build it unless he asks.

---

## 4. Dave: who he is and how to work with him

### Who he is

- Dave owns the project and is a **beginner**. The app is built around how he lives, for ADHD, creative and entrepreneurial people.
- He's based in **Adelaide**: the app's default time zone is `Australia/Adelaide`, which is UTC+10:30 in summer.
- His work: rostered **support-work shifts** plus **his own business**, so the money side needs business and personal.
- **Devices:**
  - a Windows PC (this machine)
  - an iPhone, with the app installed from the live address
  - an iPad Pro 12.9" (2019) in Chrome for nightly reviews
  - he has mentioned a Mac too
- He showed the app to his friend **Henry** (see §17).
- **He runs several Claude chats at once** and names them. "Build Genesis" was the main build chat until 1 Dec; "Build Nexus" looks like the next one; "Add Later" collects wishes and did the 1 Dec review. They all work in the same folder and share the test project (§13 item 18).

### How to talk to him

- Plain language, step by step, assume no technical knowledge (this is in `CLAUDE.md`). Short sentences. Lists for anything he has to do, with exact clicks, file names and line numbers.
- For anything he does himself (Supabase, Vercel, Cloudflare, Terminal), give **numbered steps** and say what he should see when it worked ("Success. No rows returned").
- He's casual ("bro", "dude") and swears when something's frustrating. Stay calm, friendly and to the point. When something broke, say plainly what happened and what fixes it.
- **He mostly sends voice notes.** They're long, run-on, and often contain several requests at once. Pull out every request, list them back briefly, and don't drop any. Common mishearings:

| He says (dictated) | He means |
|---|---|
| "Basic" | **Basiq** (bank-feed service) |
| "Bank Sync" | the bank-feed service he now wants instead of Basiq |
| "Cloud fair" | **Cloudflare** (R2 backup storage) |
| "Phil says ready" | probably "Still says Ready" (a Vercel deployment) |
| "Build Genesis" | the name he gives the **main build chat**. He also runs an "add later" chat that only collects wishes |
| "rejig / rearrange button" | the **↻ Re-sort** button in the Dump toolbar |
| "tool stack", "toolbox stack" | the row of small icons on each item (quick tools) |
| "the sorting icon", "categorize flashing button" | the pulsing **⇅** icon (needs a category) |
| "bump over" | the **←** arrow that moves a Dump item into the day |
| "sort it out button" | the voice dump's "Sort it out" button |
| "compute", "quota", "my weekly limit" | his Claude usage limit |
| "the frog" | the day's one main task (see the glossary) |

### What he likes and wants

- **Bigger batches:** one plan, one build, one test round, one sign-off. He hates approving every small step (memory `build-in-bigger-batches`). But the plan, guardrails, vendors and costs still need his explicit OK.
- **To save his usage limit:** plan on Opus, build on Sonnet or Opus on low effort. Ask him to switch the model after a plan is approved.
- **A clean UI:**
  - icons over text, everything on one line on a computer (phones may wrap)
  - **no pill shapes**
  - things that need attention **glow or pulse**
  - collapsible sections
  - **wheel pickers** instead of dropdowns, except the category dropdown in edit boxes, which he asked to keep
  - quick tools on items, with the **pen opening the full edit**
- **Two looks:** Sci-fi (blue and orange) and Clean (white or near-black with sun orange), each dark and light. He likes the day-blocks strip and the habit squares. Showcase screenshots are taken in Clean.
- **Cheap to run:** free tiers, a small AI model, and a hard spending cap. He also wants AI costs shown in **tokens**, not words.
- **Wishes go in `ADD-LATER.md`:** when he says "add this to later", append it there and don't build it (memory `add-later-features`).
- **"Others too, maybe"** (1 Dec, ADD-LATER 40). Other people might use the app one day. Don't spend anything on that yet, but avoid choices that only work for one person. ADD-LATER 40 has a checklist of what must be done before anyone else gets an account.

### How things get done in practice

- **After every update, a clean-up pass (Dave, 2 Dec 2026).** Give Dave a short report, then apply the tidy-ups that don't change behaviour (duplicates, dead code, simpler code), with tests, one commit per kind of change. Log it in `CODE-HEALTH.md`, which also lists where shared helpers live. Safety code, migrations already run and behaviour changes still need his OK.

- **Pushing:** you commit locally. Dave pushes with `git push` in the Terminal panel. Your own `git push` gets refused by the auto-mode safety check; don't retry it or work around it. `! git push` typed in chat does **not** run in the desktop app.
- **Migrations:** Dave runs them by hand in Supabase → SQL Editor, on the test project first and then the real one (§9). Every push that has a migration must come with step-by-step "run this file on the real project" instructions. **If he reports "my data is gone" or "empty lists" after an update, it's almost certainly an unrun migration** (memory `run-migrations-on-real-db`).
- **"It's not showing" after a push:** check the push happened (`git fetch` then `git status`), then that Vercel's newest deployment says **Ready**, then have him swipe the app fully closed and reopen it (Ctrl+Shift+R on a computer). "404: DEPLOYMENT_NOT_FOUND" on the phone means it saved an old version address: re-add the app from the main address (memory `live-app-refresh`).

---

## 5. The rules as they're applied in practice

All of this comes from `CLAUDE.md`. This is how it has actually worked.

- **Plan Mode for every feature or multi-step change.** A plan covers:
  - goal and how we'll know it works
  - files
  - new dependencies or services
  - costs
  - risks
  - how to undo it

  Then **wait for Dave's OK**. "Yes, start building" or "Yes, plan batch X" are the usual approvals. Silence or "okay, I got you" is **not** approval.
- **An approved plan covers that plan only.** Anything new (a vendor, a cost, a permission, extra scope) needs a new OK. Ideas from the "add later" chat only go into a batch when Dave says so.
- **A guardrail isn't built until it's enforced in code, tested, and signed off by Dave.** Record each as rule → how it's enforced → test → sign-off in `GUARDRAILS.md`. Never say a protection is active when it isn't.
- **Spec and guardrail changes** get a version, date and reason in the change log. `SPEC.md` is at v0.13 and `CLAUDE.md` at v0.2. Only Dave approves guardrail changes. `CLAUDE.md` hasn't changed since v0.2, so don't edit it without his OK.
- **Made-up test data only** in development: Test Alice and Test Bob in the TEST project. Dave's real data lives only in the real project, which tests never touch (`tests/test-supabase.ts` refuses to run if `.env.test` points at the real project).
- **Secrets** never go in chat, code, the repo, the spec or `CLAUDE.md`. They go only in Vercel's environment variables or the local `.env` / `.env.test`. When Dave must make a secret, give him a Terminal command that copies it straight to his clipboard. He pastes it into Vercel, never into chat.
- **The Gate:** no real Google, email or bank account connects until all 7 safety tests pass and Dave signs off.
- **AI spending:**
  - Anthropic's console has a hard limit of **US$13/month** (about AUD 20).
  - The app has its own monthly cap (Settings → AI spending): a quiet notice at 80%, and the AI pauses at 100% while everything else keeps working.
  - "+US$1 this month" is the person's own two-step button, max 20 a month, and no agent can press it.
  - Every call's cost is logged by feature (`ai_usage`).
  - The model is `claude-haiku-5-5`. An unpriced model is refused.
- **Every batch ends with:**
  1. `npm run check`
  2. the full test suite on the test project
  3. a local click-through as Test Alice at phone size, and at 1280px or iPad size, in at least Sci-fi dark and Clean light
  4. `GUARDRAILS.md`, `SPEC.md` and `ADD-LATER.md` updated
  5. a clear commit message

  Then tell Dave plainly what wasn't checked: real devices, real logins and the real email.

---

## 6. Accounts, services and secrets

| Service | What | Notes |
|---|---|---|
| **GitHub** | `ddevilliers-code/around-the-sun`, branch `main` | Git user "Dave" with his GitHub **noreply** address (already in git config; never set his real email). The `gh` CLI is **not installed**. |
| **Vercel** | Hosts the app; auto-deploys each push to `main` | Main address https://around-the-sun-tau.vercel.app. Server functions run in **Tokyo (`hnd1`)**, next to the database (`vite.config.ts`). One cron in `vercel.json` (nightly backup). Changing an environment variable needs a **Redeploy** to take effect. Saved secrets can't be revealed again. |
| **Supabase** | Postgres and login. **Two projects** in Asia Pacific (the real one is ap-northeast-1, Tokyo) | `around-the-sun` = **real** (Dave's data). `around-the-sun-test` = **test** (Test Alice and Test Bob only). Login is the **magic link** email, using Supabase's default template: the free tier can't edit it and sends no code. **New sign-ups are switched off** in Supabase, and the app also passes `shouldCreateUser: false`. Redirect URLs are set for localhost and the Vercel address. |
| **Anthropic console** | Claude API | US$13/month hard limit. API key "around-the-sun" with **no expiry** (Dave's choice), stored only in Vercel and the local `.env`. Model `claude-haiku-5-5`, priced in `src/lib/server/ai/pricing.ts` at US$0.10 in / US$0.50 out per million tokens (source dated 3 Nov 2026; check monthly). |
| **Cloudflare R2** | Backup storage, free tier (10 GB) | Dave was guided to create bucket `around-the-sun-backups` with a key scoped to that bucket (read and write), plus an optional 90-day lifecycle rule. He reported "cloudflare done" on 30 Nov; the exact names haven't been checked. |
| **Google Cloud** | Calendar sync (later Gmail and Maps) | **Not set up yet**, as far as is known. Needed only after the Gate. Dave declined a separate test Google account, so the live check uses his real account. |
| **BankSync / Xero** | Money batch | Not set up. **BankSync chosen 1 Dec** (ADD-LATER 56): a paid vendor, signed up only after the Gate, with a pretend BankSync for building; the price goes in the money plan for Dave's OK. Xero is read-only, Starter tier, AUD 0. |

### Environment variable *names* (never write the values anywhere)

| Name | Where | What |
|---|---|---|
| `PUBLIC_SUPABASE_URL`, `PUBLIC_SUPABASE_PUBLISHABLE_KEY` | `.env` (real), Vercel | Public by design; row-level security protects the data. `src/env.ts` refuses a secret key here. |
| `ANTHROPIC_API_KEY` | `.env`, Vercel | Missing = AI off. |
| `ANTHROPIC_MODEL` | Vercel (optional) | Default `claude-haiku-5-5`; must have a price in `pricing.ts`. |
| `TEST_SUPABASE_URL`, `TEST_SUPABASE_PUBLISHABLE_KEY`, `TEST_SUPABASE_SECRET_KEY` | `.env.test` only | Test project. The secret key **only** ever goes here. |
| `CRON_SECRET` | Vercel | Vercel sends it to `/api/cron/backup` as `Authorization: Bearer …`. |
| `BACKUP_DATABASE_URL` | Vercel | Connection string for the **read-only** `backup_reader` login. |
| `BACKUP_ENCRYPTION_KEY` | Vercel (+ `.env.test` for restores) | 32 random bytes, base64. **Without it, backups can't be opened.** |
| `R2_ACCOUNT_ID`, `R2_ACCESS_KEY_ID`, `R2_SECRET_ACCESS_KEY`, `R2_BUCKET` | Vercel | Cloudflare R2. |
| `GOOGLE_CLIENT_ID`, `GOOGLE_CLIENT_SECRET`, `TOKEN_ENCRYPTION_KEY` | Vercel (after the Gate) | Missing = the Google button says it isn't set up. |
| `PIN_PEPPER` | Not set (optional; ADD-LATER 85) | Batch L-3: mixes the 4-digit PIN into the Supabase password. Missing = made from `BACKUP_ENCRYPTION_KEY`; neither = PIN login off. Changing it breaks every PIN until set again. Locally `TEST_PIN_PEPPER` in `.env.test` (test only). |
| `RUN_LIVE_AI=1` | your shell, one-off | Switches on the optional real-AI test (costs well under 1 US cent; ask Dave first). |

- **Local files:** the local `.env` holds the real project's two public values plus `ANTHROPIC_API_KEY`. `.env.test` holds the three `TEST_SUPABASE_*` values.
- **Vercel:** Dave added the backup settings on 30 Nov. `CRON_SECRET` is confirmed present; the other values haven't been checked.
- **App code:** only reads the variables declared in `src/env.ts` (public ones plus a few private server ones). Backup and cron variables are read through `process.env` in the cron route.

---

## 7. Working locally

### 7.1 Commands

| Command | What it does |
|---|---|
| `npm run check` | Type check (svelte-check). Must be 0 errors and 0 warnings. |
| `npm test` | The full vitest suite against the **test** project (serial, one file at a time, 30 s per test). |
| `npx vitest run tests/work.test.ts` | One test file. |
| `node scripts/dev-test.ts` | The local app on **http://localhost:5174**, pointed at the **TEST** project. |
| `node scripts/test-login.ts` (or `… bob`) | Prints a one-time login address for Test Alice (or Bob) on localhost:5174. Open it in the browser. No email is sent. |
| `node scripts/seed-demo.ts` | **Wipes** Test Alice's own data (tasks, habits and ticks, timer runs, events, work blocks and repeats, goals, day plans, Google copies), then fills her with realistic made-up demo data: a frog, Dump items (sorted, dated, to sort), habits with 3 weeks of ticks, a goals ladder, a Tue/Wed/Thu "Support work" roster, two events and a work block. Test project only. |
| `npm run seed:test` | Makes sure Test Alice and Test Bob exist in the test project. |
| `node scripts/restore-backup.ts <file.atsb> <test-user-email>` | Restores a downloaded backup into the TEST project (needs `BACKUP_ENCRYPTION_KEY` in `.env.test`). |
| `npm run build` | Production build (Vercel does this on push). |

- Node is v26 and runs `.ts` scripts directly (`node scripts/x.ts`); there's no build step for scripts.
- **Warning:** plain `npm run dev` (port 5173) uses `.env`, which is the **real** project with Dave's real data. Don't click around there with test data, and never seed it. Use `scripts/dev-test.ts` (port 5174) for all checks.

### 7.2 Browser checks in the desktop app

1. `preview_start` with name **`dev-test-project`** (from `.claude/launch.json`). It runs `scripts/dev-test.ts` on port 5174. If the server is already running from an earlier session it's reused.
2. Run `node scripts/test-login.ts` and `navigate` to the printed address. You land on Today as Test Alice.
3. Sizes used:
   - phone `resize_window` 390×(tall, e.g. 1400) or the `mobile` preset
   - iPad portrait 1024×1366 and landscape 1366×1024
   - desktop 1280+

   Reset to `desktop` when finished.
4. To switch looks, go to Settings → Look: Clean dark, Clean light, Sci-fi dark, Sci-fi light. **Leave Test Alice on Sci-fi dark** afterwards.
5. **Careful:** "Pause everything" sits right under the Look buttons in Settings. A tap after the page shifted once paused Test Alice; switch it back on if that happens.
6. **Don't run the test suite and click through at the same time.** Both log in as Test Alice, a new login code cancels the previous one, and tests reset her data. After a suite run, re-run `node scripts/seed-demo.ts` if you want the demo data back.
7. Full-page screenshots: a 390×1400 viewport at scale 1 gives a 780×2800 image.
8. **The pane can lose every sign-in at once** (27 Dec 2026: the live app, Supabase and Vercel, some time after 25 Dec). Check all three before sending a ship report, not after the "ship it": without them the live screens can't be looked at, a database update can't be run and a rollback can't be made from the pane. **To tell the pane from the app:** if the live app's page has no `parts` cookie either (the look, kept for over a year), the pane's own storage was cleared. The pane may also refuse the app's service worker ("unknown error occurred when fetching the script"); that is the pane too. A throwaway headless Edge with its own profile, driven over its debugging port, shows what a real browser does.

### 7.3 Running a migration (what Dave does)

1. Supabase dashboard → pick the project (**`around-the-sun-test` first**) → **SQL Editor** → **New query**.
2. Paste the whole migration file and press **Run**.
3. Expect "Success. No rows returned". If there's an error, he pastes it back.
4. Then the same on **`around-the-sun`** (real), right before or with the push that needs it.

Tell him exactly which file(s), in order.

### 7.4 Pushing (what Dave does)

1. Terminal panel (or PowerShell in `C:\Around-The-Sun-Life-Planner`): `git push`.
2. Vercel deploys in 1 to 2 minutes. Deployments → newest says **Ready**.
3. Fully close and reopen the app on his phone.

### 7.5 Reading Dave's own words from old chats

Transcripts live at `C:\Users\Spade\.claude\projects\C--Around-The-Sun-Life-Planner\*.jsonl` (see §17). To pull just Dave's messages, run a small Python script with `PYTHONIOENCODING=utf-8` (Windows console encoding otherwise fails on arrows). It should:
- read each line as JSON
- keep `type == "user"`, skipping `isMeta` and `isSidechain`
- take text blocks only (skip `tool_result`)
- drop `<system-reminder>` blocks and continuation summaries

### 7.6 Triggering the backup by hand (Terminal, PowerShell)

To make a new `CRON_SECRET` on the clipboard (then paste it into Vercel → Settings → Environment Variables → `CRON_SECRET` → Edit, Save, then Redeploy):

```powershell
$s = -join ((48..57 + 65..90 + 97..122) | Get-Random -Count 40 | ForEach-Object { [char]$_ }); Set-Clipboard $s; "New secret copied to your clipboard (40 characters)."
```

To start the backup (it asks for the app address and the secret, so nothing is saved or shown):

```powershell
$u = Read-Host "App address (e.g. https://xxx.vercel.app)"; $s = Read-Host "CRON_SECRET (Ctrl+V)"; try { $r = Invoke-WebRequest -Uri "$($u.TrimEnd('/'))/api/cron/backup" -Headers @{ Authorization = "Bearer $s" } -UseBasicParsing -TimeoutSec 120; "STATUS $($r.StatusCode)"; $r.Content } catch { "STATUS $($_.Exception.Response.StatusCode.value__)"; $_.ErrorDetails.Message }
```

What the STATUS means:
- **200:** ran (the message gives the counts)
- **401:** the secret doesn't match Vercel's
- **503:** one of the 7 backup settings is missing
- **500:** it crashed, usually the database address or password, or R2

---

## 8. How the app is built: architecture map

### 8.1 Stack

- **App:**
  - SvelteKit 3 with Svelte 5 **runes forced on** (`vite.config.ts`)
  - TypeScript 6, Vite 8, Vitest 5
  - `@sveltejs/adapter-vercel` in region `hnd1`
- **Libraries:** `@supabase/ssr`, `@supabase/supabase-js`, `@anthropic-ai/sdk`, `postgres` (backup reader), `aws4fetch` (R2 uploads), and `@fontsource/*` (fonts bundled, no font service).
- **No other libraries. Add a dependency only when it clearly earns its place, and justify it in the plan.**
- **Import alias:** `#lib/*` → `src/lib/*` (`package.json` "imports"). Server code imports with the `.ts` extension, e.g. `#lib/server/tasks.ts`.
- **PWA:**
  - `static/manifest.webmanifest`
  - `src/service-worker/index.ts`: caches only the app's own built files, never pages or data. The cache is named by version, so a new deploy replaces it once the app is fully reopened.
- **Login flow:**
  - `src/hooks.server.ts` builds a Supabase client **as the logged-in person** (cookies), never as admin, and confirms the user with `getUser()`.
  - It also puts the `theme` and `look` cookies into `<html data-theme data-look>` (`src/app.html` placeholders `%around.theme%` / `%around.look%`), so the first paint has the right colours.

### 8.2 Screens (routes)

There are 5 bottom tabs (`src/routes/(app)/+layout.svelte`): **Today · Plan · Calendar · Habits · Goals**. The header has **Settings** (with a quiet backup-problem dot), **Safety** and **Log out**. A timer bar shows across all screens when a timer runs. The Plan tab shows the To-sort count as a glowing badge.

| Route | What's on it | Server notes |
|---|---|---|
| `/` | Redirect → `/today` (or `/login`) | |
| `/login`, `/auth/callback`, `/logout` | Magic-link login. The callback always ends at `/` or `/login?error=link` (can't be used to redirect elsewhere). It accepts `code` or `token_hash`+`type`. | `shouldCreateUser: false` |
| `/today` | Day-blocks strip (one square per waking hour). **Fixed today** timeline with free gaps. **The frog** (glows until started; "feeds goal → …"). **Habits** grid by routine. **Work** blocks. **Also today** tasks (one line each: flag, timer, frog, back to Dump, pen, bin). **Done** (folded). Every section folds (remembered on the device). Two columns in landscape ≥1200px. | `taskActions`, `habitTickActions`, `workActions` |
| `/plan` | **Left:** the day (Today or Tomorrow with `?day=tomorrow`), awake hours, events, "+ Add event", "+ Work", work blocks with tucked tasks, the frog, day tasks with a drag handle, and per-task buttons (⏱ timer, 🐸 frog, ½🐸 little frog, ⤓ tuck into block, ✏ edit, → move). Then the **load check** ("Big day" etc.). **Right: the Dump.** Toolbar: 🎤 voice, 📋 paste, ＋ add, ⇅ sort menu (8 orders), ↻ Re-sort (glows when out of order, greyed when in order), ✓ Accept all suggestions. Then To sort items (AI suggestions, pulsing ⇅ = needs a category, "?" = AI question), sorted items (← bump into the day, tick, title, quick tools: flag, 🏷 category, 📅 date + repeat, ⏱ time needed, ✏ full edit, 🗑), and a **"Has a date"** group. ≈ marks a possible duplicate. | `taskActions`, `planActions`, `workActions`, `voiceDump` (voice and paste share it) |
| `/plan/review` | **Nightly review**: steps Check in → Sort new items → Leftovers → Plan tomorrow → Load check → Confirm. Mood, energy and sleep 1–5 plus sleep hours; habit ticks; sort new items one at a time (AI guess pre-picked); leftovers with Edit. Two columns ≥900px. | plus `checkin` |
| `/review` | **Weekly review**: life balance per category (time logged, ticks, gut rating), check-ins, weight, possible duplicates, habit patterns ("make this a habit?", never auto), why goals were missed. | |
| `/calendar` | Month grid. Bars for work blocks (shift/own), events, **dated tasks** (due, planned, ↻ coming repeats), and Google events ("G", once connected); up to 4 per day then "+N more". Tap a day for the list below: tick, flag, ✏ edit; "+ Work", "+ Event", "+ Task" (task dated for that day). | `taskActions`, `planActions`, `workActions` |
| `/habits` | **Your habits** (routine, schedule, category, minutes; 4-week squares; % = days done ÷ days due), ✏ edit (incl. specific weekdays), switch off (keeps history) or delete (asks twice, the name must match). **Starter habits** toggles. **Add your own.** Each section folds. | |
| `/goals` | The ladder by level (1 year, Quarter, Month…). + Add a goal; ✏ edit; 🎉 reached; missed (records why, sets a new date); let go. Progress bars never invent figures ("Nothing linked yet"). | |
| `/settings` | Look (4 buttons) · **Pause all AI and syncs** · Categories (show/hide the 3 extras) · Awake hours (usual) · Work and pay (work mode, pay cycle, recent payday) · Food likes/dislikes · Backups (status) · Connected accounts (Google: list, approve, sync now, disconnect with 2 OKs) · AI spending (monthly cap, +US$1 this month). Every section folds. | `googleList/Approve/Confirm/Cancel/SyncNow/Disconnect`, `categoryHidden`, `appearance`, `theme`, `look`, `awake`, `work`, `food`, `pause`, `resume`, `aiCap`, `aiBoost` |
| `/settings/google/start`, `/callback` | Google OAuth start and return, with a one-time `state` cookie check. | |
| `/safety` | Activity log (everything agents did or tried), proposals waiting for your OK (confirm/reject/run), and the practice actions from Phase 2. | `practice`, `confirm`, `reject`, `run` |
| `/timer` | Redirects to `/today`; holds the timer form actions. | |
| `/dump` | 308 → `/plan` (the old Dump tab). | |
| `/api/cron/backup` | The nightly backup (needs `Bearer CRON_SECRET`). | |

**Form-action pattern:** pages post to `?${query}/actionName` (e.g. `?day=tomorrow/update`) so the Tomorrow view is kept after saving. The shared action sets are in `src/lib/server/task-actions.ts`: `taskActions`, `habitTickActions`, `planActions` and `workActions`. Each returns `{ message, undo }` or `fail(400, { message })`.

### 8.3 Server modules (`src/lib/server/`)

| File | Job |
|---|---|
| `result.ts` | **The one answer shape** for any change (`Result`: ok + message, maybe an Undo or a new id; or not ok + why), with `ok()` / `no()`. Clean-up pass 1 (2 Dec): replaced 15 copies |
| `form-action.ts` | **The form-action wrapper** `formAction(work)`: signed in? → do the work → `{ message, undo }` or a 400 with the reason; plus `formId(f)`. Every screen's actions use it (except Timer's, which answers differently) |
| `tasks.ts` | `Task` type, `TASK_COLUMNS`, `capture` (optional due date), `updateTask` (every field incl. repeat and estimate), `planToday`/`planOn`/`takeOffToday`, `crownFrog`/`crownLittleFrog`, `shiftRank`, `acceptSuggestion`/`acceptAllSuggestions`, `sortAndPlan`, `tick` (RPC `tick_task`, makes the next repeat), `remove` (soft delete), `undo`, `reorderDay`, `setCategoryHidden`, `calendarTasks` (D-2) |
| `task-actions.ts` | The shared form-action sets (above, built with `formAction`) plus `loadCategories` / `loadCategoryUse` (for "most used") |
| `food.ts` | Food (H-0): meals, pantry (low/out → list), shopping list, recipes (ingredients, nutrition needs a source), recipe → list |
| `workouts.ts` | Workouts (H-0): targets per type, log (ticks the linked habit), remove |
| `invoices.ts` | Invoicing (F-0, F-1): business details, clients, invoices and lines, saved services, "Bill my shifts", "Bill again" |
| `habits.ts` | Habit CRUD, ticks (done = rating 3), starter library on/off, `deleteHabit` (needs the exact name), `dueRoutines`, `habitFromTask` (D-1: task → habit, task leaves the Dump, Undo) |
| `plan.ts` | Today/tomorrow, `dayInfo` (awake hours per day), events CRUD + undo, `confirmDay` |
| `work.ts` | Work blocks: `cleanBlock`, `ensureRoster` (creates repeat days 8 weeks ahead, `ROSTER_WEEKS`), `loadBlocks`, add/update/delete (one day or "this and later"), tick/untick (RPC `tick_work_block` sends unticked tucked tasks back to the Dump), `nestTask`/`unnestTask` (same day only) |
| `goals.ts` | Ladder loading, add/update, reach/let go/undo, new date after a miss |
| `timers.ts` | Start/stop/undo/remove runs, timing history, habit minutes |
| `review.ts` | Nightly check-in, weekly review loading, balance ratings, finish week, dismiss suggestions, habit from a pattern |
| `safety/registry.ts` | **The locked list of agents and actions** (§10) |
| `safety/gate.ts` | **The one door** every agent action goes through (§10) |
| `safety/user-controls.ts` | Only for the person's own clicks: confirm/reject/run proposals, pause/resume |
| `safety/shared.ts` | `writeLog` (activity log), `isPaused` (kill switch; unreadable counts as paused) |
| `ai/claude.ts` | `callClaude`: pause → cap (worst-case cost must fit) → call → cost log. `budget`, `addBoost` |
| `ai/pricing.ts` | Model prices with source and date; `aiModel()` refuses unpriced models |
| `ai/dump-sorter.ts` | `sortDump`: wraps untrusted text, a fixed JSON shape checked field by field (`validateSorted`), flags instruction-like text (`looksLikeInstructions`), max 8,000 characters |
| `ai/apply.ts` | Turns AI suggestions into gate actions as the **dump** agent; "said" fields are filled only for voice/typed input, **never a paste**. Also applies ticked "Change my tasks" edits and Undo all (G-0) |
| `ai/recipe-reader.ts` | "Paste a recipe" (H-0): untrusted text → a checked recipe draft; never nutrition |
| `ai/task-editor.ts` | "Change my tasks" (G-0): the AI sees open tasks as T1, T2… and suggests changes; `validateEdits` checks every field |
| `backup/*` | `format.ts` (tables, AES-256-GCM, version tag, `prepareRestore`), `job.ts` (nightly run, read-back check, skips paused people), `live.ts` (R2 storage, postgres read-only source), `restore.ts`, `status.ts` (none / ok / problem; 36 h+ = problem) |
| `google/*` | `client.ts` (OAuth and Calendar REST, a test hook `setGoogleForTests`), `crypto.ts` (AES-256-GCM token encryption), `state.ts`, `sync.ts` (connection, approve, pull, push, disconnect; `SYNC_WEEKS = 8`; `syncIfDue` every 15 minutes, called when pages load; there's no Google cron) |

### 8.4 Shared helpers (`src/lib/`)

`sections.ts` (**the menu's list**: areas, extras, the phone bar) · `forms.ts` (`keepForm`) · `food.ts` (aisles, meal slots, healthy line, pantry levels, dislikes) · `workouts.ts` (types, week counts) · `checks.ts` (**the id and date checks and trimmed text**, one copy for the whole app; clean-up pass 1) · `days.ts` (time zone, today with the day-end time, short dates) · `recurrence.ts` (task repeats daily/weekly/fortnightly/monthly/quarterly/yearly/days and custom "every N", `nextTaskDate`, `repeatDates` for the calendar, habit schedules, consistency) · `ranking.ts` (ranks, `nextRank` for the tap-to-cycle flag, `needsSorting`) · `dump-sort.ts` (8 sort orders saved on the device as `ats-dump-sort`, `splitDated`, `duplicateOf`, `applyFrozenOrder`) · `load-check.ts` (free time, plan to 80%, big day at 65%, 30-min labelled default) · `estimates.ts` (learned = median of the last 5 runs; runs over 12 h ignored) · `goals.ts` (levels, ladder rule, default dates, progress) · `habit-levels.ts` (done/not done, history states) · `habit-library.ts` (12 starter habits incl. Workout Mon–Fri 90 min; `ownHabitFor` finds your own same-name habit) · `work.ts` (kinds shift/own/hybrid, repeats, block minutes, `hoursOf`, `shiftFrog`) · `invoices.ts` (invoice maths, GST, ABN check, due dates, overdue, tax years, CSV, mail links) · `day-blocks.ts` · `review.ts` · `categories.ts` (favourites, search) · `appearance.ts` (4 looks) · `wheel.ts` (5-minute steps) · `drag-order.ts` (drag handle) · `optimistic.ts` (`instant()` = update the screen before the server answers) · `timer-forms.ts` · `theme.css` (all colours, fonts and glow as CSS variables, per look and theme).

### 8.5 Components (`src/lib/components/`)

`TaskRow` (Today/Plan task line) · `SortRow` (Dump/To-sort row) · `QuickTools` (flag, category, date+repeat, time, pen, bin; pop-ups on their own line) · `RankFlag` (tap to cycle grey → red → yellow → green) · `CategoryPicker` (search + most used; `autoSubmit`) · `DateRepeat` (due date + Repeats wheel + weekday ticks) · `RepeatCustom` (the "Custom…" repeat's wheels) · `TaskEdit` (the one full edit box, incl. "Make this a habit"; `narrow` variant) · `FoldField` (a field folded under a one-line summary) · `Fold` (collapsible section, remembered) · `WheelPicker` (time/duration wheels) · `WheelSelect` (wheel for a list of options) · `HabitGrid`, `HabitTap`, `HabitRow`, `HabitForm` · `GoalCard`, `GoalForm` · `WorkBlock`, `WorkForm` · `EventForm` · `DayBlocks` · `TimerBar` · `VoiceDump` (browser speech recognition, words shown live, draft kept on the device, "Sort it out" stops recording first) · `SortChips` · `Notice` (message + Undo) · `Icon` (the SVG icon set).

### 8.6 Look system

- `<html data-look="sci-fi|clean" data-theme="dark|light">`. The values are saved on the profile (`look`, `theme`) and in cookies.
- **Sci-fi:** Chakra Petch + IBM Plex Mono, cyan `#3FD8FF` / amber `#FFB547` on `#05080D` (dark), and `#0072A3` / `#C26100` on `#EEF3F6` (light). Corner brackets.
- **Clean:** Inter Tight, white / near-black with sun orange `#E8590C` / `#FF7A3D`.
- `.attention` = pulse and glow; it respects "reduce motion".
- **Rules enforced by `tests/look.test.ts`:** no pill shapes, and no hard-coded colours outside `theme.css`.
- Design source: the mock-up canvas (§17); memory `design-direction`.
- **The lines above describe the first look (before batch O-1).** Since O-1 the look is built from parts (`src/lib/appearance.ts`; `<html>` carries one attribute per part), and since Z-1 (24 Dec 2026) every screen sits on one frame: sizes, widths, control heights, the quiet / main / chosen button rules and the page frame live in `src/lib/theme.css` "Part 9: the frame", the title row is `PageHead.svelte`, and `tests/z1.test.ts` holds a screen to them. §1's Z-1 entry has the list of sizes and the rules to know.

---

## 9. Database and migrations

### 9.1 Patterns every table follows

- **Row-level security** is ON with "own rows only" policies.
- **Grants:** new Supabase projects deny by default, so every migration grants exactly what's needed. **Column-level** update grants where only some fields may change, e.g. `categories.hidden` but not `name`.
- **Links include the owner:** `foreign key (x_id, user_id) references x (id, user_id)`. That way nobody can point their row at someone else's.
- **Soft delete:** `deleted_at` (tasks, events, blocks) gives Undo. Goals and habits keep their history (no delete grant), except habit delete, added in 0015 with a double confirm.
- **Multi-step changes are one database function** (`security invoker`, `set search_path = ''`, execute granted to `authenticated` only), e.g. `tick_task`, `tick_work_block` and the proposal functions.
- **`tables_without_rls()`** (0001) lets the tests prove every table has RLS.

### 9.2 The migrations (`supabase/migrations/`)

Dave reported running all of them on both projects. 0014–0017 were run on 30 Nov.

| File | Adds |
|---|---|
| 0001_profiles | `profiles` + RLS, new-user trigger, `tables_without_rls()` |
| 0002_profiles_grants | Grants (new projects deny by default) |
| 0003_safety_core | `safety_settings` (kill switch `ai_paused`), `activity_log` (add-only), `proposals` + `confirm_/reject_/claim_/finish_proposal` (24 h expiry, claim once, owner only) |
| 0004_core_tasks | `categories`, `tasks`, `profiles.time_zone` (default Australia/Adelaide), `crown_frog`, starter categories |
| 0005_habits_repeats | `habits`, `habit_ticks`, task repeat columns, `tick_task` / `undo_tick_task` (exactly one next copy) |
| 0006_events_plans | `events`, `day_plans`, usual wake/sleep, `crown_little_frog` |
| 0007_goals | `goals`, `goal_misses`, ladder check, goal links on tasks and habits |
| 0008_timers | `time_logs`, `start_timer`, `stop_timer` |
| 0009_ai | `profiles.ai_monthly_cap_usd` (default 0 = AI off), `ai_usage` (add-only), `tasks.ai_suggestion` / `ai_estimate_minutes` / `source` |
| 0010_ai_boost | `ai_cap_boosts`, `add_ai_boost` (US$1, this month, max 20) |
| 0011_settings | `profiles.theme`, `work_mode`, `pay_cycle`, `pay_anchor`, `food_likes`, `food_dislikes` |
| 0012_backups_review | Role **`backup_reader`** (select only, bypasses RLS, can only add to `backup_runs`; **password set by hand**, not in the file), `backup_runs`, `checkins`, `weekly_reviews`, `balance_ratings`, `suggestion_dismissals` |
| 0013_look | `profiles.look` |
| 0014_categories_order | `categories.hidden`, `starter_categories()` (15 + 3 hidden: Pets, Car & transport, Travel), `tasks.day_order` |
| 0015_habit_delete | Habit delete policy |
| 0016_work_blocks | `work_series`, `work_blocks`, `tasks.block_id` (FK `tasks_block_own`), `tick_work_block` |
| 0017_google_calendar | `connections` (encrypted refresh token, approved calendars), `google_events`, `sync_links` |
| 0018_db_version | `app_db_version()` (returns 18): the app's database update check (batch E-0). Run on both projects 1 Dec 2026 |
| 0019_invoices | `business_profiles`, `clients`, `invoices`, `invoice_lines`, `invoice_guard()` trigger, `create_invoice()`; `app_db_version()` → 19 (batch F-0). Run on both projects 2 Dec 2026 |
| 0021_food_workouts | `meals`, `pantry_items`, `shopping_items`, `recipes`, `recipe_ingredients`, `workout_targets`, `workouts`; `app_db_version()` → 21 (batch H-0). Run on **test** 3 Dec 2026; real: before the 3 Dec push (confirm) |
| 0020_invoicing_more | Client first/last/company (+ `client_name()` trigger), `services`, line `day`/`unit`/`block_id` (+ `invoice_line_shift()` trigger), `invoices.paid_on`, profile `default_notes`/`terms_rule`; `app_db_version()` → 20 (batch F-1). Run on **test** 2 Dec 2026; real: before the 3 Dec push (confirm) |
| 0022_repeats_day_end | Custom task repeats (`repeat_every`, `repeat_unit`, `repeat_after_done`, kind `every`), `tick_task()` copies them; `profiles.day_ends_at` (default 03:00); `app_db_version()` → 22 (batch I-0). Run on **test** 3 Dec 2026; real: check with Dave (code pushed 3 Dec) |
| 0023_app_ideas | `app_ideas` (row-level security, 1–500 characters, insert text/screen only); `app_db_version()` → 23 (batch J-0). Run on **test** and **real** 3 Dec 2026 |
| 0026_db_updates | `db_updates` (the list of updates run; logged-in users read only), filled for 18–25 by checking what each made; `app_db_version()` → 26 (batch L-0). Run on **test** and **real** 6 Dec 2026 |
| 0027_big_catch_up | Batch L-1 columns and tables (energy, waiting on, Someday, water, meal plan, invoice payments, PayID); version 27. Run on **test** and **real** 7 Dec 2026 |
| 0028_l2 | Set-aside %, habit block times, `purged_on`, the 90-day delete policies on tasks and events; version 28 (batch L-2). Run on **test** and **real** 7 Dec 2026 |
| 0029_pin | `pin_locks` (sha256 of email, try count; no direct access), `pin_try` / `pin_locked` / `pin_clear`, `profiles.pin_set_at`; version 29 (batch L-3). Run on **test** and **real** 7 Dec 2026 |

### 9.3 Rules for a new migration

- **Numbering:** next is `0024_…`. One file per batch where possible, so Dave runs it once per project.
- **The database update number (batch E-0).** Every migration from `0019` on must:
  - end by replacing `public.app_db_version()` with its own number (copy the function from `0018_db_version.sql`)
  - bump `DB_VERSION` in `src/lib/db-version.ts` to match; the backup version tag follows automatically
  - from `0027` on, also end with `insert into public.db_updates (n) values (<number>) on conflict (n) do nothing;` (batch L-0), or the app will say that update was skipped
  - `tests/batch-e0.test.ts` checks that the newest migration sets that number. It looks for a file called `<number>_db_version.sql`, so adjust the test if the file is named differently.
- **Every new table needs:**
  - RLS on with "own rows" policies
  - grants
  - owner-linked foreign keys
  - a "Bob can't see or change Alice's" test (the `rls.test.ts` check covers RLS-on automatically)
- **Every new table with personal data:**
  - add it to `BACKUP_TABLES` in a safe restore order, or to `BACKUP_LEFT_OUT` with a reason (the backup test fails otherwise)
  - `backup_reader` gets `select` automatically through default privileges in 0012. Check that holds.
- **Avoid SQL reserved words as column names**, even inside `returns table (...)`. `position` broke 0014 once (Dave got "syntax error at or near position").
- **The push instructions** must name the file and say "run on the real project before or with this push".

---

## 10. Safety system (the guardrails in code)

### Risk levels (`registry.ts`)

| Risk | Rule |
|---|---|
| `read` | Runs straight away and changes nothing. |
| `in_app` | Runs straight away, logged and undoable, **only** inside the person's own app data. Approved for the dump agent in Phase 4. |
| `change` | Becomes a proposal and needs **1 OK**. |
| `destructive` | Delete, disconnect or money: needs **2 OKs**, the second by typing "confirm". |
| `standing` | A repeating job approved once. Runs only while the approval covers exactly what it touches now; checked every time. |

**Anything that reaches outside the app is never `in_app`.**

### Agents and their actions

The list is frozen at start-up. An agent's identity is fixed when its gate is made.

- **`practice`** and **`practice_neighbour`**: test-only actions from Phase 2, which change nothing.
- **`dump`:**
  - `dump.add_to_sort` (in_app): adds to your own To sort. Fields you *said* are filled in for voice/typed input only, each one checked.
  - `dump.add_event` (in_app): a fixed-time item onto your own in-app calendar.
  - It has **no delete, send, email or money actions**.
- **`calendar`:**
  - `calendar.list` (read)
  - `calendar.approve` (change)
  - `calendar.pull` (read)
  - `calendar.push` (standing: writes only into its own "Around the Sun" calendar)
  - `calendar.disconnect` (destructive)

### How a request goes through the gate (`gate.ts`)

1. **Kill switch** first. Paused, or unreadable, means blocked and logged.
2. **Known action, in this agent's own area?** Otherwise blocked and logged.
3. **Standing job:** does the approval still cover it?
4. **0 OKs needed:** run it and log done or failed. **Otherwise:** save a proposal and log "proposed".

### The person's own controls

- **Confirm, reject and run** live only in `user-controls.ts`, reached only from the person's clicks (the Safety page and Settings). Agents never get them.
- **The database counts OKs:** owner only, next step only, before the 24-hour expiry, and a run can be claimed only once.

### Where the kill switch is checked

`safety_settings.ai_paused`, checked by:
- the gate
- every AI call
- the nightly backup (paused people are skipped and logged)
- Google sync

Only the person can switch it back on.

### Untrusted content

- Pasted text, email and Google titles are **data, never instructions**.
- Pasted text is wrapped and marked untrusted. Instruction-like text is flagged to the person ("⚠ This text contained instructions to the app. They were ignored.").
- Any future email, recipe or bank module must reuse this and add planted-instruction tests (extends test 4).

### Adding a new agent (money, email, food…)

1. Give it its own agent id and a locked action list in `registry.ts`.
2. Anything outside the app is `change` or `destructive`.
3. **The money agent gets no action that moves money.**
4. Add the "can't act outside its area" and "Bob can't" tests.
5. Record each rule in `GUARDRAILS.md`.

---

## 11. Tests

- **Where they run:** vitest runs against the **TEST** Supabase project over the network.
- **Order:** test files run one at a time (`fileParallelism: false`), because they share Test Alice and Test Bob and a new login code cancels the previous one. Timeout is 30 s per test.
- **Logging in:** tests log in like a real person (`signInAs` in `tests/test-supabase.ts` makes a one-time code with the admin client and verifies it). The permission checks run as the logged-in test user. The admin client is only for setting up data and for reading raw rows (e.g. to prove a stored key is encrypted).
- **AI and Google:** both are **pretend** in tests (no cost, no Google account). `tests/ai-live.test.ts` is the only real-AI test. It's skipped unless `RUN_LIVE_AI=1`, so it shows as "1 skipped". Ask Dave before running it.

**Test count history:**

| When | Passing |
|---|---|
| Phase 1 | 19 |
| Phase 2 | 42 |
| 3a | 67 |
| 3b | 104 |
| 3c | 136 |
| 3d | 163 |
| 3e | 184 |
| Phase 4 | 203 → 211 → 218 |
| Section 1 | 230 |
| Section 2 | 251 |
| Plan/Dump | 260 |
| Batch A | 272 |
| Batch B | 279 |
| Batch C1 | 297 |
| Batch C2 | 311 |
| D-2 | 322 passed, 1 skipped |
| E-0 | **340 passed, 1 skipped**, plus 1 that fails until `0018` is run on the test project |

**Latest runs (1 Dec 2026, for this handoff):**
- **Run 1 (13:14):** 321 passed, **1 failed**, 1 skipped. The failure was real: `google.test.ts` didn't clear `events` (see the quirks below). It's fixed, and `google.test.ts` then passed 12/12 on its own.
- **Run 2 (13:27), and a re-run of three files:** random failures in `ai-dump`, `ai-injection` and `sorting` (5–6 tests, different ones each time). **Not a code problem:** another chat was running the full suite on the same test project at the same time, and both runs kept resetting Test Alice (§13 item 18).
- **Run 3 (13:49, the "Add Later" chat, alone on the test project):** **322 passed, 1 skipped, 0 failed** (31 files, 533 s). This is the first clean full run since the `google.test.ts` fix. Afterwards `scripts/seed-demo.ts` was run again, so Test Alice has demo data (look: Sci-fi dark).

**Test files** (`tests/`) and what they prove:
- `rls` (test 7)
- `safety` (tests 1, 2 and 5, plus the activity log)
- `ai-budget` (test 3)
- `ai-injection` (test 4)
- `backup` (test 6)
- `ai-boost`, `ai-dump` (said vs guessed; a paste never fills fields)
- `auth-callback`, `no-secrets`
- `tasks`, `habits`, `plan`, `goals` / `goals-logic`, `timers`, `estimates`, `load-check`, `recurrence`, `ranking`, `dump-sort`, `sorting`
- `review`, `settings`, `look` (no pills, no stray colours, unpriced model refused)
- `work` / `work-logic`, `google` (pretend Google; the key is encrypted; guardrails)
- `batch-a`, `batch-b`, `batch-d0` (also D-2 repeat dates)
- Helpers: `test-supabase.ts`, `ai-helpers.ts`

**Known test quirks seen before:**
- Something left switched on for Test Alice by a click-through (e.g. the "Pets" category) once broke a test. Tests now reset what they rely on.
- A planted-event test once picked up other files' log entries. It was narrowed to the calendar agent.
- **1 Dec 2026:** after `scripts/seed-demo.ts` gave Test Alice two app events, `google.test.ts` ("approving needs your OK…") failed: it expected exactly 1 write to the pretend Google and saw 2 or 3. The push copies app events as well as work blocks, and the test's clean-up didn't clear `events`. Fixed by adding `events` to its clean-up list. **Lesson:** every test must clear every table whose rows it counts, because click-throughs and the demo seed leave data behind.

---

## 12. Code conventions and patterns

- **Tabs** for indentation in `.ts` and `.svelte` files. With the Edit tool, copy the exact tabs. Python scripts that edit files have used explicit `'\t'`.
- **Svelte 5:**
  - runes only: `$state`, `$derived`, `$props`, `$bindable`, `$effect`
  - `$props.id()` for unique element ids
  - no `animate:` directives inside snippets
- **Forms:** `<form method="POST" action="?{query}/name" use:enhance={…}>`, mostly with `instant()` (`src/lib/optimistic.ts`) or a `SubmitFunction` that calls `update({ reset: false })`.
- **Server functions return `TaskResult`:** `{ ok: true, message, undo? } | { ok: false, message }`. Everything that changes data offers **Undo** where possible.
- **Input cleaning:** every server function checks its own input (titles, dates `YYYY-MM-DD`, ranks, UUIDs, minutes 1–1440). The database re-checks with constraints.
- **Dates** are `YYYY-MM-DD` strings in the person's time zone (`todayIn(tz)`). Date maths is done in UTC on those strings (`recurrence.ts`).
- **Never invent figures.**
  - Estimates are always labelled: "you set", "learned from N runs", "estimate".
  - Tasks with no time count as 30 min, labelled as an estimate.
  - Progress shows "Nothing linked yet", not 0%.
  - Prices show their source and date.
- **Comments:**
  - plain English, with *why* and who decided ("Dave, 30 Nov 2026")
  - the batch name on new features ("batch D-2")
- **The look:**
  - all colours from `theme.css` variables (tested)
  - square or small corners
  - `.attention` for things that need you
  - wheels instead of dropdowns (except category in edit boxes)
  - every section foldable
- **Sizing:**
  - phone first; desktop on one line
  - `@media (min-width: 900px)` gives bigger tap targets (~40 px)
  - wide pages (Plan, Calendar, nightly review) max 72rem; others 52rem
- **Commits:**
  - one per batch (plus doc-only commits)
  - message = what Dave will notice, in plain words
  - end with the `Co-Authored-By` line the app asks for
  - don't push (Dave does)

---

## 13. Gotchas and lessons learned

1. **Unrun migration = empty screens.** The code treats a failed query as "no rows", so a missing column silently blanks lists (the 0016 incident, 30 Nov: "my dump is empty", with the Plan badge still showing 18).
2. **New Supabase projects deny everything by default.** Every table and column needs explicit grants (commit `21a88ab`).
3. **`position` is a reserved word** in a `returns table (...)` list (0014).
4. **Vercel env changes** need a Redeploy. Secrets can't be revealed after saving, so to "know" one, replace it.
5. **The Vercel cron Run button** is under the ⋯ on the cron row. "Invocations —" means it has never run.
6. **PWA caching:** the phone keeps the old version until the app is fully closed. Old version addresses give `DEPLOYMENT_NOT_FOUND`.
7. **`git push` from Claude is blocked** by the auto-mode classifier, and `! git push` typed in chat doesn't run in the desktop app. Dave pushes from the Terminal panel.
8. **Login links:** a new login code cancels the previous one, so don't run tests and browser logins at the same time.
9. **Supabase free tier email:** magic link only; the template can't be edited; no OTP code in the email.
10. **The browser pane viewport** set with `resize_window` resets when the turn ends or the pane is resized. Set it again next turn. Take a screenshot before clicking by coordinates.
11. **Python on Windows:** printing non-ASCII (→, ✓) to the console fails unless `PYTHONIOENCODING=utf-8`.
12. **Phone overflow:** rows of icon buttons must wrap (`flex-wrap: wrap`), or they push the page wider (the Dump toolbar in D-0, the Plan day buttons in `ec34e23`).
13. **Re-sort button:** it's greyed out when the Dump is already in order and glows when a flag or category change has made it out of order. That's by design (D-0).
14. **The habit-tick "rating" column** still exists. Done = rating 3; older 1/2 ratings count as done.
15. **Dump sort order** is saved per device (`localStorage` key `ats-dump-sort`).
16. **The Google sync has no cron.** `syncIfDue` runs at most every 15 minutes when pages load.
17. **Test isolation:** tests share Test Alice and Test Bob with click-throughs and `scripts/seed-demo.ts`. A test that counts rows must clear those tables first. The Google test was missing `events` until 1 Dec (§11). After a full test run, Alice's demo data is partly wiped; run `node scripts/seed-demo.ts` again before screenshots.
18. **Only one chat at a time may use the test project.** Dave often has several chats open on this folder at once (1 Dec: "Build Genesis", "Build Nexus", "Add Later", plus an unrelated one). They all share one test project and one Test Alice. Two test runs, or a test run plus a click-through or `seed-demo.ts`, wipe each other's data.
19. **Tests clash with GitHub's own test run and with an open test-version tab.** Every push starts the full suite on GitHub against the same TEST database (Test Alice and Bob), and a local dev-server tab logged in as Test Alice re-saves her settings on every reload. Either one running alongside local tests makes the backup tests (and a few money tests) fail with odd diffs. Before a local full run: check no Actions run is in progress, close the Test Alice tab, and push only after local tests finish (10 Dec 2026).
    - **What it looks like:** random failures, rows that vanish mid-test, and "Paused: the kill switch is on". If Alice's settings row is missing for a moment, the app treats the switch as on.
    - **Before running tests or clicking through:**
      1. Check `ListAgents` for other busy chats.
      2. Check for running `vitest` processes, e.g. in PowerShell: `Get-CimInstance Win32_Process -Filter "Name = 'node.exe'" | Where-Object { $_.CommandLine -match 'vitest' }`.
      3. If one is running, wait, or ask Dave.
    - **The same goes for git:** other chats may have uncommitted files in the folder, so commit only your own files.
20. **The TEST database must match the branch being tested (24 Dec 2026).** Five tests compare the database's version with `DB_VERSION` exactly and the backup test wants every table with a `user_id` on the backup list. So a database update run on TEST for a branch that is then parked breaks every other branch's run, on this PC and on GitHub. Before parking such a branch, take its update off TEST again (only when what it added is empty; look first), and run it again when the branch resumes. Also: `tests/w1.test.ts` and `tests/o1.test.ts` clear Test Alice's money rows, so don't run them in the middle of a click-through that needs its made-up data.
21. **Before a link sends someone to a screen, look at that screen with a real row (24 Dec 2026).** Y-1's first rule for old finished tasks sent them to the calendar on the day they were planned for, from reading the loader (which does fetch them). The page then hides them (a finished task shows on its due day only), and only the click-through showed the empty day. The same pass found that a tall opened row on a phone was centred with its name under the top bar. Reading the code said both were fine: check where a row is really drawn, at phone width too, before calling a landing done.
22. **Press every button with made-up data before calling a screen done (24 Dec 2026).** X-2's sums passed 59 hand-worked tests and the first click-through still found ten things no test had asked about: a suggestion that said "$296" and added $295.83; a line that said "put by $70.83 a month" and then "you'd want about $0 put by"; a legend whose rounded parts didn't add up; a message that stayed on screen after switching sides; a second tap that landed on "Take it back" because the page had moved when the first one saved. The rules that came out of it: a suggestion names exactly what its button does; figures shown together add up as shown; anything that removes asks first; and after a form saves, read the page again before pressing anything by position.
23. **The "ship it" catch reads the whole text of a shell command (24 Dec 2026).** It refused a doc edit that was run from the shell, because the text being written mentioned the command that makes a branch live. So: write docs with the editor tool, describe that step in words in commit messages and notes, and send the real one alone, as its own command.
24. **A keyboard check run by script needs one real key press first (24 Dec 2026).** A browser draws the focus ring only after a real key press. A script that moved focus by itself reported "no ring" on 67 of 70 controls on Today; after one real Tab all 70 showed it. The app was fine and the check was wrong.
25. **Count from the code before saying a number (24 Dec 2026).** During Z-1 the progress page said "25 screens on the frame". The test's own list says 18 on the frame, seven with Money's header and two on their own (the focus screen and the timer's page). The plan had said "194 action uses" where the recorded list holds 179 actions. Both were caught before the ship report; neither should have been written from memory.
26. **Count failed tests by the lines that start with the mark (24 Dec 2026).** A plain search for the "×" mark in a test log also finds it inside a test's name or a printed value, and once gave a false "one test failed". Count the lines that begin with it (`grep -c "^ *×"`) and read the summary line at the end.
27. **The live app refuses `eval` (25 Dec 2026).** Its content-security rule blocks it. On the local test server a look-only check can keep a helper in `sessionStorage` and run it again on each page; on the live app the whole check has to be passed inline each time. Many screens can be read in one go without leaving the page: fetch each address from the signed-in tab and parse the answer there, returning only the app's own labels, counts and yes/no answers (positions still need the real page).

---

## 14. What's built vs not built

**Built (live unless noted):**
- **Login:** magic link; sign-ups off.
- **Safety core:** gate, proposals, kill switch, activity log, Safety page.
- **Categories:** 15 + 3 hidden, search, most used, show/hide.
- **Tasks:**
  - capture, sort (rank flag + category), due dates, repeats (incl. specific weekdays)
  - quantity, estimates (set, learned or AI), timers
  - undo, soft delete
  - drag to order the day
- **The Dump on the Plan screen:**
  - toolbar, 8 sort orders, Re-sort, To sort with AI suggestions, Accept all
  - quick tools, "Has a date" group, ≈ duplicates
- **Plan:** Today and Tomorrow; awake hours per day; events; load check (80% plan-to, big day, overloaded); frog and little frog.
- **Nightly review** (6 steps, check-in) and **weekly review** (balance, weight, duplicates, habit patterns, missed-goal reasons).
- **Habits:** routines, schedules (daily, times per week, specific days), allowance, done/not done, 4-week history, starter library, delete with double confirm, "Make this a habit".
- **Goals:** ladder of 10 levels, links from tasks and habits, reached, missed, let go, progress.
- **Work blocks:** shift, my work or hybrid; set times or a length; weekly, fortnightly or monthly repeats; delete one day or later ones; tuck tasks in; ticking a block returns unticked tucked tasks to the Dump; a shift stands in as the frog.
- **Calendar tab:** month grid with blocks, events, dated tasks and repeat marks; + Work / + Event / + Task.
- **AI:** voice dump and paste in (Haiku 5.5, server only), said vs guessed, untrusted paste flagged, spending cap + meter + boost, per-feature cost log.
- **Look:** two looks × dark and light, day-blocks strip, habit squares, glow, no pills, wheel pickers, foldable sections, iPad sizing.
- **Settings:** look, pause, categories, awake hours, work and pay, food likes, backups status, connected accounts, AI spending.
- **Backups:** built, but not running live yet and missing tables (§3.1–3.3).
- **Google Calendar sync:** built and tested with a pretend Google; **not connected** (after the Gate).

**Not built yet:**
- Gmail / email
- the Food module (meal log, pantry, shopping list, recipes)
- the Money module (budget, bank feed, CSV import, Xero, savings, investments, bills in the nightly review)
- Workouts (Grow State link)
- calendar reminders / due notifications
- travel time (Maps)
- week view
- passkeys / MFA
- a "More" menu (needed once more modules exist)
- per-module error boundaries
- the Food likes list being used anywhere (it's only stored)

**Parked:** pay from shift hours; screen time.

---

## 15. History

Dates are Adelaide time. Commit hashes are in `git log`.

| Date | What |
|---|---|
| 24 Nov | `CLAUDE.md` v0.1 from the planning spec (guardrails adapted from Dave's earlier CEO-agent rules). |
| 26 Nov | Phase 0 docs: `CLAUDE.md` v0.2 and `SPEC.md` v0.2 made to agree; local `SPEC.md` became the master copy. |
| 28 Nov | **Phase 1** foundations (SvelteKit PWA, Supabase two projects, RLS, magic-link login, Vercel). Test 7 signed off. **Phase 2** safety core: tests 1, 2 and 5 signed off. **Phase 3a–3d**: tasks, Dump, Today, frog, habits, repeats, Plan screen, events, awake hours, load check, nightly review, goals. All signed off. Server moved to Tokyo. `ADD-LATER.md` started. |
| 29 Nov | **3e**: timers, learned estimates, quantity. **Phase 3 complete.** Phone 404 fixed (main address). **Phase 4 AI**: voice dump, paste in, Haiku 5.5, spending cap, cost log, +US$1 boost; Dave's live-test fixes (Sort it out stops recording, Looks right / Accept all, compact rows). |
| 29–30 Nov | The "everything else" plan (5 sections) and mock-ups. Dave picked two looks: Sci-fi (blue + orange) and Clean. |
| 30 Nov | **Section 1** Core & Look and Settings. **Section 2** backups (R2), weekly review, check-ins. Sci-fi/Clean switch. **The Dump moved onto Plan** (tab removed). Spec v0.8 folded in ADD-LATER. **Batches A** (Dump rows, flag, categories, AI fills what you say, drag order), **B** (Habits tab, compact grid, delete habit, foldable Today), **C1** (work blocks, roster, Calendar tab; incident: 0016 not run on real → empty Dump, fixed by running it), **C2** (Google sync with a pretend Google, habits done/not done, four looks, wheels). **Tests 3 and 4 signed off** after live checks on the real app. Backup run tried and parked (ADD-LATER 31). **D-0** (Re-sort, Has a date, ≈, picker fix, wheels everywhere), **D-1** (quick tools, Make this a habit, Workout starter, folded edit fields), **D-2** (dated items on the Calendar, repeats in the date tool, iPad sizing). Henry showcase pages. |
| 1 Dec | `ec34e23` (Plan buttons wrap, demo seed). This handoff, plus `scripts/dev-test.ts` and `scripts/test-login.ts`. Found the backup coverage gap (§3.1) and noted it in `GUARDRAILS.md`. Fixed the Google test's clean-up (it missed `events`). |
| 1 Dec (afternoon) | **Batch E-0** ("Build Nexus" chat, plan approved by Dave): backups now cover the roster, with the Google tables left out on purpose and a coverage test against the database's own table list; the AI cap fails safe; "Couldn't load… nothing is lost" on the main screens; the database update check (`0018`, strip across the top); a content security policy, safety headers and `httpOnly` login cookies; "Update ready: tap to refresh". 340 passed, 1 skipped, 1 waiting on `0018`. Not pushed; `0018` not run yet. |
| 2 Dec | E-0 pushed and `0018` run on both projects. Found `BACKUP_ENCRYPTION_KEY` was never in Vercel; Dave made a new key (password manager, `.env.test`, Vercel). **Batch F-0: the Invoices tab** (plan approved by Dave): business details and branding, clients, invoices with lines and GST, Save as PDF, an email draft for your own mail app. Migration `0019`. Not pushed yet. |
| 2 Dec | Dave used F-0 live (`0019` run on both, pushed). Research and plan in `INVOICING-PLAN.md`. **Batch F-1** (plan approved by Dave): client first/last/company, Open in Gmail/Outlook + copy buttons (the PC had no `mailto:` handler), saved services, Bill my shifts, Bill again, quiet overdue, paid date, tax-year view + CSV, ABN warning, search, usual notes, due-date choices. Migration `0020` (run on test). Not pushed yet. |
| 2 Dec | **Batch G-0: change your tasks by voice** (plan and the 3 new dump-agent permissions approved by Dave): "Change my tasks" in the voice panel, review list with ticks (done/delete unticked), Apply, Undo all. No migration. Not pushed yet. |
| 2 Dec | **Clean-up pass 1** (Dave: clean up after every update from now on): one line-ending style plus `.gitattributes`/`.editorconfig`; shared `checks.ts`, `result.ts`, `form-action.ts` replacing about 40 copies; one date/duration/hours helper each; dead code removed; shared test helpers. No behaviour change. Waiting for OK: restore-script row count (1,000 cap), registry's own id check. `CODE-HEALTH.md` added. |
| 2 Dec | Two safety fixes approved by Dave ("Yes, fix both"): `readAllRows` reads in pages so a restore check sees every row (a table over 1,000 rows was cut short; a new test proves 1,205 rows round-trip), the restore script compares each table with the backup; `safety/registry.ts` uses the shared id check. |
| 3 Dec | **Batch H-0** (plan approved by Dave): the section wheel replaces the tab bar; Food (meals, shopping list, pantry, recipes with paste-in); Workouts on Habits. Migration `0021` (run on test). Clean-up pass 2. Pushed with F-1 and G-0 (`9ffc654`). |
| 3 Dec (late) | **Batch J-0: voice anywhere, part 1** (plan approved by Dave): the 🎤 on every text box (tidies words or answers; words as said when the AI is off), Ask on every screen (answers, things to the Dump, app ideas), App ideas in Settings. Migration `0023` (run on both). Clean-up pass 4. Pushed 3 Dec. |
| 3 Dec (evening) | Backups fixed and proven: missing Vercel settings added (CRON_SECRET, R2_*, a proper BACKUP_DATABASE_URL), first real run OK, restored on test with every table matching (test 6 passed). Dave signed off the last four items: **the Gate is passed**. |
| 3 Dec | **Batch I-0: daily-use polish** (plan approved by Dave): custom repeats ("every 47 days after I tick it"), the day ends at 3 am, Plan Day \| Dump switch and calendar dots on a phone, 32px tap targets, Log out moved into Settings with a check, a friendly error page, Safety practice folded, starter habits notice your own. Migration `0022` (run on test). Clean-up pass 3. Pushed 3 Dec (`72ea1b3`). |
| 4–6 Dec | **Batch K-0: the Dev tab and releases** (plan approved by Dave 4 Dec; CLAUDE.md v0.3): Dev tab with requests and a board (developers only), test versions on the TEST database with a strip, backups only on the live app, the ship-it catch, RELEASES.md. Migration `0024` (run on test). Vercel Supabase settings re-added as Config, split live/test (6 Dec, with Dave). Clean-up pass 5. Live 6 Dec after Dave's "ship it" (`f76cfaf`; `0024` and the developer line run on real). |
| 6 Dec | **Batch K-1: a cleaner Dev board** (plan approved by Dave, with his changes): headings in four sections, Build on each card, tick-and-batch ("Build these together"), "Saved ✓" by the button, cards keep their place, the whole history in Done. Migration `0025`. Clean-up pass 6. Live 6 Dec after Dave's "ship it" (`af7b707`; `0025` and the 27 history cards run on real). |
| 6 Dec | **Batch L-0: fix what you use every day** (Claude picked, plan approved by Dave): "Saved ✓" beside Save, the 🎤 inside its box, the skipped-update check (`0026`), wheels only move on purpose, Settings and weekly review tidy, 12 px text, error boundaries, an offline page. Clean-up pass 7. Live 6 Dec after Dave's "ship it" (`4099347`; `0026` run on real). |
| 7 Dec | **Batch L-1: the big catch-up** (Dave: "as big as you possibly can"; plan approved): no jump to the top, 🎤 follows its box, four meal grades, water, energy tags, focus mode, waiting on, Someday and "still want this?", frog glow, Break it down, show repeats early, monthly check, download my data, calendar week, part-payments and PayID, meal plan. `0027` on both projects; live 7 Dec (`main` at `951b927`). |
| 7 Dec | **Batch L-2** (plan approved, then Dave's voice note): habit blocks at set times, habit → repeating task (no workout log: Grow State does that), Ask changes tasks, set-aside % and who owes me, Recently deleted (90 days, removal after a checked backup). Clean-up pass 9. `0028` on both projects and 17 Dev board cards marked live; live 7 Dec after Dave's "ship it" (`main` at `7dad7fd`). |
| 7 Dec | **Batch L-3: PIN login** (Dave was logged out of the iPhone app; plan approved): 4-digit PIN (peppered into a Supabase password), 3 tries then locked until a link login, "paste your login link" for the installed app, Login PIN in Settings. `0029` on test. Clean-up pass 10. Built on `dev/pin`; **live** after Dave's "Ship it" (`0029` on real, `main` at `cd352f5`). |
| 7 Dec | **Login made plain** (`dev/login-simple`, Dave's "ship it"): PIN section + email-link section with the paste box under it (no "Other ways" fold), Login PIN its own Settings section, wrapped pasted links unwrapped (+ test). Live, `main` at `a1e1cce`. |
| 7 Dec | **Pasteable login link** (Dave's "Ship it"): Dave still couldn't log in. Auth logs showed (1) he tapped a PKCE link, which opened Chrome and failed, (2) Supabase's built-in email limit (about 2 an hour) then refused 3 more sends (429), (3) his PIN was never set. Fix: `sendLoginLink` emails a non-PKCE (implicit) link, so pasting it works in any app; an honest "No email sent" message on 429 (+ test). A 6-digit email code was tried and dropped: the default Supabase email has no code and templates can't be edited without custom SMTP (a new vendor: ask Dave; it would also lift the email limit). Live, `main` at `b940a32`. |
| 7 Dec | **Link logs in whichever browser opens it** (Dave's "Ship it"): on iPhone even press-and-hold opened the link in Chrome, using it up. The implicit link lands on `/auth/callback#access_token…` → `/login?error=link#…`; the login page posts the tokens to `?/session` (`loginWithTokens`: shape check, `setSession`, unlock PIN, log) and clears them from the address bar. Dave then sets his PIN in Chrome and uses email + PIN in the home-screen app. Checked locally as Test Alice (+ test). Live, `main` at `21a4d47`. |
| 7 Dec (night) | **Batch M-0** (Dave: "Just do all of them"; NEXT-BATCH-PLAN items 1–10): Ask changes food (pantry, shopping, meals), habits and workouts, the in-app calendar (events, work blocks) and invoices (mark paid, part-payment), each through its own agent (food, habits, planner, invoices) with tick list and Undo; time zone setting (Settings → Awake hours); section button favourites (up to 3, `0030`); safe cooking temperatures (FSANZ, FSIC, Better Health; on recipes and in Food); "Rich in B1/B12" tags (AFCD 3.0 figures with food keys; recipes, pantry) and a weekly review line; GitHub checks (`.github/workflows/checks.yml`, TEST only); nightly backup moved to a Vercel Schedule. Clean-up pass 11. Live 8 Dec after Dave's "ship it" (`0030` on real, `main` at `0d733b6`). |
| 8 Dec | **Checks and fonts** (Dave's "ship it"): GitHub checks get the TEST public settings for the build and tests; fonts always ship as files (a 3.6 KB subset was inlined as `data:` and blocked by the security policy, logging errors; nothing looked different). Live, `main` at `fb99a0a`. |
| 10 Dec | **Batch D-1: the Money section** (Dave's plan v2): Money in the wheel (replaces Invoices), Personal / Business, accounts with jobs, budget lines from Dave's spreadsheet layout, bills (spotted with your OK, 5% rise flag, quarterly view, due tomorrow in the evening review), transactions (BankSync / CSV / typed, one duplicate check, transfers, rules, splits, To sort), income tagging and tax set-aside (ATO brackets, refresh after approval), safe to spend (also on Today), pretend BankSync for testing. `0031` on TEST. **Live** (Dave's "ship it", `main` at `375ffd3`, `0031` on both projects, Dave's starting data seeded). Plus (Dave's ask, "what if I forget?") a stopped bank feed shows on Today and in the weekly review. |
| 10 Dec | **Batch D-2: account nicknames** (Dave): `0032` adds an optional nickname per money account, shown first everywhere with the real name small underneath; Dave's real account names (6 accounts, Westpac Life = "Tax Withholding" in Business) set by a private one-off update after "ship it". |
| 10 Dec | **Bank feed fix:** BankSync sends `accountName` (not `name`) and ING ids are 86 characters; both now read, so all 6 of Dave's accounts appear with real names. Code only. |
| 10 Dec | **Batch D-3: Wise, Revolut and other currencies** (Dave): everything through BankSync, no exchange rates. `0033` adds a currency per money account and per-account read times; foreign money shown in its own currency and left out of AUD totals; Revolut colon ids; "Add as a new account" from the bank feed; reads in batches so 20+ accounts fit BankSync's 10-a-minute limit. |
| 10 Dec | **Batch D-4: main accounts with currency pockets** (Dave): `0034` adds `parent_id`; one tap turns a card (Wise, Revolut) into its AUD main account with the other currencies inside; "Pocket of" by hand; pockets folded under their main account on screen. Batch N-0 paused and set aside on `dev/n0-wip` (two sessions were writing the same files). |
| 11 Dec | **Batch O-2: the console shell** (console plan, approved by Dave 10 Dec): side menu (PC, iPad) and bottom bar with More (phone) replace the section wheel; top bar with where you are, a status light, the mic and Ask; pickers are a drop-down on a PC and a tap-to-open wheel sheet on a phone; favourites setting removed; no database update. Branch `dev/o2-shell`, **not live**. |
| 11 Dec | **Batch O-3: the workflow loop** (console plan): Capture → Plan → Do → Review lead the menu; new Capture screen; week board at `/week`; morning check-in on Today (no alert); nightly review gains This week / Backlog; the Plan screen is now Tasks; `0038` adds `tasks.sprint_week`, `tasks.sprint_state`, `profiles.morning_checkin_on`, and the permission to change the two task fields. **Live** (main at 42d3827; 0038 on TEST and REAL). |
| 11 Dec | **Batch O-4: alerts you choose** (its own plan, approved by Dave; rule change CLAUDE.md v0.5): Settings → Alerts (this device, morning check-in, things due today, quiet hours, test alert), everything off to start; `0039` adds `profiles.alert_settings`, `push_devices`, `alert_sends`, `alert_config`, the secret-checked `alerts_claim` / `alerts_report`, `alerts_ping`, and switches on pg_cron and pg_net; new add-on `web-push`; a 5-minute schedule on the real project only; two secrets added by Dave. Branch `dev/o4-alerts`, **not live**. |
| 11 Dec | **Batch P-2: money that adds up** (plan approved by Dave): projections follow the Personal / Business switch and show "What's in the spend figure" by payee, each with "That's a transfer, don't count it" (a rule, with Undo); currency moves inside one card are asked about, never assumed; each bill shows its last real payment with "Update the bill to $X" / "Keep mine" and a quiet "not seen yet"; `0040_money_adds_up.sql` (adds two columns); `tests/p2.test.ts`. Also 11 Dec: Dave's budget lines on the live app replaced from his Barebones Budget spreadsheet at his request (30 out, 31 in, 11 bills re-linked), and the Dev board cleaned up (15 cards marked Live with build notes, 9 new cards for unbuilt halves). |
| 11 Dec | **Batch P-3: the air fryer guide, properly** (plan approved by Dave): 117 more air fryer rows (135 in all) from two makers' own charts, Instant Pot Australia (53, °C) and Cosori (64, °F shown as the nearest 10°C with the °F kept), each with its source and the date read, labelled estimates; meat, poultry and fish rows show the Australian safe temperature; where makers list the same food each keeps its own row, so the range is visible; a "kind of food" filter under the search box. Could not be read, so not used: Ninja (pages refuse automated reading), Philips Australia (no chart found), Cosori's Australian PDF and Instant's South African PDF (not readable here). No database update. Built out of order (before P-1) while GitHub was busy with P-2. |
| 11 Dec | **Batch P-1: fewer areas** (plan approved by Dave): menu = the loop, Body & Mind, Money; Tasks and Calendar inside Plan (fifth tab Scheduled; "All tasks" link); Body & Mind tabs Habits · Goals · Food · Workout (Workout empty, Growstate to be decided, nothing built for it); habits can be weekly (one day) or monthly with a set time and a length, shown as their own block in the day and on Scheduled; starter habit "Weekly shop" (Sunday 15:00, 1 hour, only on when switched on) with "Weekly shop: N to buy" on Today; `0041_habit_times.sql` (adds two columns and replaces one rule with a wider one: Dave's separate OK); SPEC v0.18; `tests/p1.test.ts`. |
| 17 Dec (late) | Batch **T-1** built, not live: habits in your own order, split around the gym, skip (teal dash), due very soon first in the Dump, two bugs fixed; `0044` on TEST. ADD-LATER 110 to 117 added from the planning chat. |
| 20 Dec | Batch **R-1** went **live** (Dave's "ship it"): `0042` on REAL, then `main` = `104df14`. Supabase had signed the browser pane out, so Dave signed in first. Next in line: S-1, then T-1, each with its own "ship it". |
| 20 Dec | Batch **S-1** went **live** (Dave's "ship it"): `0043` on REAL, then `main` = `e89620c`. GitHub's run on `main` for R-1 was red (6 files: "expected 44 to be 42" and the `habit_skips` backup check) only because TEST is already on 44; same expected for S-1 until T-1 is live. Next: T-1 with its own "ship it". |
| 22 Dec | Batch **T-1** went **live** (Dave's "ship it"): `0044` on REAL, `main` = `7b4176c`, then Dave's habit order and paper list loaded on REAL and checked (nothing doubled). REAL, TEST and the live code all on 44 again. |
| 22 Dec | Batch **U-1** (Centrelink counts toward your tax) planned and approved; code and sum tests done; waiting on a Supabase sign-in to run `0045` on TEST. |
| 22 Dec | **U-1**: `0045` on TEST, database tests and click-through done, pushed as `dev/u1-social-security`. Dave reconnected ING and Revolut in BankSync. Batch **V-1** (bank health) planned, approved and built on `dev/v1-bank-health`. |
| 22 Dec | Batch **U-1** went **live** (Dave's "ship it"): `0045` on REAL, `main` = `e134808`, then the Centrelink rule and six tags on REAL, checked. GitHub's run on the U-1 branch had no verdict (45-minute limit); the full suite passed locally (974) on the V-1 branch, which holds U-1. Next: V-1's ship report. ADD-LATER 118 to 120 noted. |
| 22 Dec | Batch **V-1** (bank health) went **live** (Dave's "ship it"): no database update, `main` = `efec708`. GitHub passed on the V-1 branch and on `main` for U-1. Not yet proven against his real banks (both healthy today). |
| 22 Dec | **Google keys are in** (Dave, at his PC: personal-mode client made under his personal Gmail, Calendar API enabled, three keys in Vercel Production, redeployed). His first Connect gave **500**: SvelteKit 3 refuses a redirect to an outside address unless it is named, and the start route did not (S-1 never ran past "not set up" on live). **Fix S-2 is LIVE since 22 Dec 2026** (Dave's "ship it"; `main` = `3df1ec9`; Vercel built it; no database update; shipped before GitHub's full run finished, his choice; GitHub passed on `main`. **Dave connected his real Google on 22 Dec** (checked on REAL, look only): key stored encrypted, approved, first sync done with no error, 79 rows copied from his personal calendar (21 Nov to 21 Jun), no doubles, the next three weeks match Google event for event with the right Adelaide times; 0 pushed (nothing of the app's to write yet). **Later the same night both calendars are in:** his personal Google could not see the work calendar, so he allowed outside sharing of details in his Workspace admin settings, Claude shared the work calendar with his personal Gmail ("See event details", his OK), and he approved again. Checked on REAL: reading 2 calendars, 262 rows (79 personal, 183 work), no doubles, no error, Bin day at the right Adelaide time. **Seen, not fixed (needs a plan):** events he declined are copied in; Google's weekday "Home" working-location entries on the work calendar are copied in as all-day events (most of the 183)) (branch `dev/s2-google-connect-fix`): the start route names `https://accounts.google.com` only; `tests/s2.test.ts` (5). Reproduced locally (500), fixed locally (303). No database update. He wants BOTH calendars ticked (personal + work). Same branch: the old "Bank feed (Basiq)" line is gone from Settings → Connected accounts (Dave, by voice); Xero stays. |
| 22 Dec | **W-1 (Money revamp, stage 1) built**, not live: Money in the main menu, This week's money, sort by shop with Undo, graphs, plainer words. Branch `dev/w1-money-revamp`; no database update. **Live 23 Dec** on Dave's "Ship it" (`main` = `99977e6`). |
| 23 Dec | **X-1 (the Money dashboard and cash) built**, not live: Money opens on one dashboard (Personal and Business side by side, spent against budgeted for the month, three boxes that open, green / orange / red, four graph views, coming up, accounts with Cash); four working pages (Sort, Plan, Tax, Setup) in place of six tabs; cash typed in by hand (spent, counted, taken out of an ATM); one-off costs and due dates on budget lines. Branch `dev/x1-money-dashboard`; database update `0046` (on TEST 23 Dec; on REAL only after "ship it"). The first of two releases under the Money redesign plan Dave approved 23 Dec; X-2 (the plan page) follows. **Live 23 Dec** on Dave's "ship it" (`main` = `3ea2117`; REAL on version 46). |
| 24 Dec | **Cash kept out of the weekly allowance** (Dave: "let's just keep the cash out of it"; commit `ad6527e`). X-2 (the plan page) started on `dev/x2-money-plan`, then **parked** at `7d60644` when Dave asked for three fixes first. **Y-1 (find your way) built and LIVE the same day** (11:36 am, Dave's "Ship it"; `main` = `ee02ac9`): Invoices is a door in Money again (five doors, shown on the Invoices pages too); search knows the app's 55 places, opens the thing itself (the row outlined), finds bank transactions and suggests while you type; inside Money the business side is blue and Personal green. Branch `dev/y1-find-your-way`; no database update; SPEC v0.28; `tests/y1.test.ts`, `tests/y1-db.test.ts`. The TEST database was put back from 47 to 46 (the parked plan page's empty sub-categories table taken off again) so other branches' tests pass. |
| 24 Dec | **X-2 (the plan page and sub-categories) built**, not live: Plan → Budget opens on "Every dollar gets a job" for one side and one month (what has landed, handed out to the three boxes, what's already spent outside the plan, tax to put aside, money moved to the other side and savings; "Give it a job" with three choices), the three boxes as columns with limits changed in place, limits that follow what you usually spend ("Use it" / "Keep mine"), saving up for later costs with a put-by suggestion, the month stepper on Plan, and sub-categories (one level deep, set on Setup, folded into the parent's row). The dashboard's "spare" line is the plan's own sum. Branch `dev/x2-money-plan`; database update `0047` (on TEST 24 Dec; on REAL the same afternoon, after "ship it": next row); SPEC v0.29; `tests/x2.test.ts`, `tests/x2-db.test.ts`. Ten things found by clicking through were fixed before the report. |
| 24 Dec | **X-2 went LIVE** (3:57 pm; Dave's "Ship it" at 3:54 pm, after the ship report): update `0047` run on REAL first and checked (version 47, the new table empty and locked to its owner), then the branch made the live version (`main` = `9e16517`), Vercel's new version up in about 30 seconds, the live app looked at (look only): Plan on both sides, the dashboard, Sort, Tax, Invoices, Setup and Today all load. GitHub's run on `main` passed (4:35 pm). Both releases of the Money redesign plan are now live. |
| 24 Dec | **The look-and-flow plan approved** (Dave, in the plan dialog, the evening X-2 went live: "we've got to work on the view… everything needs to tighten up"; Money's look everywhere; three releases Z-1 the frame, Z-2 the day, Z-3 the areas, each with its own ship report and "ship it"). **Z-1 (one frame, release 1 of 3) built** the same night on `dev/z1-one-frame`, not live: the side menu lists each area's pages with a quiet count beside Capture and Money, one slim strip of pages on a phone, one title row on every screen, six sizes of text, two page widths and three control heights (there were 31, 7 and 18), every section a card, a filled green button only for the one thing to press, chosen things lit instead of filled. Nothing moved inside a screen and nothing was taken away (a test compares 27 screens, 179 actions and 34 fixed links with a list recorded first). No database update, no add-on, no AI, no cost; the pause block untouched. Full suite on this PC: 1,330 passed, 1 skipped on purpose. A last look at special states (empty screens, the notices, a running timer, Settings while paused, every section open) found three small things, fixed and held by tests (`tests/z1.test.ts`, 34). GitHub's full run on the branch passed (9:58 to 10:27 pm). |
| 25 Dec | **Z-1 went LIVE** (5:41 am; Dave's "Ship it", typed after the ship report with its seven before-and-after pictures): no database update; the branch made the live version (`main` = `8c7fdde`), Vercel's new version up in about 30 seconds, the live app looked at (look only): 23 of the 27 screens open on the new frame, the title in the same spot on every framed screen measured (a PC width and a phone width), the phone strip and the bottom bar in place, the menu's Money number agreeing with the Sort door, all 369 service-worker files served, whole pages arriving in 0.25 to 0.55 s. GitHub's run on `main`: passed (5:40 to 6:10 am). **Z-2 (the day) started** on `dev/z2-the-day`, cut from the live version. |
| 25 Dec | **Z-2 (the day, release 2 of 3) built**, not live: Today in one look (the strip, four numbers, the check-in side by side, the frog, tasks, habits with their last seven days, the day's timeline), the week board, day planner, Capture and both reviews side by side, calm rows with one button and "more", rank as an edge, quick add from Today and from the search box, one next step at the end of each stage, reviews one step at a time, a small day strip in the PC's top bar and "done of total" beside Do. The four one-line add boxes keep the cursor and give your words back if a save fails. Branch `dev/z2-the-day`; no database update; SPEC v0.31; `tests/z2.test.ts`, `tests/z2-db.test.ts`. |
| 27 Dec | **Z-2 went LIVE** (3:42 pm; Dave's "ship it", typed after the ship report with its eight pictures): no database update; the branch made the live version (`main` = `ee7ac55`), Vercel's new version up in about 30 seconds. The login page, every file it asks for and the background file were checked on the live app. **The screens behind the sign-in were not looked at:** the browser pane had lost every sign-in it held (the pane's own storage, not the release). **Z-3 (the areas) started** on `dev/z3-the-areas`, cut from the live version. |

---

## 16. Glossary

| Term | Meaning |
|---|---|
| **Frog** | The day's one main task (🐸), done first. A rostered **shift** stands in as the frog when none is picked. |
| **Little frog** | An optional second focus task (½🐸), sized to the day's capacity. |
| **Dump** | Where everything lands (voice, paste, typed). Lives on the Plan screen's right side. |
| **To sort** | Dump items still missing a category and/or rank (counted on the Plan badge). |
| **Rank / flag** | Eisenhower-style rank: red time-sensitive → yellow important → green less important. Grey outline = unranked. Faint = AI guess. |
| **Said vs guessed** | Fields Dave *said* in a voice/typed dump are filled in for real. AI guesses stay as suggestions until accepted. A paste never fills anything. |
| **Has a date** | The Dump group for sorted items with a due date (they don't float to the top). |
| **Re-sort (↻)** | Puts the Dump back in order after flag or category taps (which deliberately don't reorder it live). |
| **≈** | A possible duplicate. Never merged without OK. |
| **Load check** | Planned minutes vs free time (awake hours minus fixed events). Plan to 80%; "Big day" from 65%; overloaded above 80%. |
| **Day-blocks strip** | One square per waking hour on Today: past, fixed, now, free. |
| **Work block** | Time for work, with set times or just a length. Kinds: **shift** (someone else's hours), **my work** (self-employed), **hybrid**. Can repeat (the **roster**) and hold **tucked** tasks. |
| **Nightly review** | The before-bed routine on Plan → Nightly review. |
| **Weekly review** | The Sunday review at `/review`. |
| **Agent** | A part of the app that acts for you through the **gate** (dump, calendar; later money, email, food). |
| **Proposal** | An agent action waiting for your OK (1 for change, 2 for destructive). |
| **Standing approval** | A repeating job (e.g. the Google push) approved once, running only within the same scope. |
| **Kill switch** | "Pause all AI and syncs" in Settings. Stops agents, AI, syncs and backups. Only you can restart. |
| **The Gate** | All 7 safety tests passed and signed off. Required before any real account connects. |
| **Test Alice / Test Bob** | Made-up users in the test project (`test-alice@example.com`, `test-bob@example.com`). |
| **Batch** | One plan + one build + one sign-off covering several features. |
| **ADD-LATER** | Dave's wish list (`ADD-LATER.md`), built only when he says so. |

---

## 17. Where everything else lives

**In the project root:**
- `CLAUDE.md`: the rules
- `SPEC.md`: the master spec, v0.13, with a change log
- `GUARDRAILS.md`: rule → enforcement → test → sign-off, plus every phase's checks
- `ADD-LATER.md`: the wish list, items 1–38
- `HANDOFF.md`: this file

**Claude's memory** (loads by itself): `C:\Users\Spade\.claude\projects\C--Around-The-Sun-Life-Planner\memory\` (index `MEMORY.md`).

**Saved plans:** `C:\Users\Spade\.claude\plans\`
- `tender-mixing-treasure-of-2fb72c90-….md`: the **"everything else" plan**. Its sections 3–5 are still the roadmap (with the superseded parts noted in §2).
- `dreamy-swinging-quiche-of-6fece216-….md`: the D-2 plan.
- `dazzling-bubbling-reef-of-173a58a1-….md`: Plan holds the Dump.
- `add-two-to-dos-…-e9c6d5a5-….md`: Phase 1.
- `y-magical-wozniak-of-04961d7f-….md`: Phase 0 docs.

**Past chat transcripts:** `C:\Users\Spade\.claude\projects\C--Around-The-Sun-Life-Planner\`

| Chat | Covers |
|---|---|
| `04961d7f…` (26 Nov) | Phase 0: spec and CLAUDE.md alignment |
| `e9c6d5a5…` (28 Nov) | Phase 1 |
| `173a58a1…` (28–30 Nov) | Phases 2–4, Sections 1–2, the Dump onto Plan |
| `2fb72c90…` (29–30 Nov) | The design chat: the "everything else" plan and mock-ups |
| `551d418e…` (30 Nov) | The "add later" collector chat, and the empty-Dump incident |
| `6fece216…` (30 Nov–1 Dec) | Batches A to D-2, tests 3 and 4 signed off, backup troubleshooting, Henry pages, this handoff |

**Design and showcase pages** (Claude artifacts, private until Dave shares them):
- Mock-up canvas (the look decisions): https://claude.ai/artifact/Vdcua8Q6eZUQ4FjvHJPLVy
- One-page overview for Henry: https://claude.ai/artifact/9w3BCyrmsWKGp9qyosqXx3
- Screen-by-screen for Henry (Clean light, plus the four looks): https://claude.ai/artifact/HcTCtaKhzktHyaMk466Fww
- The same as one HTML file: `henry-export/Around-the-Sun-for-Henry.html` (not committed; delete after sending)

**Temporary folders don't last.** `C:\Users\Spade\AppData\Local\Temp\claude\…\scratchpad\` holds old helper scripts and screenshots from past chats. It can be wiped at any time, so anything worth keeping goes into the project (that's why `scripts/dev-test.ts` and `scripts/test-login.ts` now exist).
