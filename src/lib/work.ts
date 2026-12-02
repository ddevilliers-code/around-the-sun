// Work blocks (batch C part 1, SPEC v0.8). Plain code, no database: which days a repeat
// falls on, how a block counts towards the day, and when a shift is the frog.
import { addDays, addMonths, daysBetween, weekday, weekStart } from './recurrence.ts';
import { duration } from './load-check.ts';

export const WORK_KINDS = [
	{ value: 'shift', label: 'Shift', hint: 'someone else’s hours' },
	{ value: 'own', label: 'My work', hint: 'self-employed' },
	{ value: 'hybrid', label: 'Hybrid', hint: 'job plus your own business' }
] as const;
export type WorkKind = (typeof WORK_KINDS)[number]['value'];
export const isWorkKind = (v: unknown): v is WorkKind => WORK_KINDS.some((k) => k.value === v);

export const WORK_REPEATS = [
	{ value: 'weekly', label: 'Every week' },
	{ value: 'fortnightly', label: 'Every second week' },
	{ value: 'monthly', label: 'Every month (same date)' }
] as const;
export type WorkRepeat = (typeof WORK_REPEATS)[number]['value'];
export const isWorkRepeat = (v: unknown): v is WorkRepeat => WORK_REPEATS.some((k) => k.value === v);

export interface Series {
	every: WorkRepeat;
	/** 1 = Monday … 7 = Sunday (weekly and fortnightly). */
	weekdays: number[] | null;
	start_day: string;
	until: string | null;
}

/**
 * The dates a repeat falls on between `from` and `to` (both included), oldest first.
 * - weekly: the chosen weekdays every week, from the start date on
 * - fortnightly: the chosen weekdays every second week, counted from the start date's week
 * - monthly: the start date's day each month; a shorter month uses its last day
 * Nothing before the start date or after the end date.
 */
export function seriesDays(s: Series, from: string, to: string): string[] {
	const lo = from > s.start_day ? from : s.start_day;
	const hi = s.until && s.until < to ? s.until : to;
	if (lo > hi) return [];
	const out: string[] = [];
	if (s.every === 'monthly') {
		for (let n = 0; ; n++) {
			const d = addMonths(s.start_day, n);
			if (d > hi) break;
			if (d >= lo) out.push(d);
		}
		return out;
	}
	const days = new Set(s.weekdays ?? []);
	const firstWeek = weekStart(s.start_day);
	for (let d = lo; d <= hi; d = addDays(d, 1)) {
		if (!days.has(weekday(d))) continue;
		if (s.every === 'fortnightly' && (daysBetween(firstWeek, weekStart(d)) / 7) % 2 !== 0) continue;
		out.push(d);
	}
	return out;
}

export interface BlockLike {
	id: string;
	kind: string;
	title: string;
	starts: string | null;
	ends: string | null;
	minutes: number | null;
	done_at?: string | null;
}

const hm = (t: string) => {
	const [h, m] = t.split(':').map(Number);
	return h * 60 + m;
};

/** How long a block is, in minutes. */
/** Minutes as hours, to the nearest hundredth (7 h 20 min → 7.33), e.g. to bill a shift. */
export const hoursOf = (minutes: number) => Math.round((minutes / 60) * 100) / 100;

export const blockMinutes = (b: BlockLike) => (b.starts && b.ends ? hm(b.ends) - hm(b.starts) : (b.minutes ?? 0));

/** Blocks with set times count like fixed events (they take time out of the free hours). */
export const timedBlocks = <B extends BlockLike>(blocks: B[]) =>
	blocks.filter((b) => b.starts && b.ends).map((b) => ({ ...b, starts: b.starts as string, ends: b.ends as string }));

/** Blocks with only a length are added to the planned time (one entry each, for the load check). */
export const lengthBlocks = (blocks: BlockLike[]) =>
	blocks.filter((b) => !(b.starts && b.ends) && !b.done_at).map((b) => ({ estimate_minutes: b.minutes ?? 0 }));

/** "Shift · 9:00–17:00" or "Work · 3 h". */
export function blockLabel(b: BlockLike): string {
	if (b.starts && b.ends) return `${b.starts.slice(0, 5)}–${b.ends.slice(0, 5)}`;
	return duration(b.minutes ?? 0);
}

/** With no frog picked, the day's first shift (not done) stands in as the frog. */
export function shiftFrog<B extends BlockLike>(blocks: B[], hasFrogTask: boolean): B | null {
	if (hasFrogTask) return null;
	const shifts = blocks.filter((b) => b.kind === 'shift' && !b.done_at);
	return shifts.sort((a, b) => (a.starts ?? '99').localeCompare(b.starts ?? '99'))[0] ?? null;
}
