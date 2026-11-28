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
