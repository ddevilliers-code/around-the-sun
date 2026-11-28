// Everything the Dump and Today screens can do to a task.
// These are the person's own manual edits (not an AI helper), so they don't go
// through the agent gate. Row-level security still limits them to their own tasks.
import type { SupabaseClient } from '@supabase/supabase-js';
import { DEFAULT_TIME_ZONE, shortDate, todayIn } from '../days.ts';
import { isRank } from '../ranking.ts';
import { isTaskRepeat, nextTaskDate, type TaskRepeat } from '../recurrence.ts';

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
}

export const TASK_COLUMNS =
	'id, title, category_id, rank, due_date, planned_for, is_frog, is_little_frog, done_at, created_at, repeat_kind, repeat_days, repeat_anchor';

export type UndoKind = 'delete' | 'tick';

export type TaskResult =
	| { ok: true; message: string; undo?: { kind: UndoKind; id: string } }
	| { ok: false; message: string };

const ok = (message: string, undo?: { kind: UndoKind; id: string }): TaskResult => ({ ok: true, message, undo });
const no = (message: string): TaskResult => ({ ok: false, message });

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const DATE = /^\d{4}-\d{2}-\d{2}$/;

export function cleanTitle(raw: unknown): string | null {
	const t = String(raw ?? '').trim().replace(/\s+/g, ' ');
	return t.length >= 1 && t.length <= 200 ? t : null;
}

/** The person's "today", using their saved time zone. */
export async function todayFor(supabase: SupabaseClient): Promise<string> {
	const { data } = await supabase.from('profiles').select('time_zone').maybeSingle();
	return todayIn(data?.time_zone ?? DEFAULT_TIME_ZONE);
}

export async function capture(supabase: SupabaseClient, rawTitle: unknown): Promise<TaskResult> {
	const title = cleanTitle(rawTitle);
	if (!title) return no('Type something first (up to 200 characters).');
	const { error } = await supabase.from('tasks').insert({ title });
	return error ? no('Could not save that. Try again.') : ok(`Added “${title}” to To sort.`);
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
	}
): Promise<TaskResult> {
	if (!UUID.test(id)) return no('Task not found.');
	const changes: Record<string, string | number[] | null> = {};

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
	if (fields.repeat_kind !== undefined) {
		const kind = String(fields.repeat_kind);
		if (!kind) {
			Object.assign(changes, { repeat_kind: null, repeat_days: null, repeat_anchor: null });
		} else {
			if (!isTaskRepeat(kind)) return no('Pick how often it repeats.');
			let days: number[] | null = null;
			if (kind === 'days') {
				days = [...new Set((fields.repeat_days ?? []).map(Number))].filter((d) => d >= 1 && d <= 7).sort();
				if (days.length === 0) return no('Pick at least one day for it to repeat on.');
			}
			// A repeat counts from the due date. No due date yet? It starts today.
			let due = (changes.due_date as string | null | undefined) ?? undefined;
			if (due === undefined) {
				const cur = await supabase.from('tasks').select('due_date').eq('id', id).maybeSingle();
				due = cur.data?.due_date ?? null;
			}
			if (!due) changes.due_date = due = await todayFor(supabase);
			Object.assign(changes, { repeat_kind: kind, repeat_days: days, repeat_anchor: due });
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

export async function planToday(supabase: SupabaseClient, id: string): Promise<TaskResult> {
	const today = await todayFor(supabase);
	const r = await setFields(supabase, id, { planned_for: today }, { notDeleted: true, notDone: true });
	return r.found ? ok('Added to today.') : no('Task not found.');
}

export async function takeOffToday(supabase: SupabaseClient, id: string): Promise<TaskResult> {
	const r = await setFields(supabase, id, { planned_for: null, is_frog: false, is_little_frog: false }, { notDeleted: true });
	return r.found ? ok('Taken off today. It’s back in the Dump.') : no('Task not found.');
}

export async function crownFrog(supabase: SupabaseClient, id: string): Promise<TaskResult> {
	if (!UUID.test(id)) return no('Task not found.');
	const { error } = await supabase.rpc('crown_frog', { p_task: id });
	return error ? no('Could not crown that one. Is it on today?') : ok('Crowned as today’s frog. 🐸');
}

/** Ticks a task done. If it repeats, the next copy is made in the same step. */
export async function tick(supabase: SupabaseClient, id: string): Promise<TaskResult> {
	if (!UUID.test(id)) return no('Task not found.');
	const [today, found] = await Promise.all([
		todayFor(supabase),
		supabase.from('tasks').select('due_date, repeat_kind, repeat_days, repeat_anchor').eq('id', id).maybeSingle()
	]);
	const t = found.data;
	if (!t) return no('Task not found.');

	let next: string | null = null;
	if (t.repeat_kind && isTaskRepeat(t.repeat_kind)) {
		const anchor = t.repeat_anchor ?? t.due_date ?? today;
		next = nextTaskDate(t.repeat_kind, anchor, t.due_date ?? today, today, t.repeat_days ?? []);
	}
	const { error } = await supabase.rpc('tick_task', { p_id: id, p_next_due: next });
	if (error) return no('Task not found.');
	return ok(next ? `Done. The next one is due ${shortDate(next)}.` : 'Done. Nice.', { kind: 'tick', id });
}

export async function remove(supabase: SupabaseClient, id: string): Promise<TaskResult> {
	const r = await setFields(supabase, id, { deleted_at: new Date().toISOString() }, { notDeleted: true });
	return r.found ? ok('Deleted.', { kind: 'delete', id }) : no('Task not found.');
}

/** Puts a task back exactly as it was before a delete or a tick. */
export async function undo(supabase: SupabaseClient, kind: string, id: string): Promise<TaskResult> {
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
	return no('Could not undo.');
}
