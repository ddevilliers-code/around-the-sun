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
| The form-action wrapper (signed in? → do the work → message or reason) | `src/lib/server/form-action.ts` |
| Adding days, days between two dates, start of the week | `src/lib/recurrence.ts` |
| "Tue, 3 Dec" style dates | `src/lib/days.ts` (`shortDate`) |
| "3 h 20 min" style lengths | `src/lib/load-check.ts` (`duration`) |
| A work block's length in minutes or hours | `src/lib/work.ts` (`blockMinutes`, `hoursOf`) |
| Line endings and editor settings | `.gitattributes`, `.editorconfig` (LF everywhere) |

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

### Waiting for Dave's OK

1. **The restore script's row count only reads up to 1,000 rows per table.**
   - `readAllRows` in `src/lib/server/backup/restore.ts` goes through the website-style database door, which returns at most 1,000 rows at a time.
   - **The nightly backup itself is fine:** it reads the database directly, with no limit.
   - **The restore is also fine:** it puts every row back.
   - **Only the final "the test project now holds N rows" line** (and the backup test's comparison) could undercount for a table over 1,000 rows. The activity log is the most likely one to get that big.
   - **Fix:** read in pages of 1,000. This is backup code (guardrail test 6), so it waits for an OK. **Best done before the restore test.**
2. **The permission list (`safety/registry.ts`) has its own copy of the id check.** It would use the shared one; the check itself is the same. Safety code, so it waits for an OK.

### Considered, not done

- **Splitting `src/lib/server/invoices.ts`** (about 470 lines) into business details, clients, invoices, services and shifts. It's clearly sectioned already. Splitting would mostly move code around; worth doing if invoicing grows again.
- **Front-end screens** (`.svelte` files): not in this pass, which covered the back end. A later pass.

### Test speed

- **Why it's slow:** a full run is about 14 minutes because the database tests talk to the real test project over the internet, one step at a time. The backup test alone takes about 2 minutes.
- **The quick files:** 15 files don't use the database at all and finish in about 3 seconds each.
- **The old stall didn't happen this time.** On 2 Dec 2026 the whole suite ran **in one go** (`npm test`): 384 passed, 1 skipped (the live AI test, skipped on purpose), in **12 minutes**. That's faster than file by file (about 14). The earlier "stall" may have been a slow stretch with no output: the backup file alone runs for 2 minutes silently.
- **Where the time goes:** backup (116 s), Google sync (72 s), safety (54 s), habits (48 s), invoicing F-1 (44 s), AI budget (42 s), goals (41 s), plan (39 s).
- **Next speed-up, if wanted:** bundle the many small clear-out steps at the start of the slow files into fewer database calls. That's a test-only change, for a later pass.
