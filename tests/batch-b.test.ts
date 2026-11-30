// Batch B helpers (SPEC v0.8): habit tap levels and the history grid.
import { describe, expect, it } from 'vitest';
import { doneLabel, habitHistory, toggleDone } from '../src/lib/habit-levels.ts';

describe('Habit tap box (done or not done)', () => {
	it('not done → done → not done; old part-done ratings count as done', () => {
		expect(toggleDone(null)).toBe(3);
		expect(toggleDone(3)).toBe(null);
		expect(toggleDone(1)).toBe(null); // an old "bare minimum" tick is done, so a tap unticks it
		expect(doneLabel(2)).toBe('Done');
		expect(doneLabel(null)).toBe('Not done');
	});
});

describe('Habit history grid', () => {
	const today = '2026-11-30'; // a Monday
	it('daily: done with its level, missed, today, and before it existed', () => {
		const h = { repeat_kind: 'daily', repeat_days: null, times_per_week: null } as const;
		const cells = habitHistory(h, [{ day: '2026-11-29', rating: 2 }], today, '2026-11-27', 5);
		expect(cells.map((c) => [c.day, c.state, c.rating])).toEqual([
			['2026-11-26', 'before', null],
			['2026-11-27', 'missed', null],
			['2026-11-28', 'missed', null],
			['2026-11-29', 'done', 2],
			['2026-11-30', 'today', null]
		]);
	});
	it('specific days: other days are not due', () => {
		const h = { repeat_kind: 'days' as const, repeat_days: [1, 3], times_per_week: null }; // Mon, Wed
		const cells = habitHistory(h, [], today, '2026-01-01', 7);
		const states = Object.fromEntries(cells.map((c) => [c.day, c.state]));
		expect(states['2026-11-25']).toBe('missed'); // Wednesday
		expect(states['2026-11-26']).toBe('not-due'); // Thursday
	});
	it('times a week: an empty day is never a miss', () => {
		const h = { repeat_kind: 'times_per_week', repeat_days: null, times_per_week: 3 } as const;
		const cells = habitHistory(h, [{ day: '2026-11-28', rating: 3 }], today, '2026-01-01', 4);
		expect(cells.map((c) => c.state)).toEqual(['not-due', 'done', 'not-due', 'today']);
	});
});

import { minutesToParts, partsToMinutes, partsToTime, timeToParts } from '../src/lib/wheel.ts';
import { currentAppearance, parseAppearance } from '../src/lib/appearance.ts';

describe('Wheel pickers (times in 5-minute steps)', () => {
	it('minutes ↔ hours + minutes', () => {
		expect(minutesToParts(95)).toEqual({ h: 1, m: 35 });
		expect(minutesToParts(92)).toEqual({ h: 1, m: 30 });
		expect(minutesToParts(null)).toEqual({ h: 0, m: 0 });
		expect(minutesToParts(5000)).toEqual({ h: 24, m: 0 });
		expect(partsToMinutes(3, 15)).toBe(195);
	});
	it('"HH:MM" ↔ wheel', () => {
		expect(timeToParts('09:07')).toEqual({ h: 9, m: 5 });
		expect(timeToParts('09:58:00')).toEqual({ h: 10, m: 0 });
		expect(timeToParts('23:58')).toEqual({ h: 23, m: 55 });
		expect(timeToParts('')).toEqual({ h: 9, m: 0 });
		expect(partsToTime(7, 5)).toBe('07:05');
	});
});

describe('Look setting: four plain choices', () => {
	it('each choice sets style and colours; old "follow my phone" shows as dark', () => {
		expect(parseAppearance('clean-light')).toMatchObject({ look: 'clean', theme: 'light' });
		expect(parseAppearance('system')).toBeNull();
		expect(currentAppearance('sci-fi', 'system').value).toBe('sci-fi-dark');
		expect(currentAppearance('clean', 'light').value).toBe('clean-light');
	});
});
