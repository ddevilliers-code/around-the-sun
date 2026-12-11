// Everything the Today and Habits screens can do with habits.
// The person's own manual edits; row-level security limits them to their own habits.
import type { SupabaseClient } from '@supabase/supabase-js';
import { findLibraryHabit, isRoutine, ownHabitFor, ROUTINES } from '../habit-library.ts';
import { addDays, habitDueOn, habitScheduledOn, weekday, weekStart, type HabitRepeat } from '../recurrence.ts';
import { todayFor, updateTask } from './tasks.ts';
import type { Tracker } from './load.ts';
import { UUID } from '../checks.ts';
import { shortDate } from '../days.ts';
import { no, ok, type Result } from './result.ts';

export interface Habit {
	id: string;
	name: string;
	category_id: string;
	routine: 'morning' | 'midday' | 'night';
	repeat_kind: HabitRepeat;
	repeat_days: number[] | null;
	times_per_week: number | null;
	allowance_minutes: number | null;
	/** A set time of day ("15:00:00"), or null = with its routine (batch P-1). */
	at_time: string | null;
	/** The day of the month, for a monthly habit (batch P-1). */
	month_day: number | null;
	goal_id: string | null;
	active: boolean;
	library_key: string | null;
	created_at: string;
}

export const HABIT_COLUMNS =
	'id, name, category_id, routine, repeat_kind, repeat_days, times_per_week, allowance_minutes, at_time, month_day, goal_id, active, library_key, created_at';

/** Ticks from the start of the earliest week we need, up to today. */
export async function loadTicks(supabase: SupabaseClient, from: string, to: string, track?: Tracker) {
	const { data, error } = await supabase
		.from('habit_ticks')
		.select('habit_id, day, rating')
		.gte('day', from)
		.lte('day', to);
	if (track) return track.rows({ data, error }, 'habit ticks');
	return data ?? [];
}

/** Window used by Today: this week (Mon–today). */
export const thisWeek = (today: string) => [weekStart(today), today] as const;

// ---- ticking -------------------------------------------------------------------
// Ticks succeed quietly (no green note): the button itself shows the change.

export async function tickHabit(supabase: SupabaseClient, habitId: string, rawRating: unknown): Promise<Result> {
	const rating = Number(rawRating);
	if (!UUID.test(habitId) || ![1, 2, 3].includes(rating)) return no('Could not tick that.');
	const day = await todayFor(supabase);

	// Already ticked today? Change the rating. Otherwise add a tick.
	const changed = await supabase
		.from('habit_ticks')
		.update({ rating })
		.eq('habit_id', habitId)
		.eq('day', day)
		.select('id');
	if (changed.error) return no('Could not tick that.');
	if ((changed.data ?? []).length === 1) return ok('');

	const { error } = await supabase.from('habit_ticks').insert({ habit_id: habitId, day, rating });
	return error ? no('Could not tick that.') : ok('');
}

export async function untickHabit(supabase: SupabaseClient, habitId: string): Promise<Result> {
	if (!UUID.test(habitId)) return no('Could not untick that.');
	const day = await todayFor(supabase);
	const { data, error } = await supabase
		.from('habit_ticks')
		.delete()
		.eq('habit_id', habitId)
		.eq('day', day)
		.select('id');
	return error || (data ?? []).length !== 1 ? no('Could not untick that.') : ok('');
}

// ---- managing habits -------------------------------------------------------------

interface HabitFields {
	name?: unknown;
	category_id?: unknown;
	routine?: unknown;
	repeat_kind?: unknown;
	repeat_days?: unknown[];
	times_per_week?: unknown;
	allowance_minutes?: unknown;
	goal_id?: unknown;
	/** Batch P-1: "weekly" sends one day; "monthly" a day of the month; a set time is optional. */
	week_day?: unknown;
	month_day?: unknown;
	at_time?: unknown;
}

