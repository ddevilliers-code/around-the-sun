// The load check: how full is a day?
// Free time = awake hours minus events. Days are planned to 80% of free time;
// the rest is buffer (spec). Times are "HH:MM" (or "HH:MM:SS") on that day.

export const DEFAULT_TASK_MINUTES = 30; // used when a task has no estimate; always labelled as an estimate
export const BIG_DAY = 0.65; // share of free time
export const PLAN_TO = 0.8; // share of free time

export const toMinutes = (t: string) => {
	const [h, m] = t.split(':').map(Number);
	return h * 60 + m;
};
export const hhmm = (t: string) => t.slice(0, 5);

export interface TimeSpan {
	starts: string;
	ends: string;
}

/** Awake minutes not taken by events. Overlapping events count once; time outside awake hours doesn't count. */
export function freeMinutes(wake: string, sleep: string, events: TimeSpan[]): number {
	const lo = toMinutes(wake);
	const hi = toMinutes(sleep);
	if (hi <= lo) return 0;
	const spans = events
		.map((e) => [Math.max(lo, toMinutes(e.starts)), Math.min(hi, toMinutes(e.ends))] as const)
		.filter(([a, b]) => b > a)
		.sort((x, y) => x[0] - y[0]);
	let busy = 0;
	let end = lo;
	for (const [a, b] of spans) {
		if (b <= end) continue;
		busy += b - Math.max(a, end);
		end = b;
	}
	return hi - lo - busy;
}

export type LoadLevel = 'room' | 'big' | 'over';

export interface LoadCheck {
	free: number;
	planned: number;
	/** 80% of free time: what a day is planned up to. */
	capacity: number;
	/** How many tasks had no estimate and were counted as the default (an estimate). */
	estimated: number;
	level: LoadLevel;
	/** Minutes over the 80% line (0 if not over). */
	overBy: number;
	message: string;
}

export function loadCheck(
	free: number,
	tasks: { estimate_minutes: number | null }[],
	habitMinutes: number[]
): LoadCheck {
	const estimated = tasks.filter((t) => !t.estimate_minutes).length;
	const planned =
		tasks.reduce((sum, t) => sum + (t.estimate_minutes || DEFAULT_TASK_MINUTES), 0) +
		habitMinutes.reduce((sum, m) => sum + m, 0);
	const capacity = Math.floor(free * PLAN_TO);
	const share = free > 0 ? planned / free : planned > 0 ? Infinity : 0;
	const level: LoadLevel = share > PLAN_TO ? 'over' : share > BIG_DAY ? 'big' : 'room';
	const overBy = level === 'over' ? planned - capacity : 0;
	const message =
		level === 'over'
			? `Overloaded: about ${overBy} min over. Cut something or move it back to the Dump.`
			: level === 'big'
				? 'Big day: stay focused on the frog.'
				: 'Room to breathe.';
	return { free, planned, capacity, estimated, level, overBy, message };
}

/** "2 h 15 min" style. */
export function duration(min: number): string {
	const h = Math.floor(min / 60);
	const m = Math.round(min % 60);
	return h && m ? `${h} h ${m} min` : h ? `${h} h` : `${m} min`;
}

export interface TimelineBlock {
	kind: 'event' | 'free';
	starts: string;
	ends: string;
	minutes: number;
	title?: string;
	id?: string;
}

/** The day as fixed anchors with the free gaps between them (spec: Today timeline). */
export function timeline(wake: string, sleep: string, events: (TimeSpan & { title: string; id: string })[]): TimelineBlock[] {
	const fmt = (m: number) => `${String(Math.floor(m / 60)).padStart(2, '0')}:${String(m % 60).padStart(2, '0')}`;
	const sorted = [...events].sort((a, b) => toMinutes(a.starts) - toMinutes(b.starts));
	const blocks: TimelineBlock[] = [];
	let cursor = toMinutes(wake);
	const end = toMinutes(sleep);
	for (const e of sorted) {
		const s = toMinutes(e.starts);
		const f = toMinutes(e.ends);
		if (s > cursor && cursor < end) {
			const gapEnd = Math.min(s, end);
			blocks.push({ kind: 'free', starts: fmt(cursor), ends: fmt(gapEnd), minutes: gapEnd - cursor });
		}
		blocks.push({ kind: 'event', starts: hhmm(e.starts), ends: hhmm(e.ends), minutes: f - s, title: e.title, id: e.id });
		cursor = Math.max(cursor, f);
	}
	if (cursor < end) blocks.push({ kind: 'free', starts: fmt(cursor), ends: fmt(end), minutes: end - cursor });
	return blocks;
}

/** One habit due on a day, for the load check's "Habits" line (batch L-2, Dave's 6 Dec card). */
export interface HabitTime {
	name: string;
	/** Its time allowance (Habits screen), or null if none is set. Never a made-up default. */
	minutes: number | null;
	/** Ticked that day. Still counts: the time was part of the day. */
	ticked: boolean;
}

/** Habits due on a day, in the order given (batch T-1: your own order): total time, and how many have no time set. */
export function habitTime(habits: HabitTime[]): { total: number; unset: number; items: HabitTime[] } {
	const items = [...habits];
	return {
		total: items.reduce((sum, h) => sum + (h.minutes ?? 0), 0),
		unset: items.filter((h) => !h.minutes).length,
		items
	};
}

