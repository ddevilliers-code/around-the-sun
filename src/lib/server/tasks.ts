// Everything the Dump and Today screens can do to a task.
// These are the person's own manual edits (not an AI helper), so they don't go
// through the agent gate. Row-level security still limits them to their own tasks.
import type { SupabaseClient } from '@supabase/supabase-js';
import { DEFAULT_DAY_END, DEFAULT_TIME_ZONE, shortDate, todayIn } from '../days.ts';
import { isRank } from '../ranking.ts';
import { addDays, weekStart, customOf, isRepeatUnit, isTaskRepeat, nextTaskDate, repeatDates, REPEAT_UNITS, type TaskRepeat } from '../recurrence.ts';
import { RANKS } from '../ranking.ts';
import { isEnergy } from '../focus-helpers.ts';
import { stopIfTiming } from './timers.ts';
import type { Tracker } from './load.ts';
import { DATE, UUID } from '../checks.ts';
import { no, ok, type Result } from './result.ts';

export interface Task {
	id: string;
	title: string;
	category_id: string | null;
	rank: string | null;
	due_date: string | null;
	planned_for: string | null;
	is_frog: boolean;
	is_little_frog: boolean;
	done_at: string | null;
	created_at: string;
	repeat_kind: TaskRepeat | null;
	repeat_days: number[] | null;
	repeat_anchor: string | null;
	/** A custom repeat (batch I-0): every N days/weeks/months, after the tick or on a fixed schedule. */
	repeat_every: number | null;
	repeat_unit: string | null;
	repeat_after_done: boolean | null;
	estimate_minutes: number | null;
	goal_id: string | null;
	quantity: number | null;
	ai_estimate_minutes: number | null;
	ai_suggestion: AiSuggestion | null;
	source: 'voice' | 'paste' | null;
	/** Your drag order on the day (empty = by rank). */
	day_order: number | null;
	/** The work block it's tucked into, if any (batch C). */
	block_id: string | null;
	/** Batch L-1: low or high energy (empty = not tagged). */
	energy: 'low' | 'high' | null;
	/** Batch L-1: who it's waiting on ("" = not waiting). Off Today until cleared. */
	waiting_on: string;
	/** Batch L-1: parked in Someday, out of the way. */
	someday: boolean;
	/** Batch L-1: a repeat shows on Today this many days before it's due (0 = on the day). */
	show_early_days: number;
	/** Batch L-1: when you last answered "Keep" to "Still want this?". */
	kept_at: string | null;
	/** Batch O-3: the Monday of the week you picked it for (empty = not picked). */
	sprint_week: string | null;
	/** Batch O-3: 'committed' (on This week) or 'doing' (pulled onto Today from the week board). */
	sprint_state: 'committed' | 'doing' | null;
}

/** What the AI suggested for a dumped item: shown pre-picked in To sort, never applied without you. */
export interface AiSuggestion {
	category_id: string | null;
	rank: string | null;
	due_date: string | null;
	quantity: number | null;
	question: string | null;
	flags: string[];
}

export const TASK_COLUMNS =
	'id, title, category_id, rank, due_date, planned_for, is_frog, is_little_frog, done_at, created_at, repeat_kind, repeat_days, repeat_anchor, repeat_every, repeat_unit, repeat_after_done, estimate_minutes, goal_id, quantity, ai_estimate_minutes, ai_suggestion, source, day_order, block_id, energy, waiting_on, someday, show_early_days, kept_at, sprint_week, sprint_state';

export function cleanTitle(raw: unknown): string | null {
	const t = String(raw ?? '').trim().replace(/\s+/g, ' ');
	return t.length >= 1 && t.length <= 200 ? t : null;
}

/**
 * The person's "today", using their saved time zone and when their day ends (3 am unless
 * changed: at 12:40 am it's still yesterday). The whole app asks this one function.
 */
export async function todayFor(supabase: SupabaseClient): Promise<string> {
	const { data } = await supabase.from('profiles').select('time_zone, day_ends_at').maybeSingle();
	return todayIn(data?.time_zone ?? DEFAULT_TIME_ZONE, new Date(), data?.day_ends_at ?? DEFAULT_DAY_END);
}

