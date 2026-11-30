// Habit tick levels (batch B, SPEC v0.8): one tap box that fills in thirds.
//   1 tap = red ⅓ (bare minimum) · 2 = orange ⅔ (good) · 3 = green full (fully done) · 4 = empty again.
// Plain code, no database. The database already stores the level as rating 1–3.
import { addDays, habitScheduledOn, type HabitSchedule } from './recurrence.ts';

export const LEVELS = [
	{ value: 1, label: 'Bare minimum', tone: 'low' },
	{ value: 2, label: 'Good', tone: 'mid' },
	{ value: 3, label: 'Fully done', tone: 'full' }
] as const;

export type Level = 1 | 2 | 3;

/** The next tap: empty → 1 → 2 → 3 → empty. */
export function nextLevel(rating: number | null | undefined): Level | null {
	if (rating === 1) return 2;
	if (rating === 2) return 3;
	if (rating === 3) return null;
	return 1;
}

export const levelLabel = (rating: number | null | undefined) =>
	LEVELS.find((l) => l.value === rating)?.label ?? 'Not done';

export type HistoryState = 'done' | 'missed' | 'not-due' | 'today' | 'before';

/**
 * One cell per day for the history grid (oldest first), ending today.
 * "before" = before the habit existed. For "times a week" habits an empty day isn't
 * a miss (any day of the week counts), so it shows as not due.
 */
export function habitHistory(
	h: HabitSchedule,
	ticks: { day: string; rating: number }[],
	today: string,
	since: string,
	days = 28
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
					: day === today
						? 'today'
						: h.repeat_kind === 'times_per_week' || !habitScheduledOn(h, day)
							? 'not-due'
							: 'missed';
		return { day, state, rating };
	});
}