// ---- Habit blocks (batch L-2 change, Dave 7 Dec 2026) -----------------------------------
// Habits sit in the day as three chunks (morning, midday, night) at times you set in
// Settings. A chunk lasts as long as its habits' time allowances added up, and counts like a
// timed work block: it comes out of free time. A routine with no time set is counted as
// planned time instead, so every habit is counted once.

export type HabitRoutine = 'morning' | 'midday' | 'night';
export const HABIT_BLOCK_LABEL: Record<HabitRoutine, string> = { morning: 'Morning habits', midday: 'Midday habits', night: 'Night habits' };
/** Starting values for the three times (a first guess; changed in Settings → Awake hours). */
export const HABIT_BLOCK_DEFAULTS: Record<HabitRoutine, string> = { morning: '07:00', midday: '12:30', night: '20:30' };

export interface HabitBlock extends TimeSpan {
	/** Batch P-1: a habit with its own set time is a block of its own, not part of a routine's block. */
	own?: true;
	routine: HabitRoutine;
	id: string;
	title: string;
	minutes: number;
	habits: HabitTime[];
}

const clock = (m: number) => `${String(Math.floor(m / 60)).padStart(2, '0')}:${String(m % 60).padStart(2, '0')}`;

/**
 * Batch T-1 (Dave, 17 Dec 2026): `due` comes in your own order, and a routine splits around a
 * habit with its own set time. Habits placed below the gym start once the gym is over; on a day
 * the gym isn't due (or is skipped) it isn't in the list, so the routine stays in one piece.
 */
export function habitBlocks(
	due: (HabitTime & { routine: string; at?: string | null })[],
	times: Partial<Record<HabitRoutine, string | null>>
): { blocks: HabitBlock[]; untimedMinutes: number; unset: number } {
	const blocks: HabitBlock[] = [];
	let untimedMinutes = 0;
	// Batch P-1: a habit with its own set time (the weekly shop, Sunday 15:00) is its own block.
	// With no length set it still shows, as a 15-minute mark, so the time isn't lost.
	const own = due.filter((h) => h.at);
	own.forEach((h, i) => {
		const start = toMinutes((h.at as string).slice(0, 5));
		const minutes = h.minutes ?? 15;
		const routine = (['morning', 'midday', 'night'] as string[]).includes(h.routine) ? (h.routine as HabitRoutine) : 'midday';
		blocks.push({ own: true, routine, id: `habit-own-${i}`, title: h.name, starts: clock(start), ends: clock(Math.min(start + minutes, 24 * 60 - 1)), minutes, habits: habitTime([h]).items });
	});
	for (const routine of ['morning', 'midday', 'night'] as HabitRoutine[]) {
		const at = times[routine];
		const mine = due.filter((h) => h.routine === routine);
		if (!at) {
			untimedMinutes += habitTime(mine.filter((h) => !h.at)).total;
			continue;
		}
		// The parts of the routine, split at each habit with its own time.
		const parts: { after: { name: string; end: number } | null; habits: typeof mine }[] = [{ after: null, habits: [] }];
		for (const h of mine) {
			if (h.at) parts.push({ after: { name: h.name, end: toMinutes(h.at.slice(0, 5)) + (h.minutes ?? 15) }, habits: [] });
			else parts[parts.length - 1].habits.push(h);
		}
		let from = toMinutes(at);
		parts.forEach((part, i) => {
			if (part.after) from = Math.max(from, part.after.end);
			const time = habitTime(part.habits);
			if (!time.total) return;
			const start = Math.min(from, 24 * 60 - 1);
			from = start + time.total;
			blocks.push({
				routine,
				id: `habits-${routine}${i ? `-${i}` : ''}`,
				title: `${HABIT_BLOCK_LABEL[routine]}${part.after ? ` after ${part.after.name}` : ''}`,
				starts: clock(start),
				ends: clock(Math.min(from, 24 * 60 - 1)),
				minutes: time.total,
				habits: time.items
			});
		});
	}
	blocks.sort((a, b) => toMinutes(a.starts) - toMinutes(b.starts));
	return { blocks, untimedMinutes, unset: due.filter((h) => !h.minutes).length };
}

/**
 * Batch T-1: how many minutes the night routine runs past bedtime (0 = it fits). A bedtime
 * after midnight is left alone: the day's sums stop at midnight too.
 */
export function pastBedtime(blocks: HabitBlock[], wake: string, sleep: string): number {
	const bed = toMinutes(sleep);
	if (bed <= toMinutes(wake)) return 0;
	const ends = blocks.filter((b) => !b.own && b.routine === 'night').map((b) => toMinutes(b.starts) + b.minutes);
	return ends.length ? Math.max(0, Math.max(...ends) - bed) : 0;
}

/** The three block times from a profile row ("07:00:00" → "07:00"); null = no set time. */
export const habitTimesOf = (p: { morning_habits_at?: string | null; midday_habits_at?: string | null; night_habits_at?: string | null } | null | undefined) => ({
	morning: p?.morning_habits_at?.slice(0, 5) ?? null,
	midday: p?.midday_habits_at?.slice(0, 5) ?? null,
	night: p?.night_habits_at?.slice(0, 5) ?? null
});
