// Turns checked suggestions into actions, ONLY through the safety gate as the
// "dump agent", which can only add to the person's own Dump or in-app calendar.
// Also flags clashes with existing events and possible duplicates.
import type { SupabaseClient } from '@supabase/supabase-js';
import { createGate } from '../safety/gate.ts';
import { sameTaskKey } from '../../estimates.ts';
import { toMinutes } from '../../load-check.ts';
import type { SuggestedItem } from './dump-sorter.ts';
import type { EditSet } from './task-editor.ts';
import { planFor, undo as undoTask, updateTask } from '../tasks.ts';
import { UUID } from '../../checks.ts';

export interface AppliedItem {
	kind: 'task' | 'event';
	title: string;
	status: 'added' | 'blocked' | 'failed';
	id: string | null;
	question: string | null;
	/** e.g. "possible duplicate of …", "clashes with …" */
	flags: string[];
	when: string | null;
}

export async function applySuggestions(
	supabase: SupabaseClient,
	items: SuggestedItem[],
	source: 'voice' | 'paste'
): Promise<AppliedItem[]> {
	const days = [...new Set(items.filter((i) => i.day).map((i) => i.day as string))];
	const [cats, open, events] = await Promise.all([
		supabase.from('categories').select('id, name'),
		supabase.from('tasks').select('title').is('deleted_at', null).is('done_at', null),
		days.length
			? supabase.from('events').select('title, day, starts, ends').in('day', days).is('deleted_at', null)
			: Promise.resolve({ data: [] as { title: string; day: string; starts: string; ends: string }[] })
	]);
	const catId = new Map((cats.data ?? []).map((c) => [c.name, c.id as string]));
	const fallbackCategory = catId.get('Admin') ?? (cats.data ?? [])[0]?.id;
	const openTitles = new Map((open.data ?? []).map((t) => [sameTaskKey(t.title), t.title]));
	const placed = [...(events.data ?? [])];

	const gate = createGate(supabase, 'dump');
	const out: AppliedItem[] = [];
	for (const item of items) {
		const flags: string[] = [];
		const dup = openTitles.get(sameTaskKey(item.title));
		if (dup) flags.push(`possible duplicate of “${dup}”`);

		if (item.kind === 'event') {
			const s = toMinutes(item.starts!);
			const e = toMinutes(item.ends!);
			for (const ev of placed.filter((x) => x.day === item.day)) {
				if (toMinutes(ev.starts) < e && s < toMinutes(ev.ends)) flags.push(`clashes with “${ev.title}”`);
			}
			const r = await gate.run('dump.add_event', {
				title: item.title,
				category_id: (item.category && catId.get(item.category)) || fallbackCategory,
				day: item.day,
				starts: item.starts,
				ends: item.ends
			});
			if (r.status === 'done') placed.push({ title: item.title, day: item.day!, starts: item.starts!, ends: item.ends! });
			out.push({
				kind: 'event',
				title: item.title,
				status: r.status === 'done' ? 'added' : r.status === 'blocked' ? 'blocked' : 'failed',
				id: r.status === 'done' ? (r.id ?? null) : null,
				question: item.question,
				flags,
				when: `${item.day} ${item.starts}–${item.ends}`
			});
			continue;
		}

		// What the person SAID in their own words is filled in for real; guesses stay suggestions.
		// Never from a paste: those are someone else's words (untrusted content, CLAUDE.md §4).
		const said = source === 'voice' ? (item.said ?? []) : [];
		const set = {
			category_id: said.includes('category') && item.category ? (catId.get(item.category) ?? null) : null,
			rank: said.includes('rank') ? item.rank : null,
			due_date: said.includes('due_date') ? item.due_date : null,
			estimate_minutes: said.includes('estimate') ? item.estimate_minutes : null
		};
		const r = await gate.run('dump.add_to_sort', {
			title: item.title,
			source,
			set,
			ai_estimate_minutes: item.estimate_minutes,
			ai_suggestion: {
				category_id: item.category ? (catId.get(item.category) ?? null) : null,
				rank: item.rank,
				due_date: item.due_date,
				quantity: item.quantity,
				question: item.question,
				flags
			}
		});
		openTitles.set(sameTaskKey(item.title), item.title);
		out.push({
			kind: 'task',
			title: item.title,
			status: r.status === 'done' ? 'added' : r.status === 'blocked' ? 'blocked' : 'failed',
			id: r.status === 'done' ? (r.id ?? null) : null,
			question: item.question,
			flags,
			when: item.due_date ? `due ${item.due_date}` : null
		});
	}
	return out;
}

// ---- "Change my tasks" (batch G-0) ---------------------------------------------------

const EDIT_FIELDS = ['title', 'category_id', 'rank', 'due_date', 'estimate_minutes', 'planned_for'] as const;

/** Reads a list the page sent back as text (at most 60 entries). Anything else is an empty list. */
function jsonList(raw: unknown): unknown[] {
	try {
		const list = typeof raw === 'string' ? JSON.parse(raw) : raw;
		return Array.isArray(list) ? list.slice(0, 60) : [];
	} catch {
		return [];
	}
}

/** One change you ticked on the review list. */
export interface TickedEdit {
	id: string;
	set: EditSet;
	done: boolean;
	delete: boolean;
}

/** What Undo all needs: each task's fields as they were, and whether it was ticked or deleted. */
export interface EditUndo {
	id: string;
	before: Partial<Record<(typeof EDIT_FIELDS)[number], string | number | null>>;
	ticked: boolean;
	deleted: boolean;
}