/**
 * @param onToday  Batch Z-2: "Add a task for today" (Today's one-line add). The new task goes
 *                 on today's list straight away. It is still unsorted, so it also waits in To
 *                 sort for its category and rank, like anything else you dump.
 */
export async function capture(supabase: SupabaseClient, rawTitle: unknown, rawDue?: unknown, onToday = false): Promise<Result> {
	const title = cleanTitle(rawTitle);
	if (!title) return no('Type something first (up to 200 characters).');
	// Optional due date (the Calendar tab's "+ Task" adds an item already dated for that day).
	const due = rawDue === undefined || rawDue === null || rawDue === '' ? null : String(rawDue);
	if (due !== null && !DATE.test(due)) return no('That date doesn’t look right.');
	const today = onToday ? await todayFor(supabase) : null;
	const { error } = await supabase.from('tasks').insert({ title, ...(due ? { due_date: due } : {}), ...(today ? { planned_for: today } : {}) });
	if (error) return no('Could not save that. Try again.');
	if (today) return ok(`Added “${title}” to today. It still needs sorting.`);
	return ok(due ? `Added “${title}”, due ${shortDate(due)}.` : `Added “${title}” to To sort.`);
}

/**
 * Saves edits from a task's form: title, category, rank, due date, repeat.
 * Only fields that were sent are changed.
 */
