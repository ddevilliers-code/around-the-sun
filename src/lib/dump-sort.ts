// The Dump's sort menu (Dave, 30 Nov 2026): every way the Dump can be ordered.
// Plain code, no database. The choice is remembered on the device, not saved anywhere.
import { compareDump } from './ranking.ts';
import { addDays } from './recurrence.ts';

export const DUMP_SORTS = [
	{ value: 'urgent', label: 'Most urgent first', short: 'Urgent' },
	{ value: 'newest', label: 'Newest added', short: 'Newest' },
	{ value: 'oldest', label: 'Oldest added', short: 'Oldest' },
	{ value: 'due', label: 'Due date (soonest first)', short: 'Due' },
	{ value: 'rank', label: 'Rank', short: 'Rank' },
	{ value: 'category', label: 'Category (A–Z)', short: 'Category' },
	{ value: 'time', label: 'Time needed (shortest first)', short: 'Time' },
	{ value: 'name', label: 'Name (A–Z)', short: 'A–Z' }
] as const;

export type DumpSort = (typeof DUMP_SORTS)[number]['value'];

export const DEFAULT_DUMP_SORT: DumpSort = 'urgent';
export const DUMP_SORT_KEY = 'ats-dump-sort';

export const isDumpSort = (v: unknown): v is DumpSort => DUMP_SORTS.some((s) => s.value === v);

export interface Sortable {
	title: string;
	rank: string | null;
	due_date: string | null;
	created_at: string;
	category_id: string | null;
	/** The best estimate. A plain 30-min default counts as "no time set" and goes last. */
	estimate?: { minutes: number; source: string } | null;
	estimate_minutes?: number | null;
}

const LAST = '￿';
const minutesOf = (t: Sortable) =>
	t.estimate ? (t.estimate.source === 'default' ? Infinity : t.estimate.minutes) : (t.estimate_minutes ?? Infinity);

/** Batch T-1 (Dave, 17 Dec 2026): overdue, due today or due tomorrow. */
export const dueVerySoon = (t: { due_date: string | null }, today: string | null) => !!today && !!t.due_date && t.due_date <= addDays(today, 1);

/** A new, sorted copy. With `today`, "Most urgent first" puts anything due very soon on top, whatever its rank. Ties always fall back to the usual Dump order, so the list never jumps about. */
export function sortDump<T extends Sortable>(list: T[], how: DumpSort, categories: { id: string; name: string }[] = [], today: string | null = null): T[] {
	const soon = (t: T) => (dueVerySoon(t, today) ? (t.due_date as string) : LAST);
	const catName = (id: string | null) => categories.find((c) => c.id === id)?.name.toLowerCase() ?? LAST;
	const by: Record<DumpSort, (a: T, b: T) => number> = {
		urgent: (a, b) => soon(a).localeCompare(soon(b)),
		newest: (a, b) => b.created_at.localeCompare(a.created_at),
		oldest: (a, b) => a.created_at.localeCompare(b.created_at),
		due: (a, b) => (a.due_date ?? LAST).localeCompare(b.due_date ?? LAST),
		rank: () => 0, // the usual order is already rank first
		category: (a, b) => catName(a.category_id).localeCompare(catName(b.category_id)),
		time: (a, b) => {
			const x = minutesOf(a);
			const y = minutesOf(b);
			return x === y ? 0 : x < y ? -1 : 1;
		},
		name: (a, b) => a.title.localeCompare(b.title, 'en', { sensitivity: 'base' })
	};
	const first = by[how] ?? by.urgent;
	return [...list].sort((a, b) => first(a, b) || compareDump(a, b));
}

/**
 * The day's order (batch A): tasks you've dragged into place come first, in your order;
 * the rest follow in the usual rank order.
 */
export function sortDay<T extends { day_order?: number | null; rank: string | null; due_date: string | null; created_at: string }>(list: T[]): T[] {
	const pos = (t: T) => (t.day_order ?? null) === null ? Infinity : (t.day_order as number);
	return [...list].sort((a, b) => {
		const x = pos(a);
		const y = pos(b);
		return (x === y ? 0 : x < y ? -1 : 1) || compareDump(a, b);
	});
}

/** Moves one item from one place to another (for drag-to-reorder). Returns a new list. */
export function moveItem<T>(list: T[], from: number, to: number): T[] {
	if (from === to || from < 0 || from >= list.length) return [...list];
	const out = [...list];
	const [x] = out.splice(from, 1);
	out.splice(Math.max(0, Math.min(to, out.length)), 0, x);
	return out;
}

/** Dated items (they have a due date) sit in their own group, apart from the ranked list (ADD-LATER 28). */
export function splitDated<T extends { due_date: string | null }>(list: T[], today: string | null = null): { ranked: T[]; dated: T[] } {
	const main = (t: T) => !t.due_date || dueVerySoon(t, today);
	return { ranked: list.filter(main), dated: list.filter((t) => !main(t)) };
}

/**
 * Possible duplicates (ADD-LATER 5): same title, ignoring capitals and spaces.
 * Each item points at the title of another item it matches. Nothing is merged.
 */
export function duplicateOf<T extends { id: string; title: string }>(list: T[]): Record<string, string> {
	const key = (s: string) => s.trim().toLowerCase().replace(/\s+/g, ' ');
	const groups = new Map<string, T[]>();
	for (const t of list) groups.set(key(t.title), [...(groups.get(key(t.title)) ?? []), t]);
	const out: Record<string, string> = {};
	for (const g of groups.values()) {
		if (g.length < 2) continue;
		for (const t of g) out[t.id] = (g.find((x) => x.id !== t.id) as T).title;
	}
	return out;
}

/**
 * Keeps the list in the order it was in (ADD-LATER 26): items in `ids` keep their place,
 * new items go at the end in the given order, removed ones drop out.
 */
export function applyFrozenOrder<T extends { id: string }>(list: T[], ids: string[] | null): T[] {
	if (!ids) return list;
	const at = new Map(ids.map((id, i) => [id, i]));
	const known = list.filter((t) => at.has(t.id)).sort((a, b) => (at.get(a.id) as number) - (at.get(b.id) as number));
	return [...known, ...list.filter((t) => !at.has(t.id))];
}
