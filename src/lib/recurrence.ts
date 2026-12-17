// The "how often" engine, shared by repeating tasks and habits.
// Dates are plain calendar days written YYYY-MM-DD (no times, no time zones).
// Days of the week use 1 = Monday … 7 = Sunday, and weeks run Monday to Sunday.

export type TaskRepeat = 'daily' | 'weekly' | 'fortnightly' | 'monthly' | 'quarterly' | 'yearly' | 'days' | 'every';
export type HabitRepeat = 'daily' | 'times_per_week' | 'days' | 'monthly';

export const TASK_REPEATS: { value: TaskRepeat; label: string }[] = [
	{ value: 'daily', label: 'Daily' },
	{ value: 'weekly', label: 'Weekly' },
	{ value: 'fortnightly', label: 'Fortnightly' },
	{ value: 'monthly', label: 'Monthly' },
	{ value: 'quarterly', label: 'Quarterly' },
	{ value: 'yearly', label: 'Yearly' },
	{ value: 'days', label: 'Specific days' },
	{ value: 'every', label: 'Custom…' }
];

/**
 * A custom repeat (batch I-0): every N days, weeks or months. `afterDone` = the next one
 * is due N after the day you tick it (Dave's prescription: every 47 days after I tick it);
 * otherwise it's a fixed schedule counted from the start date.
 */
export type RepeatUnit = 'day' | 'week' | 'month';
export interface CustomRepeat {
	every: number;
	unit: RepeatUnit;
	afterDone: boolean;
}
export const REPEAT_UNITS: { value: RepeatUnit; label: string; max: number }[] = [
	{ value: 'day', label: 'days', max: 365 },
	{ value: 'week', label: 'weeks', max: 52 },
	{ value: 'month', label: 'months', max: 24 }
];
export const isRepeatUnit = (v: unknown): v is RepeatUnit => REPEAT_UNITS.some((u) => u.value === v);

/** A task row's custom repeat, or null when it hasn't got one. */
export function customOf(t: { repeat_every?: number | null; repeat_unit?: string | null; repeat_after_done?: boolean | null }): CustomRepeat | null {
	if (!t.repeat_every || !isRepeatUnit(t.repeat_unit)) return null;
	return { every: t.repeat_every, unit: t.repeat_unit, afterDone: t.repeat_after_done ?? true };
}

export const WEEKDAYS = [
	{ value: 1, short: 'Mon' },
	{ value: 2, short: 'Tue' },
	{ value: 3, short: 'Wed' },
	{ value: 4, short: 'Thu' },
	{ value: 5, short: 'Fri' },
	{ value: 6, short: 'Sat' },
	{ value: 7, short: 'Sun' }
];

export const isTaskRepeat = (v: unknown): v is TaskRepeat => TASK_REPEATS.some((r) => r.value === v);

/** The Repeats wheel's choices: "Doesn't repeat" first, then every kind. */
export const TASK_REPEAT_CHOICES: { value: string; label: string }[] = [{ value: '', label: 'Doesn’t repeat' }, ...TASK_REPEATS];

// ---- plain date helpers ------------------------------------------------------

const toUtc = (d: string) => {
	const [y, m, day] = d.split('-').map(Number);
	return Date.UTC(y, m - 1, day);
};
const fromUtc = (ms: number) => new Date(ms).toISOString().slice(0, 10);

export const addDays = (d: string, n: number) => fromUtc(toUtc(d) + n * 86_400_000);
export const daysBetween = (from: string, to: string) => Math.round((toUtc(to) - toUtc(from)) / 86_400_000);
/** 1 = Monday … 7 = Sunday */
export const weekday = (d: string) => ((new Date(toUtc(d)).getUTCDay() + 6) % 7) + 1;
/** The Monday of the week the date is in. */
export const weekStart = (d: string) => addDays(d, 1 - weekday(d));

const daysInMonth = (y: number, m0: number) => new Date(Date.UTC(y, m0 + 1, 0)).getUTCDate();

/** Same day of the month, n months later. If that month is shorter, its last day. */
export function addMonths(d: string, n: number): string {
	const [y, m, day] = d.split('-').map(Number);
	const total = y * 12 + (m - 1) + n;
	const ty = Math.floor(total / 12);
	const tm = total % 12;
	const td = Math.min(day, daysInMonth(ty, tm));
	return `${String(ty).padStart(4, '0')}-${String(tm + 1).padStart(2, '0')}-${String(td).padStart(2, '0')}`;
}

const monthsBetween = (from: string, to: string) => {
	const [fy, fm] = from.split('-').map(Number);
	const [ty, tm] = to.split('-').map(Number);
	return (ty - fy) * 12 + (tm - fm);
};

/** Days in one day or week (months aren't a fixed number of days). */
const daysIn = (unit: 'day' | 'week') => (unit === 'week' ? 7 : 1);

/** `n` days, weeks or months on from `d`. */
const stepFrom = (d: string, n: number, unit: RepeatUnit) => (unit === 'month' ? addMonths(d, n) : addDays(d, n * daysIn(unit)));