export async function updateTask(
	supabase: SupabaseClient,
	id: string,
	fields: {
		title?: unknown;
		category_id?: unknown;
		rank?: unknown;
		due_date?: unknown;
		repeat_kind?: unknown;
		repeat_days?: unknown[];
		/** Custom repeats only: how many, the unit, and "after" (after I tick it) or "fixed". */
		repeat_every?: unknown;
		repeat_unit?: unknown;
		repeat_from?: unknown;
		estimate_minutes?: unknown;
		goal_id?: unknown;
		quantity?: unknown;
		/** Batch L-1. */
		energy?: unknown;
		waiting_on?: unknown;
		show_early_days?: unknown;
	}
): Promise<Result> {
	if (!UUID.test(id)) return no('Task not found.');
	const changes: Record<string, string | number | number[] | boolean | null> = {};

	if (fields.energy !== undefined) {
		const e = String(fields.energy);
		if (e && !isEnergy(e)) return no('Pick low or high energy.');
		changes.energy = e || null;
	}
	if (fields.waiting_on !== undefined) {
		const w = String(fields.waiting_on).trim().replace(/\s+/g, ' ').slice(0, 80);
		changes.waiting_on = w;
		// Waiting on someone: off Today (and off the frog) until it's cleared.
		if (w) Object.assign(changes, { planned_for: null, is_frog: false, is_little_frog: false, someday: false });
	}
	if (fields.show_early_days !== undefined) {
		const raw = String(fields.show_early_days).trim();
		const n = raw ? Number(raw) : 0;
		if (!Number.isInteger(n) || n < 0 || n > 60) return no('Show it early: 0 to 60 days.');
		changes.show_early_days = n;
	}

	if (fields.title !== undefined) {
		const title = cleanTitle(fields.title);
		if (!title) return no('A task needs a title (up to 200 characters).');
		changes.title = title;
	}
	if (fields.category_id !== undefined) {
		const c = String(fields.category_id);
		if (c && !UUID.test(c)) return no('Pick one of your categories.');
		changes.category_id = c || null;
	}
	if (fields.rank !== undefined) {
		const r = String(fields.rank);
		if (r && !isRank(r)) return no('Pick a rank.');
		changes.rank = r || null;
	}
	if (fields.due_date !== undefined) {
		const d = String(fields.due_date);
		if (d && !DATE.test(d)) return no('That due date doesn’t look right.');
		changes.due_date = d || null;
	}
	if (fields.quantity !== undefined) {
		const raw = String(fields.quantity).trim();
		if (raw) {
			const q = Number(raw);
			if (!Number.isInteger(q) || q < 1 || q > 10000) return no('How many must be 1 to 10000.');
			changes.quantity = q;
		} else {
			changes.quantity = null;
		}
	}
	if (fields.goal_id !== undefined) {
		const g = String(fields.goal_id);
		if (g && !UUID.test(g)) return no('Pick one of your goals.');
		changes.goal_id = g || null;
	}
	if (fields.estimate_minutes !== undefined) {
		const raw = String(fields.estimate_minutes).trim();
		if (raw) {
			const m = Number(raw);
			if (!Number.isInteger(m) || m < 1 || m > 1440) return no('Time needed must be 1 to 1440 minutes.');
			changes.estimate_minutes = m;
		} else {
			changes.estimate_minutes = null;
		}
	}
	if (fields.repeat_kind !== undefined) {
		const kind = String(fields.repeat_kind);
		const noCustom = { repeat_every: null, repeat_unit: null, repeat_after_done: null };
		if (!kind) {
			Object.assign(changes, { repeat_kind: null, repeat_days: null, repeat_anchor: null }, noCustom);
		} else {
			if (!isTaskRepeat(kind)) return no('Pick how often it repeats.');
			let days: number[] | null = null;
			if (kind === 'days') {
				days = [...new Set((fields.repeat_days ?? []).map(Number))].filter((d) => d >= 1 && d <= 7).sort();
				if (days.length === 0) return no('Pick at least one day for it to repeat on.');
			}
			if (kind === 'every') {
				const unit = String(fields.repeat_unit ?? '');
				if (!isRepeatUnit(unit)) return no('Pick days, weeks or months.');
				const max = REPEAT_UNITS.find((u) => u.value === unit)?.max ?? 365;
				const every = Number(String(fields.repeat_every ?? '').trim());
				if (!Number.isInteger(every) || every < 1 || every > max) return no(`How often must be 1 to ${max} ${unit}s.`);
				Object.assign(changes, { repeat_every: every, repeat_unit: unit, repeat_after_done: fields.repeat_from !== 'fixed' });
			} else {
				Object.assign(changes, noCustom);
			}
			// A repeat counts from the due date. No due date yet? It starts today.
			let due = (changes.due_date as string | null | undefined) ?? undefined;
			const cur = (await supabase.from('tasks').select('due_date, repeat_kind, repeat_anchor, repeat_every, repeat_unit').eq('id', id).maybeSingle()).data;
			if (due === undefined) due = cur?.due_date ?? null;
			if (!due) changes.due_date = due = await todayFor(supabase);
			// Batch T-1: saving the form without changing the date or the repeat keeps where the repeat
			// counts from, so "monthly on the 31st" doesn't turn into the 28th when edited in February.
			const same =
				!!cur?.repeat_anchor && cur.due_date === due && cur.repeat_kind === kind &&
				(kind !== 'every' || (cur.repeat_every === changes.repeat_every && cur.repeat_unit === changes.repeat_unit));
			Object.assign(changes, { repeat_kind: kind, repeat_days: days, repeat_anchor: same ? cur.repeat_anchor : due });
		}
	}

	const { data, error } = await supabase
		.from('tasks')
		.update(changes)
		.eq('id', id)
		.is('deleted_at', null)
		.select('id');
	if (error) return no('Could not save. Is that one of your categories?');
	return data.length === 1 ? ok('Saved.') : no('Task not found.');
}

async function setFields(
	supabase: SupabaseClient,
	id: string,
	changes: Record<string, unknown>,
	only: { notDeleted?: boolean; notDone?: boolean } = {}
) {
	if (!UUID.test(id)) return { found: false, error: null };
	let q = supabase.from('tasks').update(changes).eq('id', id);
	if (only.notDeleted) q = q.is('deleted_at', null);
	if (only.notDone) q = q.is('done_at', null);
	const { data, error } = await q.select('id');
	return { found: (data ?? []).length === 1, error };
}

export async function planToday(supabase: SupabaseClient, id: string): Promise<Result> {
	const today = await todayFor(supabase);
	const r = await setFields(supabase, id, { planned_for: today, block_id: null }, { notDeleted: true, notDone: true });
	return r.found ? ok('Added to today.') : no('Task not found.');
}

