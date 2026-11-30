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

import { repeatDates } from '../src/lib/recurrence.ts';

describe('Repeat dates shown on the calendar (batch D-2)', () => {
	it('weekly, monthly and specific days, after the current due date only', () => {
		expect(repeatDates('weekly', '2026-12-01', '2026-12-01', '2026-11-30', '2026-12-31')).toEqual(['2026-12-08', '2026-12-15', '2026-12-22', '2026-12-29']);
		expect(repeatDates('monthly', '2026-01-31', '2026-01-31', '2026-01-01', '2026-04-30')).toEqual(['2026-02-28', '2026-03-31', '2026-04-30']);
		expect(repeatDates('days', '2026-11-30', '2026-11-30', '2026-11-30', '2026-12-06', [1, 3])).toEqual(['2026-12-02']);
	});
	it('stops at the range end and the maximum; nothing for specific days with no days', () => {
		expect(repeatDates('daily', '2026-12-01', '2026-12-01', '2026-12-01', '2027-12-31', [], 5)).toHaveLength(5);
		expect(repeatDates('days', '2026-12-01', '2026-12-01', '2026-12-01', '2026-12-31', [])).toEqual([]);
	});
});