/** The first date on a fixed custom schedule (anchor, anchor + N, anchor + 2N…) after `after`. */
function nextOnSchedule(c: CustomRepeat, anchor: string, after: string): string {
	const elapsed = c.unit === 'month' ? monthsBetween(anchor, after) : Math.floor(daysBetween(anchor, after) / daysIn(c.unit));
	let k = Math.max(1, Math.floor(elapsed / c.every));
	let d = stepFrom(anchor, k * c.every, c.unit);
	while (d <= after) d = stepFrom(anchor, ++k * c.every, c.unit);
	return d;
}

// ---- repeating tasks ---------------------------------------------------------

/** Does a repeating task, counted from `anchor`, fall on `date`? */
export function taskRepeatsOn(kind: TaskRepeat, anchor: string, date: string, days: number[] = [], custom: CustomRepeat | null = null): boolean {
	if (date < anchor) return false;
	const gap = daysBetween(anchor, date);
	switch (kind) {
		case 'every': {
			if (!custom) return false;
			if (custom.unit !== 'month') return gap % (custom.every * daysIn(custom.unit)) === 0;
			const m = monthsBetween(anchor, date);
			return m % custom.every === 0 && addMonths(anchor, m) === date;
		}
		case 'daily':
			return true;
		case 'weekly':
			return gap % 7 === 0;
		case 'fortnightly':
			return gap % 14 === 0;
		case 'days':
			return days.includes(weekday(date));
		case 'monthly':
		case 'quarterly':
		case 'yearly': {
			const step = kind === 'monthly' ? 1 : kind === 'quarterly' ? 3 : 12;
			const m = monthsBetween(anchor, date);
			return m % step === 0 && addMonths(anchor, m) === date;
		}
	}
}

/**
 * The next date a repeating task is due, strictly after both its current due
 * date and today. So ticking late never creates copies in the past, and ticking
 * early moves on to the next one after the due date.
 * `anchor` is the date the repeat started. Every copy keeps it, so "monthly on
 * the 31st" stays on the 31st (and doesn't slide to the 30th after November).
 * A custom "after I tick it" repeat is due N after today (the day it's ticked), but never
 * on or before the copy you just ticked (so ticking very early moves it to the next day).
 */
export function nextTaskDate(
	kind: TaskRepeat,
	anchor: string,
	due: string,
	today: string,
	days: number[] = [],
	custom: CustomRepeat | null = null
): string | null {
	if (kind === 'days' && days.length === 0) return null;
	if (kind === 'every') {
		if (!custom) return null;
		if (custom.afterDone) return [stepFrom(today, custom.every, custom.unit), addDays(due, 1)].sort()[1];
		return nextOnSchedule(custom, anchor, [anchor, due, today].sort()[2]);
	}
	const after = [anchor, due, today].sort()[2];
	let d = addDays(after, 1);
	for (let i = 0; i < 800; i++, d = addDays(d, 1)) {
		if (taskRepeatsOn(kind, anchor, d, days)) return d;
	}
	return null;
}

/**
 * The coming dates of a repeating task after its current due date, between `from`
 * and `to` (both included), at most `max`. For showing on the calendar only: they
 * aren't stored; ticking the real task makes the next real copy (batch D-2).
 * For a custom "after I tick it" repeat they're a guess: as if each one is ticked on
 * the day it's due.
 */
export function repeatDates(
	kind: TaskRepeat,
	anchor: string,
	due: string,
	from: string,
	to: string,
	days: number[] = [],
	max = 60,
	custom: CustomRepeat | null = null
): string[] {
	if (kind === 'days' && days.length === 0) return [];
	const out: string[] = [];
	if (kind === 'every') {
		if (!custom) return [];
		const start = custom.afterDone ? due : anchor;
		for (let k = 1, d = stepFrom(start, custom.every, custom.unit); d <= to && out.length < max; d = stepFrom(start, ++k * custom.every, custom.unit)) {
			if (d > due && d >= from) out.push(d);
		}
		return out;
	}
	const start = addDays(due, 1) > from ? addDays(due, 1) : from;
	for (let d = start; d <= to && out.length < max; d = addDays(d, 1)) {
		if (taskRepeatsOn(kind, anchor, d, days)) out.push(d);
	}
	return out;
}

export function repeatLabel(kind: string | null, days: number[] | null = [], custom: CustomRepeat | null = null): string | null {
	if (!kind) return null;
	if (kind === 'every') {
		if (!custom) return 'custom';
		const unit = REPEAT_UNITS.find((u) => u.value === custom.unit)?.label ?? 'days';
		const how = custom.every === 1 ? `every ${unit.slice(0, -1)}` : `every ${custom.every} ${unit}`;
		return custom.afterDone ? `${how}, after done` : how;
	}
	if (kind === 'days') {
		const names = WEEKDAYS.filter((w) => (days ?? []).includes(w.value)).map((w) => w.short);
		return names.length ? names.join('/') : 'specific days';
	}
	return TASK_REPEATS.find((r) => r.value === kind)?.label.toLowerCase() ?? null;
}

// ---- habits --------------------------------------------------------------------