/** Puts a task on today or tomorrow (the Plan screen's arrow). */
export async function planOn(supabase: SupabaseClient, id: string, which: unknown): Promise<Result> {
	if (which !== 'today' && which !== 'tomorrow') return no('Pick today or tomorrow.');
	const today = await todayFor(supabase);
	const day = which === 'today' ? today : addDays(today, 1);
	// Moving between days takes off any crown from the old day.
	const r = await setFields(supabase, id, { planned_for: day, block_id: null, is_frog: false, is_little_frog: false }, { notDeleted: true, notDone: true });
	return r.found ? ok(which === 'today' ? 'Added to today.' : 'Added to tomorrow.') : no('Task not found.');
}

/**
 * Puts a task on a given day, or back in the Dump (null). Batch G-0, for "Change my
 * tasks" and its Undo. Moving it takes off any frog crown from the old day.
 */
export async function planFor(supabase: SupabaseClient, id: string, day: string | null): Promise<Result> {
	if (day !== null && !DATE.test(day)) return no('That day doesn’t look right.');
	const r = await setFields(supabase, id, { planned_for: day, block_id: null, is_frog: false, is_little_frog: false }, { notDeleted: true, notDone: true });
	return r.found ? ok(day ? 'Planned.' : 'Back in the Dump.') : no('Task not found.');
}

export async function crownLittleFrog(supabase: SupabaseClient, id: string): Promise<Result> {
	if (!UUID.test(id)) return no('Task not found.');
	const { error } = await supabase.rpc('crown_little_frog', { p_task: id });
	return error ? no('Could not crown that one. Is it on a day?') : ok('Crowned as the little frog. 🐸');
}

/** Nightly review: bump a leftover up (more urgent) or reduce it (less urgent). */
export async function shiftRank(supabase: SupabaseClient, id: string, direction: unknown): Promise<Result> {
	if (direction !== 'up' && direction !== 'down') return no('Pick up or down.');
	if (!UUID.test(id)) return no('Task not found.');
	const { data } = await supabase.from('tasks').select('rank').eq('id', id).maybeSingle();
	if (!data) return no('Task not found.');
	const i = Math.max(0, RANKS.findIndex((r) => r.value === data.rank));
	const next = RANKS[Math.min(RANKS.length - 1, Math.max(0, direction === 'up' ? i - 1 : i + 1))];
	const r = await setFields(supabase, id, { rank: next.value }, { notDeleted: true });
	return r.found ? ok(`Now: ${next.label}.`) : no('Task not found.');
}

/**
 * "✓ Looks right": takes the AI's suggested category, rank (and due date, if it
 * gave one) for an item still in To sort. Your own choices are never overwritten.
 */
export async function acceptSuggestion(supabase: SupabaseClient, id: string): Promise<Result> {
	if (!UUID.test(id)) return no('Task not found.');
	const { data: t } = await supabase
		.from('tasks')
		.select('category_id, rank, due_date, ai_suggestion')
		.eq('id', id)
		.is('deleted_at', null)
		.maybeSingle();
	if (!t) return no('Task not found.');
	const s = t.ai_suggestion as AiSuggestion | null;
	const category = t.category_id ?? s?.category_id ?? null;
	const rank = t.rank ?? s?.rank ?? null;
	if (!category || !rank) return no('The AI wasn’t sure about this one: pick a category and rank.');
	const r = await updateTask(supabase, id, { category_id: category, rank, due_date: t.due_date ?? s?.due_date ?? '' });
	return r.ok ? ok('Sorted.') : r;
}

/** "Accept all suggestions": every To-sort item where the AI was sure. The rest stay for you. */
export async function acceptAllSuggestions(supabase: SupabaseClient): Promise<Result> {
	const { data } = await supabase
		.from('tasks')
		.select('id, category_id, rank, ai_suggestion')
		.is('deleted_at', null)
		.is('done_at', null)
		.not('ai_suggestion', 'is', null);
	const candidates = (data ?? []).filter((t) => {
		const s = t.ai_suggestion as AiSuggestion | null;
		return (!t.category_id || !t.rank) && (t.category_id ?? s?.category_id) && (t.rank ?? s?.rank);
	});
	let sorted = 0;
	for (const t of candidates) if ((await acceptSuggestion(supabase, t.id)).ok) sorted++;
	return ok(sorted ? `Sorted ${sorted} item${sorted === 1 ? '' : 's'} using the AI’s suggestions.` : 'Nothing the AI was sure about: pick these yourself.');
}

