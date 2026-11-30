// Batch C part 1: work-block date maths and how blocks count (no database).
import { describe, expect, it } from 'vitest';
import { blockLabel, blockMinutes, lengthBlocks, seriesDays, shiftFrog, timedBlocks } from '../src/lib/work.ts';
import { freeMinutes, loadCheck } from '../src/lib/load-check.ts';

describe('Which days a repeat falls on', () => {
	it('weekly: Wed and Thu every week, from the start date', () => {
		// 2 Dec 2026 is a Wednesday.
		const s = { every: 'weekly' as const, weekdays: [3, 4], start_day: '2026-12-02', until: null };
		expect(seriesDays(s, '2026-11-30', '2026-12-13')).toEqual(['2026-12-02', '2026-12-03', '2026-12-09', '2026-12-10']);
		expect(seriesDays(s, '2026-11-01', '2026-12-01')).toEqual([]); // before it starts
	});
	it('fortnightly: every second week, counted from the start week', () => {
		const s = { every: 'fortnightly' as const, weekdays: [3], start_day: '2026-12-02', until: null };
		expect(seriesDays(s, '2026-12-01', '2026-12-31')).toEqual(['2026-12-02', '2026-12-16', '2026-12-30']);
	});
	it('monthly: same date; a short month uses its last day', () => {
		const s = { every: 'monthly' as const, weekdays: null, start_day: '2026-01-31', until: null };
		expect(seriesDays(s, '2026-01-01', '2026-05-31')).toEqual(['2026-01-31', '2026-02-28', '2026-03-31', '2026-04-30', '2026-05-31']);
	});
	it('stops at the end date, and works across month and year edges', () => {
		const s = { every: 'weekly' as const, weekdays: [5], start_day: '2026-12-25', until: '2027-01-08' };
		expect(seriesDays(s, '2026-12-01', '2027-02-01')).toEqual(['2026-12-25', '2027-01-01', '2027-01-08']);
	});
});

describe('How a block counts towards the day', () => {
	const shift = { id: 's', kind: 'shift', title: 'Shift', starts: '09:00', ends: '17:00', minutes: null };
	const own = { id: 'o', kind: 'own', title: 'Work', starts: null, ends: null, minutes: 180 };
	it('lengths and labels', () => {
		expect(blockMinutes(shift)).toBe(480);
		expect(blockMinutes(own)).toBe(180);
		expect(blockLabel(shift)).toBe('09:00–17:00');
		expect(blockLabel(own)).toBe('3 h');
		expect(blockLabel({ ...own, minutes: 90 })).toBe('1 h 30 min');
	});
	it('a timed block takes time out of the free hours; a length-only block is planned time', () => {
		expect(freeMinutes('07:00', '22:00', timedBlocks([shift, own]))).toBe(15 * 60 - 480);
		const check = loadCheck(420, [{ estimate_minutes: 30 }, ...lengthBlocks([shift, own])], []);
		expect(check.planned).toBe(210);
	});
	it('a finished length-only block no longer counts as planned', () => {
		expect(lengthBlocks([{ ...own, done_at: '2026-11-30T10:00:00Z' }])).toEqual([]);
	});
	it('with no frog picked, the first unfinished shift is the frog', () => {
		expect(shiftFrog([own, shift], false)?.id).toBe('s');
		expect(shiftFrog([own, shift], true)).toBeNull();
		expect(shiftFrog([own], false)).toBeNull();
		expect(shiftFrog([{ ...shift, done_at: 'x' }], false)).toBeNull();
	});
});