export interface HabitSchedule {
	repeat_kind: HabitRepeat;
	repeat_days: number[] | null;
	times_per_week: number | null;
	/** Monthly habits (batch P-1): the day of the month; 29 to 31 mean the last day of a shorter month. */
	month_day?: number | null;
	/** A set time of day, "15:00" (batch P-1); empty = with its routine. */
	at_time?: string | null;
}

/** Full day names, Monday first (index 0 = Monday). */
export const WEEKDAY_NAMES = ['Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday', 'Sunday'] as const;

/** The day a monthly habit falls on in the month of `date` (the 31st → the 30th or 28th in a shorter month). */
export function monthDayIn(date: string, monthDay: number): number {
	const [y, m] = date.split('-').map(Number);
	return Math.min(monthDay, new Date(Date.UTC(y, m, 0)).getUTCDate());
}

/** Is the habit scheduled on this date, ignoring how many times it's been done? */
export function habitScheduledOn(h: HabitSchedule, date: string): boolean {
	if (h.repeat_kind === 'days') return (h.repeat_days ?? []).includes(weekday(date));
	if (h.repeat_kind === 'monthly') return Number(date.slice(8, 10)) === monthDayIn(date, h.month_day ?? 1);
	return true; // daily, and times-a-week (any day until the week's target is met)
}

/**
 * Should the habit show on this day?
 * `tickedDays` = the days it was ticked this week (Mon–Sun).
 * A times-a-week habit stops showing once the week's target is met (but still
 * shows on a day it was ticked, so it can be unticked).
 */
export function habitDueOn(h: HabitSchedule, date: string, tickedDays: string[]): boolean {
	if (tickedDays.includes(date)) return true;
	if (h.repeat_kind === 'times_per_week') {
		const ws = weekStart(date);
		const thisWeek = tickedDays.filter((d) => d >= ws && d <= addDays(ws, 6)).length;
		return thisWeek < (h.times_per_week ?? 1);
	}
	return habitScheduledOn(h, date);
}

export function habitScheduleLabel(h: HabitSchedule): string {
	const at = h.at_time ? `, ${h.at_time.slice(0, 5)}` : '';
	if (h.repeat_kind === 'daily') return `Daily${at}`;
	if (h.repeat_kind === 'days') {
		const days = h.repeat_days ?? [];
		if (days.length === 1) return `Weekly on ${WEEKDAY_NAMES[days[0] - 1] ?? 'its day'}${at}`;
		return `${repeatLabel('days', days) ?? 'Specific days'}${at}`;
	}
	if (h.repeat_kind === 'monthly') {
		const d = h.month_day ?? 1;
		return `Monthly on ${d > 28 ? `day ${d} (or the last day)` : `day ${d}`}${at}`;
	}
	const n = h.times_per_week ?? 1;
	return `${n === 1 ? 'Once a week' : `${n} times a week`}${at}`;
}

/**
 * Consistency over the last 4 weeks up to `today`.
 * Daily / specific days: days done ÷ days it was due (today only counts once done).
 * Times a week: weeks the target was met ÷ weeks (this week only counts once met).
 * Nothing before `since` (when the habit was added) counts.
 * Batch T-1: a skipped day is left out, as if the habit wasn't due. For "times a week", a week
 * with a skip in it that missed its target is left out. A day that's ticked always counts as done.
 * Returns null when there's nothing to measure yet.
 */
export function consistency(h: HabitSchedule, ticked: string[], today: string, since: string, skipped: string[] = []): number | null {
	const start = [addDays(today, -27), since].sort()[1];
	const set = new Set(ticked);
	const skips = new Set(skipped);
	let due = 0;
	let done = 0;

	if (h.repeat_kind === 'times_per_week') {
		const target = h.times_per_week ?? 1;
		for (let ws = weekStart(start); ws <= today; ws = addDays(ws, 7)) {
			const count = ticked.filter((d) => d >= ws && d <= addDays(ws, 6) && d >= start).length;
			const finished = addDays(ws, 6) < today;
			if (count >= target) {
				due++;
				done++;
			} else if (finished && !skipped.some((d) => d >= ws && d <= addDays(ws, 6))) due++;
		}
	} else {
		for (let d = start; d <= today; d = addDays(d, 1)) {
			if (!habitScheduledOn(h, d)) continue;
			if (set.has(d)) {
				due++;
				done++;
			} else if (d < today && !skips.has(d)) due++;
		}
	}
	return due === 0 ? null : Math.round((done / due) * 100);
}

/** The last 7 days, oldest first: done, missed, or not due. */
export function lastSevenDays(h: HabitSchedule, ticked: string[], today: string, since: string) {
	const set = new Set(ticked);
	return Array.from({ length: 7 }, (_, i) => {
		const d = addDays(today, i - 6);
		const state: 'done' | 'missed' | 'not-due' | 'today' = set.has(d)
			? 'done'
			: d === today
				? 'today'
				: d < since || !habitScheduledOn(h, d) || h.repeat_kind === 'times_per_week'
					? 'not-due'
					: 'missed';
		return { day: d, state };
	});
}