/** The Plan screen's ← on an unsorted item: answer the two quick questions, then it moves onto the day. */
export async function sortAndPlan(
	supabase: SupabaseClient,
	id: string,
	fields: { category_id: unknown; rank: unknown },
	which: unknown
): Promise<Result> {
	if (!fields.category_id || !fields.rank) return no('Pick a category and a rank first.');
	const r = await updateTask(supabase, id, { category_id: fields.category_id, rank: fields.rank });
	if (!r.ok) return r;
	return planOn(supabase, id, which);
}

export async function takeOffToday(supabase: SupabaseClient, id: string): Promise<Result> {
	const r = await setFields(supabase, id, { planned_for: null, block_id: null, is_frog: false, is_little_frog: false }, { notDeleted: true });
	return r.found ? ok('Taken off today. It’s back in the Dump.') : no('Task not found.');
}

// ---- Batch O-3: the week board (Backlog · This week · Today · Done) ----
// Your own taps, like every other task move here, so they keep working while AI is paused.
// No agent has an action that moves a task on the board.

const OFF_DAY = { planned_for: null, block_id: null, is_frog: false, is_little_frog: false };

/** Backlog → This week (or keeps a leftover from last week on this week). */
export async function weekPick(supabase: SupabaseClient, id: string): Promise<Result> {
	const week = weekStart(await todayFor(supabase));
	const r = await setFields(supabase, id, { sprint_week: week, sprint_state: 'committed', someday: false }, { notDeleted: true, notDone: true });
	return r.found ? ok('On this week.') : no('Task not found.');
}

/** This week (or Today) → back to the Backlog. Nothing is deleted. */
export async function weekDrop(supabase: SupabaseClient, id: string): Promise<Result> {
	const r = await setFields(supabase, id, { sprint_week: null, sprint_state: null, ...OFF_DAY }, { notDeleted: true, notDone: true });
	return r.found ? ok('Back in the backlog.') : no('Task not found.');
}

/** This week → Today. */
export async function weekToday(supabase: SupabaseClient, id: string): Promise<Result> {
	const today = await todayFor(supabase);
	const r = await setFields(supabase, id, { sprint_week: weekStart(today), sprint_state: 'doing', planned_for: today, block_id: null, someday: false }, { notDeleted: true, notDone: true });
	return r.found ? ok('On today.') : no('Task not found.');
}

/** Today → This week (not today after all). */
export async function weekNotToday(supabase: SupabaseClient, id: string): Promise<Result> {
	const week = weekStart(await todayFor(supabase));
	const r = await setFields(supabase, id, { sprint_week: week, sprint_state: 'committed', ...OFF_DAY }, { notDeleted: true, notDone: true });
	return r.found ? ok('Off today, still on this week.') : no('Task not found.');
}

/** The morning check-in's "light up your three": puts up to three tasks on today. */
export async function lightUp(supabase: SupabaseClient, ids: unknown[]): Promise<Result> {
	const picked = [...new Set(ids.map(String))].filter((id) => UUID.test(id));
	if (picked.length > 3) return no('Pick up to three.');
	const today = await todayFor(supabase);
	let done = 0;
	for (const id of picked) {
		const r = await setFields(supabase, id, { sprint_week: weekStart(today), sprint_state: 'doing', planned_for: today, block_id: null, someday: false }, { notDeleted: true, notDone: true });
		if (r.found) done++;
	}
	if (picked.length && !done) return no('Tasks not found.');
	return ok(done ? `${done} on today.` : 'Nothing picked.');
}

/** The morning check-in is done (or skipped) for today: it won't show again until tomorrow. */
export async function checkinDone(supabase: SupabaseClient, userId: string): Promise<Result> {
	const today = await todayFor(supabase);
	const { data, error } = await supabase.from('profiles').update({ morning_checkin_on: today }).eq('id', userId).select('id');
	return !error && data?.length === 1 ? ok('Have a good one.') : no('Could not save that.');
}

