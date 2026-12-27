# Code health

How the code is kept simple enough for a person to read and change.

**The rule (Dave, 2 Dec 2026):** after every update to the code, a clean-up pass follows. It has two parts: a short report, then the tidy-ups that don't change anything you can see or do. Each pass is logged below.

## House rules for a clean-up

- **No change in behaviour:** nothing changes on screen or in what the app does.
- **Testing:** the type check and the quick tests run after each step. The full test suite runs at the end of each pass.
- **Commits:** one kind of change per commit, so any step can be undone on its own.
- **Needs Dave's explicit OK, even as a "clean-up":**
  - safety code (the gate, the permission list, row-level security, the kill switch, backups, the AI spending cap)
  - database updates that have already run
  - anything that changes behaviour
  - new add-ons

## Where shared things live (use these; don't copy them)

| What | Where |
|---|---|
| "Is this an id?", "is this a date?", trimmed text | `src/lib/checks.ts` |
| The ok / not-ok answer (with Undo or a new id) | `src/lib/server/result.ts` |
| The form-action wrapper (signed in? → do the work → message or reason), plus `formId`, `formText` and `withPageId` (the id in the address bar) | `src/lib/server/form-action.ts` |
| "Keep what's typed after saving" for screen forms (`keepForm`) | `src/lib/forms.ts` |
| Remembering a small choice on this device (folds, sort, Day \| Dump side, drafts) | `src/lib/device.ts` (`remembered`, `remember`) |
| A bigger tap area for a small button, without changing its look | `class="hit"` (`src/lib/theme.css`) |
| The Repeats wheel's choices | `src/lib/recurrence.ts` (`TASK_REPEAT_CHOICES`) |
| "3 am" / "midnight" for the day-end time | `src/lib/days.ts` (`dayEndLabel`) |
| Weekday names ("Monday"…) | `src/lib/days.ts` (`DAY_NAMES`) |
| Listening with the phone's own speech recognition | `src/lib/speech.ts` (`makeListener`) |
| Keeping the floating 🎤 out of a box or panel | `data-no-voice` on it (`VoiceAnywhere.svelte`) |
| The app's sections (the section wheel) | `src/lib/sections.ts` |
| Adding days, days between two dates, start of the week | `src/lib/recurrence.ts` |
| "Tue, 3 Dec" style dates | `src/lib/days.ts` (`shortDate`) |
| "3 h 20 min" style lengths | `src/lib/load-check.ts` (`duration`) |
| A work block's length in minutes or hours | `src/lib/work.ts` (`blockMinutes`, `hoursOf`) |
| Line endings and editor settings | `.gitattributes`, `.editorconfig` (LF everywhere) |
| Where a search result lands: its address, and finding its row on the page | `src/lib/search-links.ts` (`landOn`, one `…Home` rule per kind), `src/lib/show-hit.ts` (`showHit`); the row carries `data-hit={id}` |
| The app's own places, for search | `src/lib/search-places.ts` (`PLACES`; a new page or section worth finding gets a line here) |
| The search box and its suggestions | `src/lib/components/SearchBox.svelte` (top bar and search screen) |
| Money's header and doors (also on the Invoices pages) | `src/lib/components/money/MoneyHead.svelte`; the doors are `MONEY_DOORS` in `src/lib/money-screens.ts` |
| Each side's colour inside Money (green Personal, blue business) | the `.side-personal` / `.side-business` scopes in `src/lib/theme.css`, with `.side-edge` and `.side-mark`; a part inside a side needs no colour code of its own |
| Sizes: text (six), page widths (two), button and field heights (three), gaps | `src/lib/theme.css`, "Part 9: the frame" (`--t-*`, `--page`, `--page-wide`, `--ctl*`, `--gap-*`). A screen picks from these and sets no size of its own |
| A screen's frame and title row | `<main class="page">` or `"page narrow"`, and `src/lib/components/PageHead.svelte` (name, a short line, the screen's own actions, the fold-all button) |
| Buttons: quiet, the one thing to press, the main move of a form, a chosen thing | a plain `<button>` is quiet; `class="go"`; `class="lead"`; `.on` or `aria-pressed` / `aria-expanded` / `aria-current` light up (`--pick-*`). All in `theme.css` Part 9 |
| The pages inside each area (the side menu and the phone strip read it) | `PAGES_OF` in `src/lib/sections.ts`, with `pageOn` and `subTabsFor` |
| What "still to sort" means in Money (the menu's number and Money's own screens) | `needsSorting` and `SHOWN_MAX` in `src/lib/money.ts`; `countToSort` in `src/lib/server/money/money.ts` |

## Pass 1: 2 Dec 2026 (after batch G-0)

The back end was about 4,600 lines, organised by feature, plus about 1,600 lines of shared logic and 1,200 lines of screen-side server code. It wasn't tangled, but small helpers had been copied into many files instead of living in one place.

### Found

