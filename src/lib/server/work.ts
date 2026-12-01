// Work blocks and the shift roster (batch C part 1). Your own manual changes; row-level
// security limits everything here to your own blocks, repeats and tasks. Nothing leaves the app.
import type { SupabaseClient } from '@supabase/supabase-js';
import { addDays, weekday } from '../recurrence.ts';
import { isWorkKind, isWorkRepeat, seriesDays, type Series, type WorkKind } from '../work.ts';
import type { TaskResult } from './tasks.ts';
import type { Tracker } from './load.ts';

const ok = (message: string): TaskResult => ({ ok: true, message });
const no = (message: string): TaskResult => ({ ok: false, message });
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const DATE = /^\d{4}-\d{2}-\d{2}$/;
const TIME = /^([01]\d|2[0-3]):[0-5]\d$/;

/** How far ahead repeats are filled in when a day or month is opened. */
export const ROSTER_WEEKS = 8;

export interface Block {
	id: string;
	kind: WorkKind;
	title: string;
	category_id: string;
	day: string;
	starts: string | null;
	ends: string | null;
	minutes: number | null;
	series_id: string | null;
	done_at: string | null;
}
export const BLOCK_COLUMNS = 'id, kind, title, category_id, day, starts, ends, minutes, series_id, done_at';

export interface BlockFields {
	kind?: unknown;
	title?: unknown;
	day?: unknown;
	timing?: unknown; // 'times' | 'length'
	starts?: unknown;
	ends?: unknown;
	hours?: unknown;
	mins?: unknown;
	repeat?: unknown; // '' | weekly | fortnightly | monthly
	weekdays?: unknown[];
	until?: unknown;
}

const defaultTitle = (k: WorkKind) => (k === 'shift' ? 'Shift' : 'Work');

/** Checks and tidies the form. Returns an error message or clean values. */
export function cleanBlock(f: BlockFields): { error: string } | { values: Record<string, unknown>; repeat: Omit<Series, 'start_day'> | null } {
	const kind = isWorkKind(f.kind) ? f.kind : null;
	if (!kind) return { error: 'Pick shift, my work or hybrid.' };
	const title = String(f.title ?? '').trim().replace(/\s+/g, ' ') || defaultTitle(kind);
	if (title.length > 60) return { error: 'Keep the title under 60 characters.' };
	const day = String(f.day ?? '');
	if (!DATE.test(day)) return { error: 'Which day?' };

	let time: Record<string, unknown>;
	if (f.timing === 'length') {
		const minutes = Math.round(Number(f.hours || 0) * 60 + Number(f.mins || 0));
		if (!Number.isFinite(minutes) || minutes < 5 || minutes > 1440) return { error: 'How long? Between 5 minutes and 24 hours.' };
		time = { starts: null, ends: null, minutes };
	} else {
		const starts = String(f.starts ?? '');
		const ends = String(f.ends ?? '');
		if (!TIME.test(starts) || !TIME.test(ends)) return { error: 'Pick a start and end time.' };
		if (ends <= starts) return { error: 'The end needs to be after the start (overnight shifts come later).' };
		time = { starts, ends, minutes: null };
	}

	let repeat: Omit<Series, 'start_day'> | null = null;
	const r = String(f.repeat ?? '');
	if (r) {
		if (!isWorkRepeat(r)) return { error: 'Pick how often it repeats.' };
		const until = String(f.until ?? '');
		if (until && (!DATE.test(until) || until < day)) return { error: 'The end date needs to be on or after the first day.' };
		let weekdays: number[] | null = null;
		if (r !== 'monthly') {
			weekdays = [...new Set((f.weekdays ?? []).map(Number).filter((n) => Number.isInteger(n) && n >= 1 && n <= 7))].sort();
			if (!weekdays.length) weekdays = [weekday(day)];
		}
		repeat = { every: r, weekdays, until: until || null };
	}
	return { values: { kind, title, day, ...time }, repeat };
}

async function workCategory(supabase: SupabaseClient): Promise<string | null> {
	const { data } = await supabase.from('categories').select('id').eq('name', 'Work').maybeSingle();
	return (data?.id as string | undefined) ?? null;
}

/**
 * Makes any missing days of your repeats between `from` and `to` (safe to run twice:
 * a day that already exists, even a deleted one, is left alone).
 */
export async function ensureRoster(supabase: SupabaseClient, from: string, to: string): Promise<void> {
	const { data } = await supabase
		.from('work_series')
		.select('id, kind, title, category_id, starts, ends, minutes, every, weekdays, start_day, until')
		.lte('start_day', to)
		.or(`until.is.null,until.gte.${from}`);
	const rows = (data ?? []).flatMap((s) =>
		seriesDays(s as Series, from, to).map((day) => ({
			kind: s.kind,
			title: s.title,
			category_id: s.category_id,
			day,
			starts: s.starts,
			ends: s.ends,
			minutes: s.minutes,
			series_id: s.id
		}))
	);
	if (rows.length) await supabase.from('work_blocks').upsert(rows, { onConflict: 'series_id,day', ignoreDuplicates: true });
}

/** Your blocks between two days (repeats filled in first), earliest first. */
export async function loadBlocks(supabase: SupabaseClient, from: string, to: string, today: string, track?: Tracker): Promise<Block[]> {
	const horizon = addDays(today, ROSTER_WEEKS * 7);
	await ensureRoster(supabase, from, to < horizon ? to : horizon);
	const { data, error } = await supabase
		.from('work_blocks')
		.select(BLOCK_COLUMNS)
		.is('deleted_at', null)
		.gte('day', from)
		.lte('day', to)
		.order('day')
		.order('starts', { nullsFirst: false });
	if (track) return track.rows({ data, error }, 'work blocks') as Block[];
	return (data ?? []) as Block[];
}