/** Batch L-1: park an item in Someday (off Today and out of the Dump list), or bring it back. */
export async function setSomeday(supabase: SupabaseClient, id: string, on: boolean): Promise<Result> {
	const changes = on ? { someday: true, planned_for: null, block_id: null, is_frog: false, is_little_frog: false } : { someday: false, kept_at: new Date().toISOString() };
	const r = await setFields(supabase, id, changes, { notDeleted: true, notDone: true });
	if (!r.found) return no('Task not found.');
	return on ? ok('Moved to Someday. It’s out of the way until you want it.', { kind: 'someday', id }) : ok('Back in the Dump.');
}

/** Batch L-1: "Still want this?" → Keep. Asks again after another 60 days. */
export async function keepTask(supabase: SupabaseClient, id: string): Promise<Result> {
	const r = await setFields(supabase, id, { kept_at: new Date().toISOString() }, { notDeleted: true, notDone: true });
	return r.found ? ok('Kept.') : no('Task not found.');
}

/** Batch L-1: clear "waiting on someone" (it's back in the Dump, ready to plan). */
export async function stopWaiting(supabase: SupabaseClient, id: string): Promise<Result> {
	const r = await setFields(supabase, id, { waiting_on: '' }, { notDeleted: true });
	return r.found ? ok('Not waiting any more. It’s back in the Dump.') : no('Task not found.');
}

export async function crownFrog(supabase: SupabaseClient, id: string): Promise<Result> {
	if (!UUID.test(id)) return no('Task not found.');
	const { error } = await supabase.rpc('crown_frog', { p_task: id });
	return error ? no('Could not crown that one. Is it on today?') : ok('Crowned as today’s frog. 🐸');
}

/** Ticks a task done. If it repeats, the next copy is made in the same step. */
export async function tick(supabase: SupabaseClient, id: string): Promise<Result> {
	if (!UUID.test(id)) return no('Task not found.');
	const [today, found] = await Promise.all([
		todayFor(supabase),
		supabase.from('tasks').select('due_date, repeat_kind, repeat_days, repeat_anchor, repeat_every, repeat_unit, repeat_after_done').eq('id', id).maybeSingle()
	]);
	const t = found.data;
	if (!t) return no('Task not found.');

	let next: string | null = null;
	if (t.repeat_kind && isTaskRepeat(t.repeat_kind)) {
		const anchor = t.repeat_anchor ?? t.due_date ?? today;
		next = nextTaskDate(t.repeat_kind, anchor, t.due_date ?? today, today, t.repeat_days ?? [], customOf(t));
	}
	const { error } = await supabase.rpc('tick_task', { p_id: id, p_next_due: next });
	if (error) return no('Task not found.');
	// Ticking a task done also stops its timer.
	await stopIfTiming(supabase, id);
	return ok(next ? `Done. The next one is due ${shortDate(next)}.` : 'Done. Nice.', { kind: 'tick', id });
}

export async function remove(supabase: SupabaseClient, id: string): Promise<Result> {
	const r = await setFields(supabase, id, { deleted_at: new Date().toISOString() }, { notDeleted: true });
	return r.found ? ok('Deleted.', { kind: 'delete', id }) : no('Task not found.');
}

/** Puts a task back exactly as it was before a delete or a tick. */
export async function undo(supabase: SupabaseClient, kind: string, id: string): Promise<Result> {
	if (kind === 'tick') {
		// Also removes the next copy a repeating task made (if it isn't done yet).
		if (!UUID.test(id)) return no('Could not undo.');
		const { error } = await supabase.rpc('undo_tick_task', { p_id: id });
		return error ? no('Could not undo.') : ok('Undone: not done yet.');
	}
	if (kind === 'delete') {
		let r = await setFields(supabase, id, { deleted_at: null });
		// If another task took the frog crown meanwhile, bring this one back without the crown.
		if (r.error?.code === '23505') {
			r = await setFields(supabase, id, { deleted_at: null, is_frog: false, is_little_frog: false });
			return r.found ? ok('Brought back (another task has the frog crown now).') : no('Could not undo.');
		}
		return r.found ? ok('Brought back.') : no('Could not undo.');
	}
	if (kind === 'someday') {
		const r = await setFields(supabase, id, { someday: false }, { notDeleted: true });
		return r.found ? ok('Back in the Dump.') : no('Could not undo.');
	}
	return no('Could not undo.');
}

