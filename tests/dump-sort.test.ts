// The Dump's sort menu (no database needed).
import { describe, expect, it } from 'vitest';
import { DUMP_SORTS, isDumpSort, sortDump, type Sortable } from '../src/lib/dump-sort.ts';

const cats = [
	{ id: 'w', name: 'Work' },
	{ id: 'h', name: 'Home' }
];

const item = (title: string, o: Partial<Sortable> = {}): Sortable => ({
	title,
	rank: 'important',
	due_date: null,
	created_at: '2026-11-01T00:00:00Z',
	category_id: null,
	...o
});

const list = [
	item('banana', { created_at: '2026-11-02T00:00:00Z', due_date: '2026-12-05', rank: 'less_important', category_id: 'w', estimate: { minutes: 60, source: 'set' } }),
	item('Apple', { created_at: '2026-11-03T00:00:00Z', rank: 'time_sensitive', category_id: 'h', estimate: { minutes: 30, source: 'default' } }),
	item('cherry', { created_at: '2026-11-01T00:00:00Z', due_date: '2026-12-01', rank: 'important', estimate: { minutes: 15, source: 'learned' } })
];
const titles = (l: Sortable[]) => l.map((x) => x.title);

describe('Dump sort menu', () => {
	it('most urgent first is the usual Dump order (rank, then due date)', () => {
		expect(titles(sortDump(list, 'urgent'))).toEqual(['Apple', 'cherry', 'banana']);
	});
	it('newest and oldest added', () => {
		expect(titles(sortDump(list, 'newest'))).toEqual(['Apple', 'banana', 'cherry']);
		expect(titles(sortDump(list, 'oldest'))).toEqual(['cherry', 'banana', 'Apple']);
	});
	it('due date: soonest first, no date last', () => {
		expect(titles(sortDump(list, 'due'))).toEqual(['cherry', 'banana', 'Apple']);
	});
	it('rank', () => {
		expect(titles(sortDump(list, 'rank'))).toEqual(['Apple', 'cherry', 'banana']);
	});
	it('category A–Z by name, no category last', () => {
		expect(titles(sortDump(list, 'category', cats))).toEqual(['Apple', 'banana', 'cherry']);
	});
	it('time needed: shortest first; a plain 30-min default counts as "no time set" and goes last', () => {
		expect(titles(sortDump(list, 'time'))).toEqual(['cherry', 'banana', 'Apple']);
	});
	it('name A–Z ignores capitals', () => {
		expect(titles(sortDump(list, 'name'))).toEqual(['Apple', 'banana', 'cherry']);
	});
	it('ties fall back to the usual order, and the original list is left alone', () => {
		const same = [item('b', { rank: 'less_important' }), item('a', { rank: 'time_sensitive' })];
		expect(titles(sortDump(same, 'newest'))).toEqual(['a', 'b']);
		expect(titles(same)).toEqual(['b', 'a']);
	});
	it('only known sort names are accepted (a made-up one from storage is ignored)', () => {
		for (const s of DUMP_SORTS) expect(isDumpSort(s.value)).toBe(true);
		expect(isDumpSort('random')).toBe(false);
	});
});