/** Reads the ticked changes sent from the review list. Anything not in the expected shape is dropped. */
export function readTickedEdits(raw: unknown): TickedEdit[] {
	const out: TickedEdit[] = [];
	for (const e of jsonList(raw)) {
		if (!e || typeof e !== 'object') continue;
		const r = e as Record<string, unknown>;
		if (typeof r.id !== 'string' || !UUID.test(r.id)) continue;
		const src = (r.set && typeof r.set === 'object' ? r.set : {}) as Record<string, unknown>;
		const set: Record<string, unknown> = {};
		for (const k of EDIT_FIELDS) if (k in src) set[k] = src[k];
		out.push({ id: r.id, set: set as EditSet, done: r.done === true, delete: r.delete === true && r.done !== true });
	}
	return out;
}

/**
 * Applies the changes you ticked, each through the safety gate as the dump agent
 * (kill switch, the locked permission list, the activity log). Row-level security keeps
 * it to your own tasks. Returns what Undo all needs.
 */
export async function applyEdits(supabase: SupabaseClient, ticked: TickedEdit[]) {
	const ids = [...new Set(ticked.map((t) => t.id))];
	const now = ids.length
		? await supabase.from('tasks').select('id, title, category_id, rank, due_date, estimate_minutes, planned_for').in('id', ids).is('deleted_at', null).is('done_at', null)
		: { data: [], error: null };
	if (now.error) return { changed: 0, failed: ticked.length, problems: ['Couldn’t load your tasks. Nothing was changed.'], undo: [] as EditUndo[] };
	const current = new Map((now.data ?? []).map((t) => [t.id as string, t as Record<string, string | number | null>]));

	const gate = createGate(supabase, 'dump');
	const undo: EditUndo[] = [];
	const problems: string[] = [];
	let changed = 0;
	for (const e of ticked) {
		const was = current.get(e.id);
		if (!was) {
			problems.push('A task was already done, deleted or not yours, so it was skipped.');
			continue;
		}
		const record: EditUndo = { id: e.id, before: {}, ticked: false, deleted: false };
		let ok = true;
		if (Object.keys(e.set).length) {
			for (const k of Object.keys(e.set) as (typeof EDIT_FIELDS)[number][]) record.before[k] = was[k] ?? null;
			const r = await gate.run('dump.edit_task', { id: e.id, set: e.set });
			if (r.status !== 'done') {
				ok = false;
				record.before = {};
				problems.push(`“${was.title}”: ${r.status === 'blocked' || r.status === 'failed' ? r.reason : 'not changed'}`);
			}
		}
		if (ok && (e.done || e.delete)) {
			const r = await gate.run(e.done ? 'dump.tick_task' : 'dump.delete_task', { id: e.id });
			if (r.status === 'done') {
				record.ticked = e.done;
				record.deleted = e.delete;
			} else {
				ok = false;
				problems.push(`“${was.title}”: ${r.status === 'blocked' || r.status === 'failed' ? r.reason : 'not changed'}`);
			}
		}
		if (Object.keys(record.before).length || record.ticked || record.deleted) undo.push(record);
		if (ok) changed++;
	}
	return { changed, failed: ticked.length - changed, problems: [...new Set(problems)], undo };
}

/** "2 tasks changed." plus what wasn't (clean-up pass 9: shared by Plan and Ask). */
export const editsMessage = (r: { changed: number; failed: number; problems: string[] }) =>
	`${r.changed} task${r.changed === 1 ? '' : 's'} changed.${r.failed ? ` ${r.failed} not changed: ${r.problems.join(' ')}` : ''}`;

/** What Undo all says afterwards. */
export const undoMessage = (r: { undone: number; failed: number }) => (r.failed ? `Put back ${r.undone}; ${r.failed} couldn’t be undone.` : 'All put back as they were.');

/** Reads the Undo all list sent back from the page. */
export function readEditUndo(raw: unknown): EditUndo[] {
	return jsonList(raw)
		.filter((u): u is EditUndo => !!u && typeof u === 'object' && typeof (u as EditUndo).id === 'string' && UUID.test((u as EditUndo).id))
		.map((u) => {
			const before: EditUndo['before'] = {};
			const src = (u.before && typeof u.before === 'object' ? u.before : {}) as Record<string, unknown>;
			for (const k of EDIT_FIELDS) if (k in src) before[k] = (src[k] ?? null) as string | number | null;
			return { id: u.id, before, ticked: u.ticked === true, deleted: u.deleted === true };
		});
}

/**
 * Undo all: your own click, so it goes straight to your tasks (like every other Undo
 * button), checked by the same rules as editing a task by hand.
 */
export async function undoEdits(supabase: SupabaseClient, list: EditUndo[]) {
	let undone = 0;
	for (const u of list) {
		let ok = true;
		if (u.deleted) ok = (await undoTask(supabase, 'delete', u.id)).ok && ok;
		if (u.ticked) ok = (await undoTask(supabase, 'tick', u.id)).ok && ok;
		const { planned_for, ...fields } = u.before;
		const back: Parameters<typeof updateTask>[2] = {};
		for (const [k, v] of Object.entries(fields)) (back as Record<string, unknown>)[k] = v ?? '';
		if (Object.keys(back).length) ok = (await updateTask(supabase, u.id, back)).ok && ok;
		if ('planned_for' in u.before) ok = (await planFor(supabase, u.id, (planned_for as string | null) ?? null)).ok && ok;
		if (ok) undone++;
	}
	return { undone, failed: list.length - undone };
}