- **Copied helpers:**
  - the "is this an id?" check: 9 copies
  - the date check: 10 copies
  - the ok / not-ok answer helpers: 15 copies, in two slightly different shapes (`TaskResult` and the invoices' `Result`)
  - the "run a form action" helper: 6 copies, plus a 7th in `task-actions.ts`
- **Mixed line endings:** 41 files used Windows line endings, 162 didn't, and 2 had both. Small edits showed up as whole-file changes.
- **Overlapping helpers:**
  - Two "add days to a date" functions (`invoices.ts` and `recurrence.ts`).
  - Three ways to write "3 h 20 min".
  - Two "minutes to hours" helpers, one on the server and one on the invoice screen.
  - Two "Tue 3 Dec" date writers.
- **Dead code:**
  - the old `theme` and `look` settings actions (replaced by "appearance"; no screen uses them)
  - `fourWeeks` (habits) and `AI_MODEL` (pricing), used nowhere
- **Smaller repeats:** two JSON-list readers in `ai/apply.ts`; two test files each with their own form helper and date helper.

### Done (no change in behaviour)

| Commit | What |
|---|---|
| `a01c19b` | One line-ending style (LF) for all 43 odd files, plus `.gitattributes` and `.editorconfig` so it stays that way. Content checked unchanged. |
| `dbba9a4` | One home for the id and date checks (`checks.ts`), the ok / not-ok answer (`result.ts`, so `TaskResult` and the invoices' `Result` are now one `Result`), and the form-action wrapper (`form-action.ts`). About 40 copies removed across 20 files. |
| `4e61dc7` | Date, length and hours helpers, one of each (see the table above). Dead code removed: the old `theme`/`look` settings actions, `fourWeeks`, `AI_MODEL`. One JSON-list reader in `ai/apply.ts`. |
| `50a6bc8` | Tests share one form helper (`tests/form-data.ts`) and the app's `addDays`. An unused import is gone. |

**One tiny difference you might notice:** in "Change my tasks", a date in another year now shows its year ("Tue, 5 Jan 2027"), like everywhere else in the app.

**Checks:** after each step, the type check (no errors, no warnings) and the quick tests. After step 2, the 12 database test files it touched (189 tests). At the end, the full suite.

### Approved by Dave and done ("Yes, fix both")

1. **The restore check now counts every row.**
   - `readAllRows` reads in pages of 1,000, in key order, until it has every row the database counts.
   - The restore script compares each table with the backup and prints "✓ Every table matches the backup", or names the tables that differ.
   - A new test proves it: 1,205 rows are read, backed up and restored in full. The same test fails on the old reader, which got only 1,000.
   - The nightly backup itself was never affected.
2. **The permission list uses the shared id check.** Same check, one copy.

### Considered, not done

- **Splitting `src/lib/server/invoices.ts`** (about 470 lines) into business details, clients, invoices, services and shifts. It's clearly sectioned already. Splitting would mostly move code around; worth doing if invoicing grows again.
- **Front-end screens** (`.svelte` files): not in this pass, which covered the back end. A later pass.

### Test speed

- **Why it's slow:** a full run is about 14 minutes because the database tests talk to the real test project over the internet, one step at a time. The backup test alone takes about 2 minutes.
- **The quick files:** 15 files don't use the database at all and finish in about 3 seconds each.
- **The old stall didn't happen this time.** On 2 Dec 2026 the whole suite ran **in one go** (`npm test`): 384 passed, 1 skipped (the live AI test, skipped on purpose), in **12 minutes**. That's faster than file by file (about 14). The earlier "stall" may have been a slow stretch with no output: the backup file alone runs for 2 minutes silently.
- **Where the time goes:** backup (116 s), Google sync (72 s), safety (54 s), habits (48 s), invoicing F-1 (44 s), AI budget (42 s), goals (41 s), plan (39 s).
- **Next speed-up, if wanted:** bundle the many small clear-out steps at the start of the slow files into fewer database calls. That's a test-only change, for a later pass.

## Pass 2: 3 Dec 2026 (after batch H-0: Food, Workouts, the section wheel)

### Found
- **The "keep what's typed after saving" form helper:** written out in full in 7 screen files. Elsewhere it's part of bigger handlers, so it stays there.
- **Two "reset the form after saving" helpers** that did exactly what plain `use:enhance` already does.
- **The form text reader** (`text(f, key, max)`): copied in `food.ts` and `invoices.ts`. **The form id reader:** a local copy in `food.ts` and about 10 inline copies in `invoices.ts`.
- **The "the id in the address bar is the one being changed" wrapper:** two identical copies (`thisInvoice`, `thisRecipe`).
- **The meal logger:** it would have been duplicated in Food and the nightly review, so it was built once (`MealLog.svelte`) from the start.

### Done (no change in behaviour)
- **`src/lib/forms.ts`:** `keepForm`, used by the 7 screens. The two reset helpers became plain `use:enhance`. An unused type import is gone.
- **`form-action.ts`:** gained `formText` and `withPageId`. `food.ts` and `invoices.ts` use them and `formId`. Both one-thing pages use `withPageId`.
- **Checks:** the type check (no errors, no warnings), the tests these files touch (63), the full suite before this pass (404 passed in one go) and the build.

### Considered, not done
- **Button and label styles** are written out per screen (`.primary`, `.quiet`, `.small`). Moving them into shared styles is a front-end pass of its own, and could subtly change how screens look, so it needs care and a click-through.

## Pass 4: 3 Dec 2026 (after batch J-0: voice anywhere, part 1)

### Found
- **Listening code** (start, stop, words as heard, microphone problems) was about to exist three times: the voice dump, the new 🎤 and Ask.
- **Weekday names** ("Monday"…) were written in the Plan page's server code, and the new voice code needed them too.
- **The voice dump's box** would have shown the new floating 🎤 on top of its own Talk button.

### Done (no change in behaviour)
- **`src/lib/speech.ts`:** one listening helper, used by the voice dump, the 🎤 and Ask. Its messages are the same as before.
- **`DAY_NAMES`** in `days.ts`, used by Plan and the voice door.
- **The voice dump is marked `data-no-voice`,** so it keeps only its own Talk button.
- **Checks:**
  - the type check (no errors, no warnings) and the build
  - the voice, look and backup tests (37)
  - in the browser: the voice dump still listens and fills its box
  - the full suite before this pass (in one go, about 16 minutes: 450 passed, 1 skipped, and 1 look-rule failure, the round 🎤, fixed and re-run)

### Considered, not done
- **Bottom sheets:** Ask and the section wheel each style their own sheet and dimmed backdrop. One shared style would be tidier; it's small, and both look right now.
- **The Settings actions:** still waiting on your OK (pass 3), as most are safety code.

### Noticed, not changed (your call)
- **The section button on Settings and Safety says "Today",** because those pages aren't sections in the wheel. It has always done that.
- **The floating 🎤 sits inside the right end of full-width boxes** on a phone, over the last few letters of long text while you're in that box. It moves away when you leave the box.

## Pass 3: 3 Dec 2026 (after batch I-0: daily-use polish)

### Found
- **"Remember this on the device":** the same try/catch storage code was written out in five places: folds, the Dump's sort, the new Day | Dump switch, the voice draft, and the invoice "last way you opened mail". The invoice one had no protection for browsers that refuse storage.
- **The Repeats wheel's list** ("Doesn't repeat" plus every kind) was built twice, in `DateRepeat` and `TaskEdit`.
- **The day-end time in words** was worked out twice: once in Settings and once in its saved message.
- **In this batch's own new code:** "days in a day or week" was written three times in `recurrence.ts`, and the custom repeat's unit word twice.
- **The new tap-area rule** was made one shared class (`.hit`) from the start, instead of six copies.
- **The new Day | Dump key** was named `plan-side`, unlike the app's other `ats-…` keys.

### Done (no change in behaviour)
- **`src/lib/device.ts`:** `remembered` and `remember`, used by all five places. The invoice page is now also safe when storage is refused.
- **`TASK_REPEAT_CHOICES`** in `recurrence.ts`, used by both Repeats wheels.
- **`dayEndLabel`** in `days.ts`, used by Settings and its message. Tested.
- **`daysIn`** and `unitWord`: one copy each.
- **The key is now `ats-plan-side`.** It wasn't live yet, so nobody loses a saved choice.
- **Checks:**
  - the type check (no errors, no warnings)
  - the 9 test files these touch (94 tests)
  - a browser check that the Day | Dump side is still remembered after a reload
  - the full suite before this pass (434 passed, 1 skipped, in one go, about 15 minutes)

### Considered, not done
- **Tick-box styles:** each list draws its own tick box (`TaskRow`, `SortRow`, Plan, Calendar, `WorkBlock`, food), at 1.1 to 1.6 rem. One shared tick box would be tidier, but it would change sizes slightly, so it's a front-end pass of its own with a click-through. The tap area is already shared (`.hit`).
- **Settings actions:** 17 are written out by hand. Most are safety code (pause, the AI cap and the +US$1 boost, Google), so moving them onto the shared form-action wrapper needs your OK. Worth doing in one go.
- **The two weekday tick lists** (in `DateRepeat` and `TaskEdit`) differ slightly in how they pick the starting days. Left as they are.

### Noticed, not changed (behaviour, so it's your call)
- **Settings messages show at the top of the page.** Saving something far down Settings (e.g. "My day ends at") shows "Saved" up at the top, off screen on a phone. This is how every Settings form has always worked.

## Pass 5: 6 Dec 2026 (after batch K-0: the Dev tab and releases)

### Found
- The Dev tab's Delete borrowed the App ideas delete and renamed its message inside the page code.
- One old test still expected the 500-character limit for ideas; the database now allows 2,000 (board requests).

### Done (no change in behaviour)
- `deleteRequest` now lives in `src/lib/server/dev-board.ts`, next to add and update; the page calls it. It says "Card deleted." New tests: you can delete your own card; Bob's delete of Alice's card is refused.
- The idea-length test checks the 2,000 limit.

### Checks
- The full suite (one run: 476 passed, 1 skipped, 1 failed: the old 500-limit test, fixed and re-run), the board tests (16), the type check (no errors, no warnings) and the build.
- In the browser: the local test copy at phone and iPad size (add, edit to "Ready to try" with a test link, the glow, delete), and the Vercel test version (Test Alice's login works, so it's on the TEST database; the "Test version" strip shows; the backup says "Backups only run on the live app.").

### Considered, not done
- **Ask's own ideas stay capped at 500 characters** (`MAX_IDEA` in `app-ideas.ts`); the board takes 2,000. Different boxes, both fine.

### Noticed, not changed (your call)
- **The ship-it catch also blocks a `dev/…` push chained after other commands, or any shell command whose text mentions a push.** It's on the safe side; I run the push on its own line and edit docs with the file editor.

## Pass 6: 6 Dec 2026 (after batch K-1: a cleaner Dev board)

### Found
- Nothing to tidy. The new board code reuses the shared helpers (`formAction`, `devOnly`, `formId`, `cleanText`, `UUID`, `ok`/`no`); the Build, Not now and Park buttons share two small functions (`queueCards`, `moveCard`).

### Checks
- The full suite (one run: 487 passed, 1 skipped), the board tests (25), the type check (no errors, no warnings) and the build.
- In the browser, the local test copy at phone and iPad size: the four sections, headings that open and close, Save shows "Saved ✓" by the button and the change is still there after a reload, Build on one card, ticking two cards and "Build these together", Not now, Park, and Done showing the history oldest first.

### Noticed, not changed (your call)
- **A closed card doesn't load its details into the page** until you open it. That keeps a 60-card board light on a phone; it just means the browser's own "find on page" only finds headings.


## Pass 7: 6 Dec 2026 (after batch L-0: fix what you use every day)

### Found
- The two wheels (`WheelSelect`, `WheelPicker`) each needed the same "did you mean it?" rule: it lives once in `src/lib/wheel-guard.ts`, with the rule itself (`wheelIntent`) separate from the browser events (`guardWheel`) so it can be tested.
- "Saved ✓" is one helper (`saveForm` in `src/lib/forms.ts`) and one style rule, not code in each screen. `keepForm` is unchanged for ticks and quick taps, so those stay quiet.
- The error boundary is one component (`SafePart`), used by the app layout and by `Fold`.

### Checks
- See the batch L-0 report (full suite, type check, build, click-through at phone and iPad size, test version).

### Noticed, not changed (your call)
- **Orange text was already fine:** the light looks have used a darker text-only orange (`--hot-text`) since 30 Nov; contrast is 5.4–6.1:1. ADD-LATER 50's figures were from before that.
- **The top-of-page message still shows too** on Settings and the reviews, for buttons whose row disappears (Delete). Beside the button is now the main place.


## Pass 8: 7 Dec 2026 (after batch L-1: the big catch-up)

### Found
- "Skip what's already on the shopping list" was written once in `recipeToList`; the meal plan needed the same rule plus "skip what the pantry has". It now lives once as `missingIngredients` in `src/lib/food.ts`, and `recipeToList` uses it (same behaviour: it passes no pantry).
- The new rules are plain functions with their own tests, not code inside screens: `scroll-hold.ts` (the jump guard), `focus-helpers.ts` (energy, Someday, "Still want this?", heads-up), `export.ts` (download), `gradeOf`/`foodSummary` (meal grades), `monthlyCheck`, `owingCents`/`payidLine`.
- "Download my data" reuses the invoice spreadsheet's `toCsv`/`csvCell`, so text that starts with = + - @ is made harmless in every file.
- `WaterLog` is one component, used by Food and the nightly review.

### Checks
- See the batch L-1 report (full suite, type check, build, click-through at phone and iPad size, test version).

### Noticed, not changed (your call)
- **Focus mode reuses the normal timer** (start and stop go through `/timer`), so a focus session shows in the timed runs like any other.
- **The meal plan form saves all 7 days at once** (one Save). Picking a recipe doesn't save on its own, by design (fewer accidental saves).

## Pass 9: 7 Dec 2026 (after batch L-2: habits in the day, business extras, Recently deleted, Ask changes tasks)

### Found
- The "N tasks changed" and "All put back" messages were written twice once Ask could change tasks (Plan's actions and `/api/voice`). They now live once as `editsMessage` and `undoMessage` in `src/lib/server/ai/apply.ts` (same words).
- Ask reuses "Change my tasks" (G-0) whole: `suggestEdits`, `applyEdits`, `undoEdits` and the dump agent's existing permissions. No second copy of the editor.
- "Owed to me", the weekly review's overdue line, the tax-year totals and the new "who owes me" all use one rule, `owingOn` / `receivedIn` in `src/lib/invoices.ts`, so part-payments are counted the same way everywhere. (Before, "owed to me" and the tax year ignored part-payments.)
- The new rules are plain functions with tests: `habitTime` / `habitBlocks` (load-check.ts), `setAsideCents` / `whoOwes` / `receivedIn` (invoices.ts), `purgeAllowed` / `purgeCutoff` / `goneFrom` / `localDate` (deleted.ts).
- The habit blocks (Dave's voice note) replaced the plan's first idea, a "Gym 2 h · Read 20 min" list in Plan's load box: habits are counted once, as blocks; only routines with no start time still count as planned time.
- Lesson: two edits written through a shell command lost characters (`\d` in a time check became `d`, so every habit time was refused). Found in the click-through and fixed; the batch's added regexes were re-checked. Code is now edited with the editor or a quoted script file, never inline shell.

### Checks
- See the batch L-2 report (full suite, type check, build, click-through at phone and iPad size, test version).

### Noticed, not changed (your call)
- **Recently deleted covers tasks and calendar events.** Other things you delete (habits, recipes, clients and so on) are removed straight away, as before, after their own "Delete?" check.
- **The 90-day removal runs from Today**, at most once a day, rather than from the nightly backup job. The nightly job only has a read-only database login, so this keeps it that way (see the L-2 report).

## Pass 10: 7 Dec 2026 (after batch L-3: PIN login and paste your login link)

### Found
- The login link's rules lived only in `/auth/callback`. They now live once in `src/lib/server/login.ts` (`LINK_TYPES`, `loginWithLink`), used by the callback, the paste box and the tests, so a tapped link and a pasted link are checked the same way.
- Every good login clears the PIN try count in one place (`afterLogin`).
- The login page's replies are read through one loose shape (`Reply`) instead of one per action.
- The Log out question now says you need your PIN or a new email link (it said only the link).

### Checks
- See the batch L-3 report.


## Pass 11: 7 Dec 2026 (after batch M-0: Ask changes food, habits, calendar and invoices; time zone; favourites; cooking temperatures; B1/B12; GitHub checks; Schedules)

### Found
- Ask's new "life" changes reuse each area's own server functions (`food.ts`, `invoices.ts`, habits, events, work blocks) through `src/lib/server/life-actions.ts`. There is no second copy of any save. Every change goes through that area's own agent in the safety gate (food, habits, planner, invoices). None of them has the dump agent's permissions.
- The favourites rule ("real sections only, at most 3") was written twice: once in Settings and once in the menu's load. It now lives once as `cleanFavourites` in `src/lib/sections.ts`.
- The time zone choices, the "is it on the list" check and the "time there now" words live once in `src/lib/days.ts`. Recently deleted now shows dates in your own time zone (it used Adelaide for everyone).
- Cooking temperatures (`src/lib/cooking.ts`) and B1/B12 (`src/lib/nutrients.ts`) are plain lists, and each figure carries its source and the date it was checked. Tests check that every figure has a source. Nothing comes from the AI.
- Found in the click-through: on a phone the Ask button covered the right-hand favourite. All favourites now sit to the left of the section button. Ask also filed "we're almost out of oats" as a to-do ("Buy rolled oats"), not a change. Its instructions now list pantry levels, meals, habits, workouts and invoice payments as changes, and the same sentence then gave the right two changes. Apply and Undo all were checked on TEST.
- Caught by a test: "pork chops" also showed the beef and lamb guide. That guide now needs beef, lamb or kangaroo named.

### Checks
- See the batch M-0 report.

### Noticed, not changed (your call)
- **Cooking times for rice, pasta and vegetables aren't in the library.** No Australian food-safety body publishes them; they depend on the packet. The library shows temperatures only and says so.
- **The cooking and B1/B12 lists each have their own small word matcher.** They differ slightly (B1/B12 matches two-word foods like "brown rice"). Merging them would be a small saving with some risk, so they were left as they are.

## Pass 12: 10 Dec 2026 (after batch D-1: the Money section)

### Found
- All the money maths (per-period totals, transfers, rules, bill spotting, price rises, safe to spend, projections, tax, CSV reading) lives once in `src/lib/money.ts` as plain functions with no database, so it is tested directly (`tests/money-maths.test.ts`). The server (`src/lib/server/money/*`) only loads and saves.
- Money formatting and the financial year come from `invoices.ts` (re-exported), not a second copy.
- Today and the evening review use one small read-only helper (`moneyGlance`) instead of loading the whole Money screen.
- Bugs caught by the new database tests and fixed: a transfer whose "out" side was a day before the imported "in" side was missed (matching now looks back 3 days); a rule made from a payee ("woolworths adelaide") didn't match other branches ("WOOLWORTHS 9999 ADELAIDE"), so rules now also match the cleaned payee; "Refresh brackets" failed to save because its source note was longer than the database allows.
- Found in the click-through (phone and iPad size, Test Alice, pretend bank): the bank-account link boxes always showed "Link to…" even when linked (now show the linked account); spotted bills only showed on the Overview, not in Bills (one shared piece now shows in both); an accepted spotted bill had no due date (it now gets the next date after its last payment, shown as "next due …"); a round status dot broke the "no circles" look rule (now square).
- Added after Dave asked ("what if I forget?"): the feed-stopped check lives once (`feedProblem`) and is used by Today and the weekly review. The weekly review's health line now reads the bank feed like it reads Google Calendar.
- The money load uses `satisfies PageServerLoad` so tests can see its types (no behaviour change).

### Checks
- See the batch D-1 report.

### Noticed, not changed (your call)
- **Medicare levy for low incomes:** the set-aside adds the 2% levy on every dollar. Below the ATO's low-income threshold the real levy is less or none, so the estimate is on the safe side (sets aside a little too much). Easy to add later if you want it exact.
- **Projections on the Business view** count all accounts (it says so under the table), not just the business ones.
- The bank read runs when you open Money (if 20+ hours since the last one), not on the nightly schedule: a scheduled read would need the master database key, which the app deliberately doesn't hold. Same approach as the Google Calendar sync.

## Pass 13: 10 Dec 2026 (after batch N-0: money tweaks, folds, cooking guide, food list)
Done automatically (behaviour unchanged):
- Removed 5 unused heading/card styles that the folds made dead (Food, Money, Plan pages). The Money cards' style now reaches into the Fold component (`main :global(.fold.card)`), so the boxes keep their card look.
- The old "Safe cooking temperatures" search on the Food page is replaced by the Cooking guide, which keeps the same temperatures in its own fold; its leftover search state and styles are gone.
- `cooking.ts` header updated: times now live in `cooking-times.ts`, always labelled estimates with a source.
Safety tightening (part of the approved plan):
- The word dump's Undo (`money.undo_budget_line`) only reaches lines made in the last 24 hours, so it can't remove older budget lines. Tested.
Noticed, not changed:
- `dev/n0-wip` (local only) holds the paused session's work, now all in `dev/n0-money-food-folds-2`. Safe to delete once N-0 is live (needs Dave's OK).
- The food list data (~1,600 foods) is bundled into the server code, about 0.33 MB. Fine for now; if it grows, move it to the database.

## Pass 14: 10 Dec 2026 (after batch N-1: transactions, rules, "Saved" everywhere)
Done automatically (behaviour unchanged):
- Four hand-written copies of "keep the form after saving" (Money, Calendar, Plan, WorkBlock) now use the shared `keepForm`.
- `forms.ts`: the "say it beside the button" code is one helper (`say`) used by `saveForm`, `keepForm` and the new `addForm`.
Changed on purpose (part of the approved plan):
- `applyRules` reads only what a rule may touch (not sorted, rule-sorted, or untagged money in), newest first, up to 5,000. Before, it read almost every transaction and stopped at 2,000, so with a lot of history some To sort ones could have been missed.
- Backup order: rules before transactions (transactions now point at rules).
Noticed, not changed:
- About 30 forms still have their own after-save code (ticks, drags, forms that close). They now get the top-of-screen line; folding them into `forms.ts` would be a tidy-up for later.
- GitHub's check on the TEST database took 24 minutes once tonight (usually about 10) while a database update ran alongside it. If it happens again, look at the slowest test files.

## Pass 15: 10 Dec 2026 (after batch N-2: one mic button, category drop-downs)
- **Removed:** the mic's per-box placement code (`place()`, press guard, hide timer, scroll/resize listeners, `ARROW_PX`), the `input[data-mic]` padding rules, three `<datalist>` blocks and an unused style on Money. `VoiceAnywhere.svelte` is about 50 lines shorter.
- **Shared:** five hand-written category inputs became one `CategoryBox.svelte`.
- **Fixed while testing:** the mic forgot its box when it stopped listening (an effect re-ran on `listening`; now `untrack`); the Week reviewed button sat under the fixed buttons on a phone (bottom padding 5.5rem to 7.5rem).
- **Left alone:** `wantsVoice` safety list (unchanged on purpose); the voice API and listener.
- **Tests:** tests/n2.test.ts (7); N-1's mic-nudge test retired with the nudge.

## Pass 16: 10 Dec 2026 (after batch N-3: catch-up)
- **Removed:** one unused style in Settings (`.google h3`) after the sub-parts became folds.
- **Checked, nothing to do:** ADD-LATER 30 (backup schedule) and 54 (time zone) were already built; marked done.
- **Left alone:** the category merge reuses `CategoryBox` and the gate; no new helper needed.

## Pass 17: 10 Dec 2026 (after batch N-4: invoice PDF share)
- **New add-on:** `pdf-lib` 1.17.1 (MIT, approved by Dave). Loaded only when a PDF button is pressed, so it adds nothing to the app's normal load.
- **Shared, not copied:** the PDF maker reuses the invoice helpers (`invoiceTotals`, `formatMoney`, `clientDisplay`, `payidLine`…) so the PDF and the printed page can't disagree on figures.
- **Left alone:** the printable page stays (it's the fallback if a device can't make the PDF).
- **Noticed, not changed:** `npm audit` reports 2 issues (1 high, in `tar`, and 1 low, in `minimatch`), both inside Vercel's build tooling, not in the app that runs. Not from `pdf-lib`. For the monthly maintenance check (`npm audit fix`).

## Pass 18: 10 Dec 2026 (after batch O-1: the look built from parts)
- **Removed:** the four-looks code (`APPEARANCES`, `parseAppearance`, `currentAppearance`), the Sci-fi / Clean colour blocks (four copies of about 28 variables each) and the "follow my phone" block in `theme.css`, the `.seg` styles in Settings, and the tick-box styles in `TaskRow`, `SortRow` and `HabitTap`.
- **Shared:** three hand-written tick boxes became one `Mark.svelte`; the look cookie's settings are one constant (`server/look.ts`).
- **Worked out, not repeated:** soft colours, the nav highlight, the "needs you" glow and past-day blocks are now computed from the accent and background (`color-mix`) instead of being typed out per look.
- **Add-ons:** `@fontsource/manrope`, `@fontsource/space-grotesk` added. `@fontsource/jetbrains-mono` was approved but not installed: IBM Plex Mono (already in the app) does the Terminal lettering.
- **Left alone:** the old `profiles.look` and `profiles.theme` columns (database updates only add; `theme` is still kept in step as dark / light). The installed app's splash colour (`static/manifest.webmanifest`) now matches the default look's background.
- **Noticed:** the full suite takes about 23 minutes here and more on GitHub (a run on N-3 was cut off at the 30-minute limit, now 45). The slowest file by far is `tests/backup.test.ts` (about 4.5 minutes: four tests of about a minute each that back up and restore everything). Worth speeding up in a tidy-up; no test was removed or weakened.

## Pass 19: 11 Dec 2026 (after batch O-2: the console shell)
- **Removed:** `SectionWheel.svelte` (142 lines), the favourites setting (its Settings fold, the `wheelFavourites` action, `cleanFavourites`, six tests), the mic's keyboard-lift code (it sat at the bottom; it's in the top bar now), the layout's old header styles, the fold-open code in `FoldField`, the "Bars arrives later" note in the look builder.
- **Shared:** one `PickerSheet.svelte` for both pickers' phone sheets; one menu item snippet draws the side menu, the bottom bar and the More sheet.
- **Left alone:** `profiles.wheel_favourites` and its database check (database updates only add); the names `WheelSelect` / `WheelPicker` (27 uses; renaming them is churn with no gain); `FoldField`'s unused `summary` / `open` inputs (callers still pass them; tidy when those forms are next touched).
- **Noticed, not changed:** each form still keeps a `f0`, `f1`… text for the old fold summaries; harmless, same tidy-up as above.

## Pass 20: 11 Dec 2026 (after batch O-3: the workflow loop)
- **Shared, not copied:** Capture has no actions of its own (it re-exports the Plan screen's); the week board's column rules are one pure function (`week-board.ts`) used by the screen and the tests; the board buttons and the nightly review's new buttons are the same four actions (`weekActions`).
- **Removed:** an unused `SECTIONS` import in Settings; `PHONE_BAR` is now worked out from the stages instead of typed twice.
- **Left alone:** the Plan screen's code (689 lines) is unchanged apart from its title and one link; it is now "Tasks". Splitting it is a job for when it next changes.
- **Noticed, not changed:** GitHub runs a full 30-minute check on every push, including handoff-note-only commits, and a newer push cancels an older queued one. Batching handoff notes with code would save waiting.

## Pass 21: 11 Dec 2026 (after batch O-4: alerts you choose)
- **Shared, not copied:** the kinds, wording, time check and the "alert services only" check live once in `src/lib/alerts.ts` (Settings, the job, the Settings actions and the tests all use it); the job takes its database and its sender as inputs, the same shape as the backup job, so the tests run it with fakes; `alertsRefusal` reuses `liveOrLocal`.
- **Kept small:** no types package for `web-push` (a 20-line description of the three things used, `web-push.d.ts`); the public alert key is worked out from the private one, so there is one secret fewer to set and nothing to keep in step.
- **Left alone:** the alerts address reads its settings from `process.env` like the backup address does, not through `src/env.ts`; moving both together is a tidy-up for another day.
- **Noticed, not changed:** the build now prints one harmless warning ("supports-color" not found, an optional extra of a part `web-push` brings in); `npm audit` still lists the same older items for the monthly maintenance pass.

## Pass 22: 11 Dec 2026 (after batch P-2: money that adds up)
- **Shared, not copied:** the projection and its breakdown read the same weeks through one helper (`projectionWindow`), so the parts can't drift from the total; rule matching by words lives once (`ruleMatches`), used by transfer rules and their undo.
- **Kept small:** "that's a transfer" is the existing add-rule action with one extra flag, not a new action; "keep mine" is one column on the bill.
- **Left alone:** `ruleFor` still does its own matching (same logic as `ruleMatches`); folding the two together touches the sorting rules and can wait.
- **Noticed, not changed:** the Money screen file is now about 1,200 lines; splitting it into parts per tab is the next tidy-up worth doing there.

## Pass 23: 11 Dec 2026 (after batch P-3: the air fryer guide)
- **Shared, not copied:** the new rows use the same `rows(...)` helper and the same source list as every other appliance; repeated notes ("Flip halfway.") are written once in the script that produced them, and the guide's filter reuses the appliance buttons' style.
- **Kept small:** no new part, no new add-on; the kind-of-food filter is three lines of state in `CookingGuide.svelte`.
- **Noticed, not changed:** `cooking-times.ts` is now about 440 lines of data; if more makers are added, one file per appliance would read better.

## Pass 24: 11 Dec 2026 (after batch P-1: fewer areas)
- **Shared, not copied:** the tabs inside Body & Mind and Plan are one small part (`SubTabs.svelte`) fed from the menu list (`sections.ts`), drawn once in the app's frame, so no screen had to be changed to get them; "weekly on a day" reuses "specific days" with one day, so only "monthly" is a new word in the database.
- **Kept small:** the screens did not move (Habits, Goals, Food and the calendar are where they were), which is why every old address still works; a timed habit reuses the existing habit-block code with one extra case.
- **Left alone:** the old task list (`/plan`) still has "Tasks" as its heading; it is now reached from Plan's "All tasks" and "Plan a day" links.
- **Noticed, not changed:** the week board says free hours don't count habits; a timed habit now comes out of free time on Today and the day planner but not in that weekly figure.

## Pass 25: 14 Dec 2026 (after batch Q-1: the loose ends)
- **Shared, not copied:** the week board's habit time reuses the day planner's `habitBlocks`; "what this marked" uses the same test as "Undo rule", so the list is exactly what Undo would put back; the Workout tab reuses `WorkoutsFold.svelte` and `workouts.ts` unchanged (Habits lost its copy of the three actions and its extra read).
- **Kept small:** dragging is the browser's own drag with one hidden form, no add-on; the week so far, the "last sent" line and the combined cooking line are each one small pure function with its own tests.
- **Fixed in passing:** Pass 24's note (the week board didn't count habits) is now done.
- **Left alone:** the weekly review's Balance fold keeps its old week window (UTC days); only the new "week so far" uses your own time zone.
- **Noticed, not changed:** the nightly review doesn't record "moved" or "skipped", so the week so far can't show them; the drag was tried with scripted drag events and the type check, not a real mouse.

## Pass 26: 14 Dec 2026 (after batch Q-2: search)
- **Shared, not copied:** one small helper (`find`) does every lookup, so each area is one line: table, fields, how to show a hit, where it links.
- **Kept small:** no database update, no add-on, no index; a plain "contains" match is fine at one person's size. The top-bar box is a plain form, so it works before the page's scripts load.
- **Left alone:** results link to the screen a thing lives on (a task opens the task list, not that one task), because most things have no page of their own.
- **Noticed, not changed:** if lists grow very large, a "contains" match gets slower; a database text index would fix it (an update, so its own OK). The helper treats the database library's query as untyped, because its own type is too deep for the type check.

## Pass 27: 14 Dec 2026 (after batch R-1: tax and super on every invoice payment)
- **Shared, not copied:** one sum (`src/lib/tax-set-aside.ts`) feeds the invoice, the Invoices list and Money → Income & tax, and it reuses the bracket maths (`setAsideFor`) and the flat percent (`setAsideCents`) that were already there; one line of words (`setAsideLine`) is used on every screen.
- **Kept small:** no add-on, no AI; the database update is three settings fields.
- **Left alone:** the Tax year fold on Invoices still shows the flat percent for older years; the Overview's "After this month's super" still uses the monthly amount; bank income tagged "Sole trader" is still tagged, it just no longer feeds the sum (`incomeWithSetAside` now only supplies the wages list).
- **Noticed, not changed:** a payment from an earlier financial year shows no set-aside line (only this year's brackets are loaded); if the same invoice has two payments of the same amount, the line after recording one picks the newest by date.

## Pass 38: 27 Dec 2026 (batch Z-3: the areas, release 3 of 3; written before it went live)
- **Shared, not copied:** one set of columns (`.areas` in `src/lib/theme.css`) lays out Food, Habits, Workout, Safety, the Dev board and a recipe. The calendar uses the app's own tick mark and the shared one-line add (`addLine`), not its own.
- **Kept small:** one new file under `src` (`src/lib/fold-list.ts`, how a listed section knows it is the picked one). Nothing on the server changed.
- **Removed:** the calendar's own tick box, and an unused style for a pause switch on Safety (the switch itself is in Settings; Safety only links to it).
- **Found by clicking through, and fixed before the report:**
  - **The nightly review's "Next: plan tomorrow" could not be read** (green words on a green button), in the live app since Z-1 (25 Dec). The colour every link gets beat the button's own. Two earlier click-throughs missed it.
  - **The calendar's tick boxes were stretched tall**, also live since Z-1: the new standard button height applied to them.
  - Settings jumped back to Look after any save, when a section had been opened from search. It stays put.
  - The water squares shrank to slivers on a phone, the workout targets' habit picker was too narrow on a phone and a small laptop, and "Meal saved" stretched its row.
- **A check worth keeping:** a script visits every screen in a throwaway browser and measures overflow, errors and how readable the words are (contrast). Run against the live version's code it scores that button 1.0, the worst there is. It lives outside the project for now; making it a real test needs a browser add-on, so it would need your OK.
- **Tests changed on purpose:** none of the older ones.
- **Noticed, not changed:** on a small laptop (1024 wide) some boxes in Money's budget-line form run 2 pixels past the edge.

## Pass 37: 25 Dec 2026 (batch Z-2: the day, release 2 of 3; written before it went live)
- **Shared, not copied:** the sums behind Today's four numbers also feed the menu's count and the top bar's strip (`src/lib/today.ts`), so the screen and the menu can't disagree. One rule says what waits in To sort (`waitsToSort`), where Capture and the week board each had their own. Today's date is read once for the menu's counts and the strip, not once each. Three copies of the "add a line" code (Capture, the day planner, and the new one on Today) are one (`addLine` in `src/lib/forms.ts`), and the morning check-in's box uses it too. The Today | Tomorrow switch and the phone's column switch are one part (`Seg`).
- **Kept small:** no add-on, no database update, no new agent action. Under `src`, 42 files changed: seven new ones (376 lines), and 1,566 lines in, 668 out in the others.
- **Removed:** the old tick box the day planner kept for itself (it uses the shared mark), the week board's own hours bar, the day strip's colour key (the labels say it), and each review's own numbering.
- **Safer by design:** an action that leaves a row at rest is hidden by style and never taken out of the page, and the list recorded before the plan began is compared again. The strip and the counts show nothing when any part can't be read. A failed add gives your words back.
- **Found by clicking through, and fixed before the report:**
  - **The cursor left the box after every add** (Today's new line, and Capture's box since it was built), so adding three things meant clicking three times. It stays now.
  - **A dropped connection cost you what you had typed.** In the add boxes it swapped the whole screen for "Something went wrong" and the words were gone. Now the screen stays, the words go back in the box and a line says it wasn't saved.
  - **The check-in's box kept your words after adding them** (the live app does this today), so pressing Enter again added the same thing twice. It clears now.
  - On an iPad, a tile's small line was cut short and "till payday" ran over the tile's edge. Both wrap.
  - On a phone the check-in was taller than the approved picture and pushed the frog off the first screen. It is tighter.
  - The day planner's arrow and "more", and To sort's two marks, were small for a finger (31 to 32 px high). They are 44 high.
  - The day planner's Dump had two styles of tick box, one under the other.
  - A closed section's heading sat a little high in its card, and there was a loose gap under an open one, on every screen.
  - A missing space ("you set· due today"), a wrapped line that fell under its date in the weekly review, the day planner's cards sitting closer to the title than other screens' do, and a weak outline on the "Add a task" line for keyboard use.
- **Found by reading the whole change once more while the tests ran, and fixed before the report:**
  - **Two things at the same moment broke a list.** "Your day" and the check-in named their rows by start time or by words, and the framework refuses to draw a list with two rows of one name, so a shift and an event both at 9:00, or one event held by two calendars, left "Couldn't show…" (or the whole screen) in place of the list. **The live app has this fault too.** Rows are named by their place now. The same slip was in the bank lines on Today, and in the short lists under the voice dump and Ask (six lists, for example "clashes with…" said once per calendar); those are fixed the same way. All 297 lists in the app were read for it.
  - **After midnight the new "Free time left" gave a whole fresh day**, and the strip started again from the beginning (the live strip does this too), though the app rightly still calls it the same day until 3 am. The clock counts on now.
  - **An app left open overnight** showed yesterday's date in the new top-bar strip beside this morning's time, and yesterday's count beside Do. Both go when your day ends, and one line offers the new day.
  - **The search box's add line could add twice** if pressed twice quickly. The second press is dropped while the first saves.
  - One value Today's loader sent and nothing read (`openGuessed`) is gone.
- **Checks that were wrong, not the app** (worth knowing before trusting a scripted check): a keyboard check has to read what has the focus inside the event itself, because a moment later it has moved on; a search for `.main button` matched the layout's own `.main` and measured the wrong button; and a check of the add line read the form's hidden field instead of the box you type in.
- **Facts worth keeping:** in this version of the framework, a form that saves to another page's action moves you to that page unless the form handles its own answer; after any save that works, the cursor is moved to the top of the page, or to a box marked `autofocus`; and a "·" at the very start or end of an `{#if}` loses the space beside it. In the test database, a signed-in person can't insert a row already marked done or deleted, and a bulk insert needs every row to have the same fields.
- **Tests changed on purpose, in the open (seven):** the inventory reads links handed to a part as options (`tests/frame-inventory.ts`); the To-sort row's buttons (`tests/q1.test.ts`); search has one way to write now (`tests/y1.test.ts`); and in `tests/z1.test.ts` how the layout reads today's date, the links drawn as controls, the allowed green fills, and one height exception that is no longer needed.
- **Left alone:**
  - From pass 36, still open: Money's own `.m*` classes, about a hundred old class names on buttons, and saying "the border counts inside the height" once for the whole page. That last one was a candidate for this release, but it changes the width of every padded box, and this release already moved enough.
  - The layout still reads your profile more than once on a page (the look, today's date, the strip). They run side by side, so one read instead would save trips, not much time.
  - `invalidateAll` is an old name in this version of the framework. It still works; renaming it is a small sweep of its own.
- **Noticed, not changed (your call):** the four things in wish list 125.
- **An idea for faster test runs:** the 57 test files that use the test database take about half an hour, here and on GitHub, because they share the same two test people and have to go one after another. Giving each lane its own pair would let two or three run at once. It changes the test helper, not the app.

## Pass 36: 24 Dec 2026 (batch Z-1: one frame, release 1 of 3; written before it went live)
- **Shared, not copied:** sizes live in one place now. Before, each screen carried its own: 31 sizes of text, 7 page widths, 18 heights of buttons and fields, 11 styles of title. Now there are six, two and three, in one block of `theme.css`. One title row (`PageHead.svelte`) replaced 18 screens' own titles and the "Collapse all · Expand all" line. One list of pages (`PAGES_OF`) feeds the side menu, the phone strip and the tests, where five kinds of tab and link rows did it before. One rule says what "still to sort" means in Money (`needsSorting`), used by the menu's number and by Money's own screens, so they can't disagree.
- **Kept small:** no add-on, no database update, no new agent action. The frame's defaults are written so that a screen's own rule always wins, so nothing had to be forced. Under `src`, 78 files changed: 911 lines in, 664 out.
- **Removed:** `FoldAll.svelte` (its job is one button in the title row), and each screen's own rules for its page width, its title, its link row and its default button.
- **Safer by design:** every screen's actions and fixed links were recorded before the first change (27 screens, 179 actions, 34 links) and are compared after. The tests that hold the sizes also prove they would catch a stray one. A count that can't be read shows nothing. The pause block is held by its fingerprint, and the list of what agents may do by its numbers.
- **Found by clicking through, and fixed before the report:**
  - On a phone, the fold button dropped onto its own line under a long title (the weekly review). The title and its date wrap together now and the button stays beside them.
  - The main move of a form (Save, Add) looked like every other button once plain buttons went quiet. It is outlined in the accent now.
  - The time and rank drop-downs had bigger text than the fields beside them.
  - The Dev board's section labels had a size of their own.
- **Found by a last look at special states, and fixed before the report** (each held by a test in `tests/z1.test.ts`):
  - On a phone the name sat 10 px higher on the two screens whose own actions wrap under it. The title row centred the name in a row that was only as tall as the name there. The name's box is one control tall now, wherever the actions go.
  - The running timer's bar was still centred, from when the pages were. From a tablet up it starts at the page's left edge.
  - Two link switches and one link button were 2 px taller than a button: a link does not count its border inside its height unless told to.
- **A check that was wrong, not the app:** a keyboard check run by script said 67 of 70 controls on Today had no focus ring. A browser only draws the ring after a real key press, and the script hadn't pressed one. After one real Tab, all 70 showed it. Worth knowing before trusting a scripted focus check.
- **Tests changed on purpose, in the open:** `tests/p1.test.ts` (Plan's five tabs are three pages now) and `tests/o2.test.ts` (the top bar's left edge is the shared page edge). The full suite (1,330 passed, 1 skipped on purpose) found no other older test to change.
- **Left alone:**
  - **Money's own classes** (the `.m*` block in `theme.css`) carry the same values as the frame's sizes but are a separate block, because Money's tests hold them as they are. Merging the two is a tidy-up for after Z-3.
  - **Old class names on buttons:** about a hundred buttons still say `class="plain"` or `class="quiet"` from before the frame. On the framed screens most of these do nothing now (a plain button is the quiet one), though a few files still have a rule that names them. Stripping them changes nothing on screen but touches many files, so it gets a pass of its own, with a test that no rule still needs them.
  - The week board's move buttons keep their own `primary` class and rule.
  - **Border inside the height:** 51 style rules give something a control height without saying that its border counts inside it. They are right today, because they sit on buttons and fields (the frame says it for those) or have no border, and a test now holds the three links that needed it. Saying it once for everything inside a page would make it impossible to get wrong, but it also changes the width of every padded box, so it needs a click-through of its own: a candidate for Z-2.
  - **The layout reads the profile twice:** once for the look, and once more inside `todayFor` for the menu's Money number. One read to save when Z-2 adds the day's count the same way.
  - `Work.svelte` is 1,479 lines (1,477 before). `theme.css` is 962 lines; the frame added 184.
  - HANDOFF §8.2, §8.5 and §8.6 still describe older builds in places. §8.6 got a note pointing to the frame; a full rewrite of §8 is a job of its own.
- **Noticed, not changed (your call):**
  - **What Z-1 leaves for the next two releases** is listed in wish list 124 (rows that still show every button, one column on a PC, the day strip's labels, and the rest).
  - **Small tap targets that were this size before the frame:** the routine switches on Habits (42 by 24 px), the pen beside a habit (29 by 32), and tick marks and drag handles that rely on their larger hit area. Z-2 and Z-3 rework those rows.
  - **The plan's words about the pause switch were wrong.** It said the switch is "in plain sight at the top of Settings". Since batch L-0 it is near the top only while paused, and the last thing on the page while things are on (moved there after a mis-tap paused Test Alice). Z-1 did not move it. If you want it at the top always, that is a change to safety code and needs your OK.
  - The browser tab's title on the day planner and the calendar still reads "Around the Sun" (only the week board has its own).
  - Still open from earlier passes: the food list jumping to the top, where `looksLikeInstructions` lives, search over Google Calendar events, apostrophes in search, a tie-break by id in `tests/food.test.ts`.

## Pass 35: 24 Dec 2026 (batch X-2: the plan page and sub-categories; written before it went live)
- **Shared, not copied:** one sum decides what has a job (`monthJobs`), and the plan page and the dashboard's "spare" line both use it (`sideJobs`), so the two screens can't disagree. The plan is worked out from what Money's loader has already read (`buildPlan` reads nothing). The board's forms are the ones Money already had (save a budget line, delete it, give it a date) plus three small new ones. One function says how much to put by (`putByAmount`), for the words, the total and the button. One place folds a sub-category under its parent (`categoryTree`), for the month sums, the dashboard, the plan and the pick lists. "Keep mine" reuses the table the quick checks already use. The month stepper and its range are the dashboard's (`pickMonth`, `MONTHS_AHEAD`).
- **Kept small:** no add-on, no new agent action, and the database update is one small table. The sums are plain functions with no database, so the tests work them by hand on a made-up month.
- **Its own files:** the plan board is three parts (`PlanJobs`, `PlanBoxes`, `PlanMoneyIn`), not more lines in `Work.svelte`.
- **Safer by design:** "Take it back" asks first. A limit changed with one press says what it was. The grouping is one level deep by the database's own check as well as the form's. A finished month can be looked at, not changed. A suggestion names exactly the amount its button adds.
- **Fixed in passing:** a month that hasn't started was planned from an average that included the unfinished month. The same mistake made the live dashboard's "a usual month brings in about…" line wrong for months ahead; both use full months only now.
- **Found by the older tests, and fixed in the code:** when the board was first written, four older tests failed. My commit note at the time called all four "text changed on purpose". Two were, and were updated in the open. The other two were real findings: the board's message line used a red that Money's own parts may not use (a failed save now stays in its own form, which already says so beside its button), and the wide Plan page reused a class name the form rows already had (it has its own name now).
- **Found by the full test run, and fixed** (1,293 passed, 4 failed, 1 skipped; all four in older tests that my runs of chosen files had left out):
  - One older database test still expected the old wording for "a one-off line can't be money in". A one-off line can now also be savings, so the message changed on purpose; the test was updated in the open. A second test in that file failed only because the first had stopped early.
  - An older test counted Money's category drop-downs: 8, and there are 13 now. The new forms use the same drop-down, which is what that rule asks for, so the count was updated in the open.
  - **A real find, from the "everything folds" rule:** I had put a section heading above the older lists on Plan, outside a fold. It is a plain label now, like the board's own. The test was right and was not changed (it gained a comment).
  - The lesson: picking which older tests to re-run misses things. These four failures were in three files I had not thought to run again. The full run before the report is what catches them.
- **A test that could fail by chance, made certain:** on the last re-run an older guardrail test (a planted instruction in bank text changes nothing) failed although nothing had changed. It compares a list of rows before and after; the list was sorted by saved time only, and two made-up rows saved in one go share that time, so the database may hand them back either way round. The helper now settles ties by id, and the new database tests' two before-and-after lists got the same care. Nothing in the app changed for this.
- **Found by clicking through, and fixed before the report:**
  - "Take it back" removed a line in one tap, and the page moves when something saves, so a second tap meant for another button landed on it. It asks first now.
  - The put-by suggestion said "$296" and its button added $295.83; it said "$3" for $2.50. One figure now.
  - Saving up contradicted itself: "put by $70.83 a month" beside "you'd want about $0 put by". The sum was a month behind: a repeating cost is now all there by the end of the month before it falls due. The plan's appendix had said $585 three months out for $780 a year; it is $650.
  - A month a big cost fell due in read "short" with no word about why. The plan now names the cost and says the money put by for it would be in savings.
  - Looking back at a finished month listed costs that were only added since.
  - The jobs legend rounded each part to the dollar, so the parts didn't add up to what landed. They are shown to the cent.
  - A savings account with no balance yet read "holds $0", a figure nobody gave. It says "no balance yet" in words now. I saw it only on a last look after the made-up rows were wiped: the seeded click-through never showed that empty state. Worth a rule: look at each new screen once with nothing in it.
  - A saved message stayed on screen after switching to the other side; "AI tools (AI tools)"; Setup's two pick lists kept their values after a save; on a phone Plan's title sat at the far right; a limit changed with one press didn't say what it had been.
- **Tests changed on purpose, in the open:** `tests/x1.test.ts` (the dashboard's "spare" line is the plan's sum, with new hand-worked figures; Plan is a wide page; a category and its own sub-category are not offered as doubles), `tests/x1-db.test.ts` (the one-off line wording; a fixed row order in its helper), `tests/n2.test.ts` (13 category drop-downs in Money, not 8), `tests/y1.test.ts` (the same page line), `tests/backup.test.ts` (the round trip now carries sub-categories). `tests/n0.test.ts` gained a comment and checks what it always did.
- **Left alone:** `Work.svelte` is 1,477 lines (it was 1,387). The board went into its own files, but Setup's Sub-categories section and the wiring added to it. Splitting it by page (Sort, Plan, Tax, Setup) changes nothing on screen and is worth a pass of its own.
- **Noticed, not changed (your call):**
  - **The plan board doesn't fold away.** Like the dashboard, it is built as drawn: its rows open and close, its cards don't fold, and "Collapse all" closes everything under the board, not the board. The "everything folds" test doesn't look inside shared parts, so it doesn't see this. Say if you'd like the board to fold too.
  - **In the month a saved-for cost falls due, the plan can read "short"** while the money sits in savings. The app doesn't track which dollar is for what, so it can't net the two. A "this comes out of savings" job would fix the reading (wish list 123). It is a new feature, not a tidy-up.
  - The day a cost was "added" is read from the saved time as a world-clock date, as the dashboard's bills have been since X-1. A cost added before about 10:30 in the morning on the 1st of a month counts as added the month before, which spreads a one-off over one month too many in that one case.
  - A saved change on the board says so in three places at once (the note at the top, the app's own message and the card).
  - The pick lists show two entries for a category typed with different capitals ("car", "Car"). Setup's "names that look the same" card already offers to merge them.
  - The palest shades in the jobs bar are faint on a light background. The labels and amounts beside it carry the meaning.
  - Two opposite "put it under" requests sent at the very same moment could both be saved. The screens ignore such a pair, so nothing shows wrongly; the database check could be made stricter.
  - Taking the last sub-category out leaves its old parent saved as a plain name (it still shows in the pick lists), and merging a category into its own only sub-category says nothing about the grouping changing.
  - `tests/food.test.ts` lists shopping items sorted by saved time alone, the pattern that failed by chance above. It has never failed; a tie-break by id would make it certain.
  - Still open from passes 33 and 34: the food list jumping to the top, where `looksLikeInstructions` lives, search over Google Calendar events, apostrophes in search.

## Pass 34: 24 Dec 2026 (batch Y-1: find your way; written before it went live)
- **Shared, not copied:** Money's header (title, "← Money", the month stepper, the doors) is one part (`MoneyHead.svelte`) for Money's pages and the Invoices pages; it used to sit inside Money's layout. The search box is one part (`SearchBox.svelte`) for the top bar and the search screen. Where a result lands is decided in one file (`search-links.ts`) and found on the page by one helper (`show-hit.ts`) through one marker on rows (`data-hit`), so a new kind of result needs a line in each and no scrolling code of its own. The app's places are one list (`search-places.ts`). Each side's colour is set once (two scopes in `theme.css`), so the parts inside a side carry no colour code.
- **Kept small:** no add-on, no database update, no new agent action. The suggestions reuse the search lookups: one small read-only address trims them. Places are matched on the device, so they cost no request at all.
- **Removed:** the plain blue as a colour of its own (an amount takes its side's colour, or the text colour where both sides sit together). The allowance sum's code that paired a withdrawal with its cash half: cash is simply left out now, so about 20 lines became 6.
- **Fixed in passing:** a search result on a calendar day in another month opened this month (the calendar shows the month it is asked for): the link now names the month too. The Invoices pages had no tab title of their own.
- **Found by clicking through, and fixed before it was committed:** the square beside a side's name could not be seen on a chosen button (a chosen button is drawn the other way round): it has its own shade there, checked for contrast. Green lettering was too faint on the two light backgrounds: it has a deeper shade there. The suggestions repeated a heading when two groups were mixed: they are kept group by group. On a phone the suggestion list was only as wide as the text box: it is as wide as the box and its button together.
- **Found by reading the new code through while the tests ran, and fixed:** (1) A transaction found by a search of five or more words, or by a word with a sign the lookups drop (an apostrophe, a bracket), opened a Sort list filtered to all the typed words, which could hide the very row it was sent to. The link now holds the words as they were looked for (`wordsAsSearched`), the Sort list uses one shared rule (`hasEveryWord`), and a test checks every result passes the list's own filter. (2) A task finished in an earlier week with no due date opened the board's Done column, which only holds this week: it now opens the calendar on the day it was planned for. (3) If the suggestions couldn't be fetched, an older list stayed under newer words: it is cleared.
- **Found on screen in the last click-through, and fixed:** (4) The calendar hides a finished task on the day it was planned for (it shows on its due day only), so fix 2 landed on an empty day. The calendar now shows the one task the address asks for (`asked` in `calendar/+page.svelte`); without `show=` in the address it is exactly as before. `taskHome` also reads the Done column's real cut-off (finished since the day before this week began), so a task planned for this week but finished long before it goes to the calendar too. (5) On a phone, a bill or budget line opened by a result is taller than the screen, and centring it hid its name under the top bar: a row too tall for the screen now starts just below the bar (`showHit`, with `scroll-margin-top` on `.hit-now`).
- **Tests changed on purpose, in the open:** `tests/q2.test.ts` (a result's link now names the row; the form lives in `SearchBox`), `tests/w1.test.ts` and `tests/x1.test.ts` (four doors became five; the header is `MoneyHead`; the plain blue became the business blue), and the shared helper `tests/money-screens.ts`.
- **Left alone:** `Work.svelte` is still one long file. X-2 rewrites the Plan page, so splitting it is better done then.
- **Noticed, not changed (your call):**
  - The plain pattern check behind the "this text contained instructions" mark (`looksLikeInstructions`) lives in the AI folder (`server/ai/dump-sorter.ts`), though it calls no AI and is now used by search as well as the Dump and Money. It would sit better in a small file of its own outside that folder. It is safety code, so it moves only with Dave's OK.
  - **Search doesn't look at events copied from Google Calendar**, only at events made in the app (the Calendar group reads the `events` table; Google's copy is `google_events`, added after search was built). Their text comes from outside, so it needs the same care as bank text (plain text, a warning mark, a test), and the copy is replaced on every sync, so a result needs a steadier name than the row's id. Its own small plan.
  - **Typing an apostrophe can hide a result.** The lookups drop apostrophes, brackets, commas, quotes and stars from each word before looking (`likePattern`), so "mum's" is looked for as "mums" and a task called "Call mum's doctor" isn't found, though "mum" finds it. That function is the rule "search can't be tricked by what's typed", so it changes only with Dave's OK. A word made only of those signs is looked for as nothing, so `((` lists the first few of everything.
  - A finished task that never had a day or a due date (ticked straight from the Dump) is on no screen at all once it is done. Search still lists it (marked "done") and opens the board's Done column, where nothing is outlined. A "finished" list would give it a home (wish list 122).
  - The browser tab's title can keep the last page's name: only some pages set one (Search, Money, Invoices, This week, Capture, Body & Mind), and going from one of those to a page that sets none leaves the old name on the tab. It was like this before Y-1 and doesn't show in the installed app; one title per page, set in one place, would fix it.
  - Search still doesn't look inside workouts or the notes on a task. A recipe and an invoice open their own page, as before.
  - Still open from pass 33: the food list jumping to the top when a letter or page is picked (`FoodList.svelte`).
  - A database update run on TEST for a branch that is then parked breaks every other branch's tests. The parked plan page's update was taken off TEST again for this batch (its table was empty). The lesson is in HANDOFF §13, 20.

## Pass 33: 23 Dec 2026 (batch X-1: the Money dashboard and cash; written before it went live)
- **Shared, not copied:** the four working pages (Sort, Plan, Tax, Setup) are one file (`Work.svelte`) behind four thin pages, with one loader (`loadMoney`) and one set of actions (`server/money/actions.ts`). The dashboard has its own loader (`loadDashboard`) and every sum lives in one file of plain functions (`money-month.ts`), so the browser gets figures, not a list of transactions. One function each decides a colour (`statusOf`), its icon (`StatusIcon`) and its words (`statusWord`). "Don't suggest again" for the quick checks, near-double names and "Not cash" reuses the bills' list with prefixed keys instead of a new table. The eight batch tests that read the Money page as text now read it through one helper (`tests/money-screens.ts`).
- **Kept small:** no add-on (the donut, pace line and bars are drawn by the app), no new agent action (cash uses three the money agent already had), and the database update is one field and two longer allowed-lists.
- **Removed:** `BarChart.svelte` (W-1's bars). The dashboard's views draw their own, so its test was rewritten, not dropped.
- **Safer by design:** on the day of a count the cash figure can only go down, so a wrong guess about timing shows as "more than expected" (a message), never as a shortfall that could be recorded as spending. The app never decides by itself that a cash row is a move between accounts. A count with "record the difference" is saved whole or not at all. Only a count changes the count: saving the cash account's details on Setup can't reset it, and a cash account can't be linked to the bank feed (a bank's balance would overwrite it).
- **Fixed in passing:** the five-column projections table ran off a phone's screen (live since W-1): it now scrolls in its own box. A category typed two ways ("groceries", "Groceries") was two rows in the sums: one spelling now wins, by rule. The teal "skipped on purpose" mark had its bright shade on the Cloud background: it has the deep one now.
- **Found by clicking through, and fixed:** the Spent cash form used the app's "clear the form" helper. That blanked the date box, and it left the category box showing "Sort it later" while the last category was still being sent, so the next receipt would have been filed wrongly without a word. The form now clears only what it shows, by name, and the category box is made afresh after each receipt. The rule for next time: never put a clearing form around `CategoryBox` (it keeps its own choice).
- **Found by counting on the real database (look only, no figures taken), and fixed:** the plain word "withdrawal" was enough to offer a row as "cash for my wallet", and some banks write that word on ordinary online payments and transfers. It now needs "ATM", "cash out" or "cash" beside it. Pockets under a card were all called "other currencies", also when some are in dollars: they are "pockets" unless every one is another currency.
- **Found by reading the sums, and fixed:** the week's allowance only counted spending from the account you spend from, and left moves out. So pressing "This was cash for my wallet" would have handed that money back to the allowance, and what the cash bought never counted there. A withdrawal that went into Cash now still counts, once (`allowanceWeek`).
- **Found by re-reading the cash code while the tests ran, and fixed:** a count's difference is saved as a typed row, and the app skips a typed row with the same day, amount and words as one already there. So a second count on the same day that came up short by the same amount said "already recorded" and dropped that spending. The app now reads the figure again: a shortfall that still stands gets a row of its own ("Cash spent, not recorded (2)"), and the same press arriving twice still adds only one. The count is stamped after every difference row of the day, so none is taken off twice.
- **Tidied:** the category chooser (`CategoryBox`) has the same border and padding as the boxes around it. A page's own styles never reached inside it, so it had the browser's plain grey box on Sort, Plan and the cash form.
- **Left alone:** `Work.svelte` is still one long file (about 1,350 lines). X-2 rewrites the Plan page, so splitting it is better done then.
- **Noticed, not changed (outside this plan):**
  - `FoodList.svelte` still uses the link options `data-sveltekit-noscroll` and `data-sveltekit-keepfocus`. This version of SvelteKit (3.4) no longer reads them, so the food list jumps to the top when a letter or page is picked. The fix is `data-sveltekit-reset="false"` on those links.
  - The matcher for moves between your own accounts compares amounts, not currencies: 100 out of a US-dollar pocket and 100 into an Australian account within three days would be matched as one move.
  - The "looks like a bill you already have" check takes the first bill by name when two bills have the same amount and frequency.
  - A business withdrawal moved into personal Cash shows as a plain move, not as "paid yourself".

## Pass 32: 22 Dec 2026 (after batch W-1: Money revamp, stage 1)
- **Shared, not copied:** "Budget vs actual" on the Budget tab and the new budget graph use one sum (`budgetVsActual` in `money.ts`; it was worked out inside the page). The spending and weekly graphs reuse `spendingByCategory` and `totals`.
- **Kept small:** no add-on (the bars are a 60-line part, `BarChart.svelte`), no database update, no new agent action: filing a whole shop is the one-row action run per row.
- **Safer by design:** "file all" only touches rows still waiting, so a second press or a stale screen can't overwrite something sorted since.
- **Left alone:** the Money page is one very long file (about 1,400 lines). Splitting it into one part per view is worth doing, but stage 2 will change those views, so it's better done then.
- **Noticed, not changed:** the "Set aside" step can only tell the money was moved by looking at the tax account's balance; a "Moved it" tick per payment is still wish 107. A bill's price rise badge stays for good once seen, so it isn't counted in "Check".

## Pass 31: 22 Dec 2026 (after batch V-1: bank health)
- **Shared, not copied:** Money, Today and the weekly review all get their bank lines from one function (`bankProblems` in `money.ts`), beside `feedProblem`.
- **Kept small:** no add-on, no database update, no extra request to BankSync. The health is three small fields on the list the read already saved, kept only when a bank has a problem.
- **Safer by design:** BankSync's status never leaves `bankHealthOf` as text, only as one of four codes.
- **Left alone:** if one bank's own request fails (BankSync answers 503 for it), the whole read still stops with "Bank feed stopped", as before; reading the other banks anyway would be a bigger change to the read. The "no fresh data" check only works where BankSync sends `balanceAsOf`; where it doesn't, the app says nothing instead of guessing.

## Pass 30: 22 Dec 2026 (after batch U-1: Centrelink counts toward your tax)
- **Shared, not copied:** the top-up uses the same bracket sum as invoice payments (`setAsideFor` in `money.ts`); wages and social security now come from one read (`loadBankIncome`, was `loadWages`).
- **Simpler:** `isIncomeType` now checks the one list of income types, so a new type can't be added in one place and missed in the other.
- **Fixed in passing:** the SPEC's top line still said v0.21; it now matches its change log. The one test that timed out on a slow GitHub run (`tests/m0-ask.test.ts`, nine changes and nine undos) has 60 seconds; its checks are unchanged.
- **Kept small:** no add-on; the database update is one field and two wider checks.
- **Left alone:** one percent covers the whole year. A percent per payment would be more exact if Dave ever changes it with Centrelink mid-year; not built until that happens. The older bank-only view (`incomeWithSetAside`) now feeds only the wages list.

## Pass 29: 17 Dec 2026 (after batch T-1: habit order and skip)
- **Shared, not copied:** dragging habits uses the same handle (`drag-order.ts`) and list move (`dump-sort.ts`) as the day's tasks; every screen gets your order from one place (`inOrder` in `habits.ts`).
- **Found and fixed:** on Habits, a finished save or delete closed whichever edit box was open, so tapping Edit on the next habit too soon needed a second tap. Each now closes only its own (`closeOnly`). Looked for the same pattern elsewhere: none.
- **Safer by design:** skips have their own table instead of a special kind of tick, so old code that counts ticks can't get it wrong.
- **Kept small:** no add-on; the database update adds one field and one table.
- **Left alone:** `lastSevenDays()` in `recurrence.ts` is only used by a test now (the squares use `habitHistory`); it could go in a later tidy-up.

## Pass 28: 17 Dec 2026 (after batch S-1: connect the real Google Calendar)
- **Shared, not copied:** the sync behind the screen follows the bank feed's pattern (a small POST address and "refresh if it ran"), in one part (`GoogleSync.svelte`) used by Today, Plan, This week and Scheduled.
- **Faster:** those four screens used to wait for Google when a sync was due; now they never do.
- **Fixed in passing:** "Disconnect…" was red on green and hard to read; the plain buttons in the Google section are now outlined.
- **Kept small:** no add-on; the database update is one field.
- **Left alone:** each sync replaces the whole copy of Google events rather than asking Google only for changes; simple, and fine at one person's size.
- **Noticed, not changed:** Settings → Connected accounts still lists "Bank feed (Basiq)", though the bank feed is BankSync and lives in Money.
