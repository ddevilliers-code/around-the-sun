// Batch D-0 helpers: dated group, possible duplicates, keeping the order until you re-sort.
import { describe, expect, it } from 'vitest';
import { applyFrozenOrder, duplicateOf, splitDated } from '../src/lib/dump-sort.ts';

describe('Dated items get their own group', () => {
	it('splits on due date', () => {
		const r = splitDated([
			{ id: 'a', due_date: null },
			{ id: 'b', due_date: '2026-12-02' },
			{ id: 'c', due_date: null }
		]);
		expect(r.ranked.map((x) => x.id)).toEqual(['a', 'c']);
		expect(r.dated.map((x) => x.id)).toEqual(['b']);
	});
});

describe('Possible duplicates', () => {
	it('matches ignoring capitals and spaces; three of a kind all marked; singles not', () => {
		const d = duplicateOf([
			{ id: '1', title: 'Book dentist' },
			{ id: '2', title: '  book   DENTIST ' },
			{ id: '3', title: 'Buy milk' },
			{ id: '4', title: 'book dentist' }
		]);
		expect(Object.keys(d).sort()).toEqual(['1', '2', '4']);
		expect(d['1']).toBe('  book   DENTIST ');
		expect(d['3']).toBeUndefined();
	});
});

describe('Order stays put until you re-sort', () => {
	const list = [{ id: 'a' }, { id: 'b' }, { id: 'c' }, { id: 'd' }];
	it('keeps the frozen order, adds new items at the end, drops removed ones', () => {
		expect(applyFrozenOrder(list, ['c', 'a', 'x', 'b']).map((t) => t.id)).toEqual(['c', 'a', 'b', 'd']);
		expect(applyFrozenOrder(list, null).map((t) => t.id)).toEqual(['a', 'b', 'c', 'd']);
	});
});
