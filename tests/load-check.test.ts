// The load check maths (no database needed).
import { describe, expect, it } from 'vitest';
import { duration, freeMinutes, loadCheck, timeline } from '../src/lib/load-check.ts';

describe('Free time', () => {
	it('awake hours with no events', () => {
		expect(freeMinutes('07:00', '22:00', [])).toBe(15 * 60);
	});
	it('events are taken out', () => {
		expect(freeMinutes('07:00', '22:00', [{ starts: '09:00', ends: '17:00' }])).toBe(7 * 60);
	});
	it('overlapping events are not counted twice', () => {
		const events = [
			{ starts: '09:00', ends: '11:00' },
			{ starts: '10:00', ends: '12:00' }
		];
		expect(freeMinutes('07:00', '22:00', events)).toBe(15 * 60 - 3 * 60);
	});
	it('time outside awake hours does not count', () => {
		expect(freeMinutes('07:00', '22:00', [{ starts: '05:00', ends: '08:00' }])).toBe(14 * 60);
		expect(freeMinutes('07:00', '22:00', [{ starts: '22:30', ends: '23:30' }])).toBe(15 * 60);
	});
	it('a changed day (overslept to 10am) has less free time', () => {
		expect(freeMinutes('10:00', '22:00', [])).toBe(12 * 60);
	});
	it('seconds in times are fine (database times look like 09:00:00)', () => {
		expect(freeMinutes('07:00:00', '22:00:00', [{ starts: '09:00:00', ends: '10:30:00' }])).toBe(15 * 60 - 90);
	});
});

describe('Load check', () => {
	const free = 600; // 10 hours free → plan up to 480 min

	it('tasks without an estimate count as 30 min, and are reported as estimates', () => {
		const r = loadCheck(free, [{ estimate_minutes: null }, { estimate_minutes: null }, { estimate_minutes: 60 }], []);
		expect(r.planned).toBe(120);
		expect(r.estimated).toBe(2);
	});
	it('habit time allowances count too', () => {
		expect(loadCheck(free, [], [5, 10]).planned).toBe(15);
	});
	it('up to 65% of free time: room to breathe', () => {
		expect(loadCheck(free, [{ estimate_minutes: 390 }], []).level).toBe('room'); // exactly 65%
	});
	it('65–80%: big day', () => {
		expect(loadCheck(free, [{ estimate_minutes: 391 }], []).level).toBe('big');
		expect(loadCheck(free, [{ estimate_minutes: 480 }], []).level).toBe('big'); // exactly 80%
	});
	it('over 80%: overloaded, with how far over', () => {
		const r = loadCheck(free, [{ estimate_minutes: 500 }], []);
		expect(r.level).toBe('over');
		expect(r.overBy).toBe(20);
		expect(r.message).toContain('20 min over');
	});
	it('no free time at all but things planned: overloaded', () => {
		expect(loadCheck(0, [{ estimate_minutes: 10 }], []).level).toBe('over');
		expect(loadCheck(0, [], []).level).toBe('room');
	});
});

describe('Timeline and durations', () => {
	it('shows events with the free gaps between them', () => {
		const blocks = timeline('07:00', '22:00', [
			{ id: 'b', title: 'Dentist', starts: '14:00:00', ends: '15:00:00' },
			{ id: 'a', title: 'Shift', starts: '08:00:00', ends: '12:00:00' }
		]);
		expect(blocks.map((b) => `${b.kind} ${b.starts}-${b.ends}`)).toEqual([
			'free 07:00-08:00',
			'event 08:00-12:00',
			'free 12:00-14:00',
			'event 14:00-15:00',
			'free 15:00-22:00'
		]);
	});
	it('durations read naturally', () => {
		expect(duration(45)).toBe('45 min');
		expect(duration(120)).toBe('2 h');
		expect(duration(135)).toBe('2 h 15 min');
	});
});