/** Checks and tidies form fields. Returns an error message or the clean values. */
export function cleanHabitFields(f: HabitFields): { error: string } | { values: Record<string, unknown> } {
	const name = String(f.name ?? '').trim().replace(/\s+/g, ' ');
	if (name.length < 1 || name.length > 60) return { error: 'A habit needs a name (up to 60 characters).' };
	const category_id = String(f.category_id ?? '');
	if (!UUID.test(category_id)) return { error: 'Pick a category.' };
	if (!isRoutine(f.routine)) return { error: 'Pick morning, midday or night.' };

	const values: Record<string, unknown> = { name, category_id, routine: f.routine };

	// "How often": daily, specific days, or a number of times a week (1 = weekly).
	const kind = String(f.repeat_kind ?? 'daily');
	values.month_day = null;
	if (kind === 'daily') {
		Object.assign(values, { repeat_kind: 'daily', repeat_days: null, times_per_week: null });
	} else if (kind === 'weekly') {
		// Weekly on one day is "specific days" with a single day (batch P-1).
		const d = Number(f.week_day);
		if (!Number.isInteger(d) || d < 1 || d > 7) return { error: 'Pick the day of the week.' };
		Object.assign(values, { repeat_kind: 'days', repeat_days: [d], times_per_week: null });
	} else if (kind === 'monthly') {
		const d = Number(f.month_day);
		if (!Number.isInteger(d) || d < 1 || d > 31) return { error: 'The day of the month must be 1 to 31.' };
		Object.assign(values, { repeat_kind: 'monthly', repeat_days: null, times_per_week: null, month_day: d });
	} else if (kind === 'days') {
		const days = [...new Set((f.repeat_days ?? []).map(Number))].filter((d) => d >= 1 && d <= 7).sort();
		if (days.length === 0) return { error: 'Pick at least one day.' };
		Object.assign(values, { repeat_kind: 'days', repeat_days: days, times_per_week: null });
	} else if (kind === 'times_per_week') {
		const n = Number(f.times_per_week);
		if (!Number.isInteger(n) || n < 1 || n > 6) return { error: 'Times a week must be 1 to 6.' };
		Object.assign(values, { repeat_kind: 'times_per_week', repeat_days: null, times_per_week: n });
	} else {
		return { error: 'Pick how often.' };
	}

	if (f.goal_id !== undefined) {
		const g = String(f.goal_id ?? '');
		if (g && !UUID.test(g)) return { error: 'Pick one of your goals.' };
		values.goal_id = g || null;
	}

	const raw = String(f.allowance_minutes ?? '').trim();
	if (raw) {
		const m = Number(raw);
		if (!Number.isInteger(m) || m < 1 || m > 600) return { error: 'Time allowance must be 1 to 600 minutes.' };
		values.allowance_minutes = m;
	} else {
		values.allowance_minutes = null;
	}

	// A set time of day (optional). Left alone when the form doesn't send the field.
	if (f.at_time !== undefined) {
		const at = String(f.at_time ?? '').trim();
		if (at && !/^([01]\d|2[0-3]):[0-5]\d(:[0-5]\d)?$/.test(at)) return { error: 'The time must look like 15:00.' };
		values.at_time = at ? at.slice(0, 5) : null;
	}
	return { values };
}

export async function addHabit(supabase: SupabaseClient, f: HabitFields): Promise<Result> {
	const clean = cleanHabitFields(f);
	if ('error' in clean) return no(clean.error);
	const { error } = await supabase.from('habits').insert(clean.values);
	return error ? no('Could not add it. Is that one of your categories?') : ok(`Added “${clean.values.name}”.`);
}

export async function updateHabit(supabase: SupabaseClient, id: string, f: HabitFields): Promise<Result> {
	if (!UUID.test(id)) return no('Habit not found.');
	const clean = cleanHabitFields(f);
	if ('error' in clean) return no(clean.error);
	const { data, error } = await supabase.from('habits').update(clean.values).eq('id', id).select('id');
	if (error) return no('Could not save. Is that one of your categories?');
	return (data ?? []).length === 1 ? ok('Saved.') : no('Habit not found.');
}