export async function addBlock(supabase: SupabaseClient, f: BlockFields): Promise<TaskResult> {
	const clean = cleanBlock(f);
	if ('error' in clean) return no(clean.error);
	const category_id = await workCategory(supabase);
	if (!category_id) return no('No Work category found.');
	const v = clean.values;
	if (!clean.repeat) {
		const { error } = await supabase.from('work_blocks').insert({ ...v, category_id });
		return error ? no('Could not add it.') : ok(`Added “${v.title}”.`);
	}
	const { day, ...rest } = v;
	const { error } = await supabase.from('work_series').insert({ ...rest, ...clean.repeat, category_id, start_day: day });
	if (error) return no('Could not add the repeat.');
	await ensureRoster(supabase, String(day), addDays(String(day), ROSTER_WEEKS * 7));
	return ok(`Added “${v.title}”, repeating.`);
}

/** Changes one day's block (a repeat's other days stay as they are). */
export async function updateBlock(supabase: SupabaseClient, id: string, f: BlockFields): Promise<TaskResult> {
	if (!UUID.test(id)) return no('Block not found.');
	const clean = cleanBlock({ ...f, repeat: '' });
	if ('error' in clean) return no(clean.error);
	const { data, error } = await supabase.from('work_blocks').update(clean.values).eq('id', id).is('deleted_at', null).select('id');
	if (error) return no('Could not save that.');
	if ((data ?? []).length !== 1) return no('Block not found.');
	// Tasks tucked in stay with it only if it's still the same day.
	await supabase.from('tasks').update({ block_id: null }).eq('block_id', id).neq('planned_for', String(clean.values.day));
	return ok('Saved.');
}

/**
 * Deletes a block (hidden, so it can be undone). For a repeat: "one" = just this day
 * (it won't come back), "later" = this day and every later one (the repeat ends here).
 * Tasks tucked in are let out onto the same day.
 */
export async function deleteBlock(supabase: SupabaseClient, id: string, scope: 'one' | 'later' = 'one'): Promise<TaskResult> {
	if (!UUID.test(id)) return no('Block not found.');
	const { data: b } = await supabase.from('work_blocks').select('id, day, series_id').eq('id', id).is('deleted_at', null).maybeSingle();
	if (!b) return no('Block not found.');
	const now = new Date().toISOString();
	await supabase.from('tasks').update({ block_id: null }).eq('block_id', id);
	if (scope === 'later' && b.series_id) {
		const { data: s } = await supabase.from('work_series').select('start_day').eq('id', b.series_id).maybeSingle();
		if (!s) return no('Repeat not found.');
		const until = b.day > s.start_day ? addDays(b.day, -1) : s.start_day;
		const end = await supabase.from('work_series').update({ until }).eq('id', b.series_id).select('id');
		if (end.error || (end.data ?? []).length !== 1) return no('Could not end the repeat.');
		const later = (await supabase.from('work_blocks').select('id').eq('series_id', b.series_id).gte('day', b.day).is('done_at', null)).data ?? [];
		if (later.length) await supabase.from('tasks').update({ block_id: null }).in('block_id', later.map((x) => x.id));
		await supabase.from('work_blocks').update({ deleted_at: now }).eq('series_id', b.series_id).gte('day', b.day).is('done_at', null).is('deleted_at', null);
		return ok('Deleted this day and all later ones. The repeat ends here.');
	}
	const { data, error } = await supabase.from('work_blocks').update({ deleted_at: now }).eq('id', id).is('deleted_at', null).select('id');
	return error || (data ?? []).length !== 1 ? no('Could not delete that.') : ok('Deleted.');
}

/** Ticks a block done; its unticked tucked-in tasks go back to the Dump (one database step). */
export async function tickBlock(supabase: SupabaseClient, id: string): Promise<TaskResult> {
	if (!UUID.test(id)) return no('Block not found.');
	const { error } = await supabase.rpc('tick_work_block', { p_block: id });
	return error ? no('Could not tick that.') : ok('Done. Anything not ticked inside went back to the Dump.');
}

export async function untickBlock(supabase: SupabaseClient, id: string): Promise<TaskResult> {
	if (!UUID.test(id)) return no('Block not found.');
	const { data } = await supabase.from('work_blocks').update({ done_at: null }).eq('id', id).is('deleted_at', null).select('id');
	return (data ?? []).length === 1 ? ok('Not done.') : no('Block not found.');
}

/** Tucks one of your tasks into one of your blocks (same day only). */
export async function nestTask(supabase: SupabaseClient, taskId: string, blockId: string): Promise<TaskResult> {
	if (!UUID.test(taskId) || !UUID.test(blockId)) return no('Could not tuck that in.');
	const { data: b } = await supabase.from('work_blocks').select('day, title').eq('id', blockId).is('deleted_at', null).maybeSingle();
	if (!b) return no('Block not found.');
	const { data, error } = await supabase
		.from('tasks')
		.update({ block_id: blockId })
		.eq('id', taskId)
		.eq('planned_for', b.day)
		.is('deleted_at', null)
		.select('id');
	if (error || (data ?? []).length !== 1) return no('Only a task on the same day can go into that block.');
	return ok(`Tucked into “${b.title}”.`);
}

export async function unnestTask(supabase: SupabaseClient, taskId: string): Promise<TaskResult> {
	if (!UUID.test(taskId)) return no('Task not found.');
	const { data } = await supabase.from('tasks').update({ block_id: null }).eq('id', taskId).select('id');
	return (data ?? []).length === 1 ? ok('Taken out of the block.') : no('Task not found.');
}