/**
 * Saves the order you dragged a day's tasks into (batch A). Only your own tasks on
 * that day are changed (row-level security plus the day check); others are ignored.
 */
export async function reorderDay(supabase: SupabaseClient, day: unknown, ids: unknown[]): Promise<Result> {
	const d = String(day ?? '');
	if (!DATE.test(d)) return no('Which day?');
	const list = ids.map(String).filter((x) => UUID.test(x));
	if (!list.length || list.length > 200 || new Set(list).size !== list.length) return no('Nothing to put in order.');
	const results = await Promise.all(
		list.map((id, i) => supabase.from('tasks').update({ day_order: i }).eq('id', id).eq('planned_for', d).is('deleted_at', null).select('id'))
	);
	if (results.some((r) => r.error)) return no('Couldn’t save the order. Try again.');
	if (!results.some((r) => r.data?.length)) return no('Nothing to put in order.');
	return ok('Order saved.');
}

/** Shows or hides one of your categories in the pickers (Settings → Categories). Tasks keep it either way. */
export async function setCategoryHidden(supabase: SupabaseClient, id: unknown, hidden: boolean): Promise<Result> {
	const c = String(id ?? '');
	if (!UUID.test(c)) return no('Category not found.');
	const { data, error } = await supabase.from('categories').update({ hidden }).eq('id', c).select('name');
	if (error || !data?.length) return no('Category not found.');
	return ok(`${data[0].name} ${hidden ? 'hidden' : 'shown'}.`);
}

export interface CalendarTask {
	task: Task;
	day: string;
	/** due = its due date · planned = put on that day · repeat = a coming repeat (worked out, not stored) */
	kind: 'due' | 'planned' | 'repeat';
}

/**
 * Every dated task for the Calendar tab (batch D-2): due dates and planned days in the
 * window, plus the coming dates of repeating tasks. Only your own tasks (row-level security).
 */
export async function calendarTasks(supabase: SupabaseClient, from: string, to: string, track?: Tracker): Promise<CalendarTask[]> {
	const [due, planned, repeating] = await Promise.all([
		supabase.from('tasks').select(TASK_COLUMNS).is('deleted_at', null).gte('due_date', from).lte('due_date', to).returns<Task[]>(),
		supabase.from('tasks').select(TASK_COLUMNS).is('deleted_at', null).gte('planned_for', from).lte('planned_for', to).returns<Task[]>(),
		supabase.from('tasks').select(TASK_COLUMNS).is('deleted_at', null).is('done_at', null).not('repeat_kind', 'is', null).not('due_date', 'is', null).lte('due_date', to).returns<Task[]>()
	]);
	if (track) for (const r of [due, planned, repeating]) track.rows(r, 'tasks');
	const out: CalendarTask[] = [];
	const seen = new Set<string>();
	const add = (task: Task, day: string, kind: CalendarTask['kind']) => {
		const key = `${task.id}:${day}`;
		if (seen.has(key)) return;
		seen.add(key);
		out.push({ task, day, kind });
	};
	for (const t of due.data ?? []) add(t, t.due_date as string, 'due');
	for (const t of planned.data ?? []) if (t.planned_for) add(t, t.planned_for, 'planned');
	for (const t of repeating.data ?? []) {
		const anchor = t.repeat_anchor ?? (t.due_date as string);
		for (const d of repeatDates(t.repeat_kind as TaskRepeat, anchor, t.due_date as string, from, to, t.repeat_days ?? [], 60, customOf(t))) add(t, d, 'repeat');
	}
	return out.sort((a, b) => a.day.localeCompare(b.day) || a.kind.localeCompare(b.kind));
}