export async function setHabitActive(supabase: SupabaseClient, id: string, active: boolean): Promise<Result> {
	if (!UUID.test(id)) return no('Habit not found.');
	const { data } = await supabase.from('habits').update({ active }).eq('id', id).select('name');
	if (!data || data.length !== 1) return no('Habit not found.');
	return ok(active ? `“${data[0].name}” is back on.` : `“${data[0].name}” is off. Its history is kept.`);
}

/**
 * Switches a starter-library habit on (adding it the first time) or off.
 * If you already made the same habit yourself (e.g. your own "Workout"), that one is
 * switched on or off instead, so you never end up with two (batch I-0).
 */
export async function setLibraryHabit(supabase: SupabaseClient, key: string, on: boolean): Promise<Result> {
	const item = findLibraryHabit(key);
	if (!item) return no('Not in the starter list.');

	const existing = await supabase.from('habits').select('id').eq('library_key', key).maybeSingle();
	if (existing.data) return setHabitActive(supabase, existing.data.id, on);
	const mine = await supabase.from('habits').select('id, name, routine, library_key, active').is('library_key', null);
	const own = ownHabitFor(item, mine.data ?? []);
	if (own) return setHabitActive(supabase, own.id, on);
	if (!on) return ok('Already off.');

	const cat = await supabase.from('categories').select('id').eq('name', item.category).maybeSingle();
	if (!cat.data) return no(`You don’t have a “${item.category}” category.`);
	const { error } = await supabase.from('habits').insert({
		name: item.name,
		category_id: cat.data.id,
		routine: item.routine,
		...(item.days?.length ? { repeat_kind: 'days', repeat_days: item.days } : { repeat_kind: 'daily' }),
		allowance_minutes: item.allowance,
		...(item.at ? { at_time: item.at } : {}),
		library_key: item.key
	});
	return error ? no('Could not switch it on.') : ok(`“${item.name}” is on.`);
}

/**
 * Deletes one of your habits for good, with its ticks and timed runs (batch B).
 * The screen asks twice; the habit's name is sent back with the "Yes, delete" as a
 * second check, so a stray click on another row can't delete the wrong habit.
 * Row-level security: only your own habits can be deleted.
 */
export async function deleteHabit(supabase: SupabaseClient, id: string, confirmName: unknown): Promise<Result> {
	if (!UUID.test(id)) return no('Habit not found.');
	const { data: h } = await supabase.from('habits').select('name').eq('id', id).maybeSingle();
	if (!h) return no('Habit not found.');
	if (String(confirmName ?? '') !== h.name) return no('Not deleted: please confirm the habit’s name.');
	const { data, error } = await supabase.from('habits').delete().eq('id', id).select('id');
	if (error || (data ?? []).length !== 1) return no('Could not delete that habit.');
	return ok(`“${h.name}” deleted, with its history.`);
}

/** Habits due on `day`, grouped into morning / midday / night (Today and the nightly review). */
export function dueRoutines(list: Habit[], ticks: { habit_id: string; day: string; rating: number }[], day: string) {
	const ws = weekStart(day);
	const weekTicks = ticks.filter((t) => t.day >= ws && t.day <= day);
	const due = list
		.map((h) => {
			const mine = weekTicks.filter((t) => t.habit_id === h.id);
			return {
				habit: h,
				rating: mine.find((t) => t.day === day)?.rating ?? null,
				due: habitDueOn(h, day, mine.map((t) => t.day))
			};
		})
		.filter((x) => x.due);
	return ROUTINES.map((r) => ({
		...r,
		habits: due.filter((x) => x.habit.routine === r.value).map(({ habit, rating }) => ({ habit, rating }))
	})).filter((r) => r.habits.length > 0);
}

