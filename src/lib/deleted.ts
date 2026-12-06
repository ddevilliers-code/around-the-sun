// "Recently deleted" (batch L-2, Dave 7 Dec 2026: 90 days). Pure rules, tested in tests/l2.test.ts.
// Deleting only hides an item (so it can be undone). After 90 days it can be removed for good:
// the database itself refuses anything newer (0028), and the app only does it after a checked
// backup in the last 2 days, never while paused, at most once a day, and always logged.

import { DEFAULT_TIME_ZONE, todayIn } from './days.ts';

export const KEEP_DAYS = 90;
/** A removal needs a checked backup at most this old, so everything removed is in a backup. */
export const BACKUP_FRESH_HOURS = 48;

const DAY_MS = 86_400_000;

/** Items deleted before this moment can be removed for good. */
export const purgeCutoff = (now: Date) => new Date(now.getTime() - KEEP_DAYS * DAY_MS).toISOString();

/** The local date (YYYY-MM-DD) something happened at a stored moment (stored times are UTC). */
export const localDate = (iso: string, timeZone = DEFAULT_TIME_ZONE) => todayIn(timeZone, new Date(iso));

/** The local date an item deleted at `deletedAt` is removed for good, at the earliest. */
export const goneFrom = (deletedAt: string, timeZone = DEFAULT_TIME_ZONE) => localDate(new Date(Date.parse(deletedAt) + KEEP_DAYS * DAY_MS).toISOString(), timeZone);

/** Whether the once-a-day removal may run now, and if not, why (for the log and tests). */
export function purgeAllowed(input: { paused: boolean; lastOkBackup: string | null; purgedOn: string | null; today: string; now: Date }): { ok: true } | { ok: false; why: string } {
	if (input.paused) return { ok: false, why: 'paused' };
	if (input.purgedOn === input.today) return { ok: false, why: 'already today' };
	if (!input.lastOkBackup || input.now.getTime() - Date.parse(input.lastOkBackup) > BACKUP_FRESH_HOURS * 3600_000) return { ok: false, why: 'no recent checked backup' };
	return { ok: true };
}
