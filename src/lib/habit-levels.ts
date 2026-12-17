// Habits are done or not done (Dave, 30 Nov 2026: part-done levels complicated things).
// One tap fills the box in the app's accent colour, another tap empties it.
// Plain code, no database. Ticks still store a rating (1–3) from before; any rating = done.
import { addDays, habitScheduledOn, type HabitSchedule } from './recurrence.ts';

/** What a new tick saves (ratings stay in the database; any of 1–3 means done). */
export const DONE_RATING = 3;

/** The next tap: not done → done → not done. */
export const toggleDone = (rating: number | null | undefined): number | null => (rating ? null : DONE_RATING);

export const doneLabel = (rating: number | null | undefined) => (rating ? 'Done' : 'Not done');

export type HistoryState = 'done' | 'skipped' | 'missed' | 'not-due' | 'today' | 'before';

/**
 * One cell per day for the history grid (oldest first), ending today.
 * "before" = before the habit existed. For "times a week" habits an empty day isn't
 * a miss (any day of the week counts), so it shows as not due.
 * Batch T-1: "skipped" is a day you chose to skip; a tick on the same day wins.
 */
export function habitHistory(
	h: HabitSchedule,
	ticks: { day: string; rating: number }[],
	today: string,
	since: string,
	days = 28,
	skipped: string[] = []
): { day: string; state: HistoryState; rating: number | null }[] {
	const byDay = new Map(ticks.map((t) => [t.day, t.rating]));
	return Array.from({ length: days }, (_, i) => {
		const day = addDays(today, i - (days - 1));
		const rating = byDay.get(day) ?? null;
		const state: HistoryState =
			rating !== null
				? 'done'
				: day < since
					? 'before'
					: skipped.includes(day)
						? 'skipped'
						: day === today
							? 'today'
							: h.repeat_kind === 'times_per_week' || !habitScheduledOn(h, day)
								? 'not-due'
								: 'missed';
		return { day, state, rating };
	});
}