/**
 * "Make this a habit" (batch D-1): turns one of your tasks into a habit, only when you
 * press "Create habit". The habit gets the task's name and category (or Admin), the
 * routine and days you picked, and its time allowance; the task then leaves the Dump
 * with the usual Undo. Row-level security: only your own tasks.
 */
export async function habitFromTask(supabase: SupabaseClient, taskId: string, f: HabitFields): Promise<Result> {
	if (!UUID.test(taskId)) return no('Task not found.');
	const { data: t } = await supabase.from('tasks').select('id, title, category_id').eq('id', taskId).is('deleted_at', null).maybeSingle();
	if (!t) return no('Task not found.');
	let category_id = t.category_id as string | null;
	if (!category_id) category_id = ((await supabase.from('categories').select('id').eq('name', 'Admin').maybeSingle()).data?.id as string | undefined) ?? null;
	const clean = cleanHabitFields({ ...f, name: String(t.title).slice(0, 60), category_id });
	if ('error' in clean) return no(clean.error);
	const { error } = await supabase.from('habits').insert(clean.values);
	if (error) return no('Could not make the habit.');
	const gone = await supabase.from('tasks').update({ deleted_at: new Date().toISOString() }).eq('id', taskId).is('deleted_at', null).select('id');
	if (!gone.data?.length) return no('The habit was made, but the task could not be removed.');
	return { ok: true, message: `“${clean.values.name}” is now a habit. The task left the Dump.`, undo: { kind: 'delete', id: taskId } };
}

/**
 * Batch L-2 (Dave, 7 Dec 2026: the workout is bigger, it should be a repeating task, not a
 * habit). Your tap: makes a repeating task with the habit's name, area, days and time, then
 * switches the habit off (not deleted, so its history stays). Row-level security: your own.
 * Daily → every day; specific days → the same days; monthly → monthly from its next day;
 * N times a week → once a week (change it on the task if you like).
 */
export async function taskFromHabit(supabase: SupabaseClient, habitId: string): Promise<Result> {
	if (!UUID.test(habitId)) return no('Habit not found.');
	const { data: h } = await supabase.from('habits').select(HABIT_COLUMNS).eq('id', habitId).eq('active', true).maybeSingle<Habit>();
	if (!h) return no('Habit not found (or it is already off).');
	const today = await todayFor(supabase);
	const kind = h.repeat_kind === 'daily' ? 'daily' : h.repeat_kind === 'days' ? 'days' : h.repeat_kind === 'monthly' ? 'monthly' : 'weekly';
	const days = kind === 'days' ? (h.repeat_days ?? []) : [];
	// First due date: today, or the next of its days.
	let due = today;
	if (kind === 'days') for (let i = 0; i < 7 && !days.includes(weekday(due)); i++) due = addDays(due, 1);
	if (kind === 'monthly') for (let i = 0; i < 31 && !habitScheduledOn(h, due); i++) due = addDays(due, 1);
	const ins = await supabase.from('tasks').insert({ title: h.name, category_id: h.category_id, rank: 'important', estimate_minutes: h.allowance_minutes }).select('id').single();
	if (ins.error || !ins.data) return no('Could not make the task.');
	const set = await updateTask(supabase, ins.data.id, { due_date: due, repeat_kind: kind, repeat_days: days });
	if (!set.ok) {
		await supabase.from('tasks').update({ deleted_at: new Date().toISOString() }).eq('id', ins.data.id);
		return no('Could not set it to repeat, so nothing changed.');
	}
	const off = await supabase.from('habits').update({ active: false }).eq('id', habitId).select('id');
	if (!off.data?.length) return no('The task was made, but the habit could not be switched off. Switch it off on this screen.');
	return ok(`“${h.name}” is now a repeating task (first one ${shortDate(due)}). The habit is off; its history is kept.`);
}
