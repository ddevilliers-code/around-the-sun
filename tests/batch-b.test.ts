// Batch B helpers (SPEC v0.8): habit tap levels and the history grid.
import { describe, expect, it } from 'vitest';
import { habitHistory, levelLabel, nextLevel } from '../src/lib/habit-levels.ts';

describe('Habit tap box', () => {
	it('empty → red ⅓ → orange ⅔ → green full → empty', () => {
		expect(nextLevel(null)).toBe(1);
		expect(nextLevel(1)).toBe(2);
		expect(nextLevel(2)).toBe(3);
		expect(nextLevel(3)).toBe(null);
		expect(levelLabel(2)).toBe('Good');
		expect(levelLabel(null)).toBe('Not done');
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
