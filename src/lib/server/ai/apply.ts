// Turns checked suggestions into actions, ONLY through the safety gate as the
// "dump agent", which can only add to the person's own Dump or in-app calendar.
// Also flags clashes with existing events and possible duplicates.
import type { SupabaseClient } from '@supabase/supabase-js';
import { createGate } from '../safety/gate.ts';
import { sameTaskKey } from '../../estimates.ts';
import { toMinutes } from '../../load-check.ts';
import type { SuggestedItem } from './dump-sorter.ts';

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
