// Goal levels, default dates, status and progress (no database needed).
import { describe, expect, it } from 'vitest';
import { canSitUnder, defaultTargetDate, goalProgress, goalStatus } from '../src/lib/goals.ts';

describe('Default "by" dates', () => {
	const sat = '2026-11-28'; // a Saturday
	it('tomorrow and this week (Sunday)', () => {
		expect(defaultTargetDate('tomorrow', sat)).toBe('2026-11-29');
		expect(defaultTargetDate('week', sat)).toBe('2026-11-29');
		expect(defaultTargetDate('week', '2026-11-29')).toBe('2026-11-29'); // already Sunday
		expect(defaultTargetDate('week', '2026-11-30')).toBe('2026-12-06'); // Monday
	});
	it('end of month, including February in a leap year', () => {
		expect(defaultTargetDate('month', sat)).toBe('2026-11-30');
		expect(defaultTargetDate('month', '2028-02-10')).toBe('2028-02-29');
		expect(defaultTargetDate('month', '2026-12-31')).toBe('2026-12-31');
	});
	it('end of quarter', () => {
		expect(defaultTargetDate('quarter', sat)).toBe('2026-12-31');
		expect(defaultTargetDate('quarter', '2027-01-01')).toBe('2027-03-31');
		expect(defaultTargetDate('quarter', '2027-05-15')).toBe('2027-06-30');
		expect(defaultTargetDate('quarter', '2027-09-30')).toBe('2027-09-30');
	});
	it('6 months and years', () => {
		expect(defaultTargetDate('half_year', sat)).toBe('2027-05-28');
		expect(defaultTargetDate('year_1', sat)).toBe('2027-11-28');
		expect(defaultTargetDate('year_5', sat)).toBe('2031-11-28');
		expect(defaultTargetDate('year_1', '2028-02-29')).toBe('2029-02-28'); // leap day
	});
});

describe('Ladder rule', () => {
	it('a goal only sits under a bigger one', () => {
		expect(canSitUnder('month', 'quarter')).toBe(true);
		expect(canSitUnder('month', 'year_1')).toBe(true);
		expect(canSitUnder('month', 'month')).toBe(false);
		expect(canSitUnder('month', 'week')).toBe(false);
	});
});

describe('Status', () => {
	const g = (extra = {}) => ({ achieved_at: null, dropped_at: null, target_date: '2026-11-30', ...extra });
	it('active up to and on the "by" date, missed the day after', () => {
		expect(goalStatus(g(), '2026-11-30')).toBe('active');
		expect(goalStatus(g(), '2026-12-01')).toBe('missed');
	});
	it('reached and let go win over dates', () => {
		expect(goalStatus(g({ achieved_at: '2026-12-05T00:00:00Z' }), '2026-12-10')).toBe('reached');
		expect(goalStatus(g({ dropped_at: '2026-12-05T00:00:00Z' }), '2026-12-10')).toBe('let-go');
	});
	it('a missed goal given a new date is active again', () => {
		expect(goalStatus(g({ target_date: '2026-12-31' }), '2026-12-10')).toBe('active');
	});
});

describe('Progress', () => {
	it('linked tasks, habits and smaller goals', () => {
		const p = goalProgress({ tasksTotal: 5, tasksDone: 3, habitPercents: [80, null], childrenTotal: 2, childrenReached: 1 });
		expect(p.parts).toEqual(['3 of 5 linked tasks done', 'habits 80%', '1 of 2 smaller goals reached']);
		expect(p.percent).toBe(Math.round(((0.6 + 0.8 + 0.5) / 3) * 100));
		expect(p.allTasksDone).toBe(false);
	});
	it('all linked tasks done: time to ask "Reached it?"', () => {
		expect(goalProgress({ tasksTotal: 2, tasksDone: 2, habitPercents: [], childrenTotal: 0, childrenReached: 0 }).allTasksDone).toBe(true);
	});
	it('nothing linked: no progress figure is invented', () => {
		const p = goalProgress({ tasksTotal: 0, tasksDone: 0, habitPercents: [], childrenTotal: 0, childrenReached: 0 });
		expect(p).toEqual({ parts: [], allTasksDone: false, percent: null });
	});
	it('new habits: too early to tell', () => {
		expect(goalProgress({ tasksTotal: 0, tasksDone: 0, habitPercents: [null], childrenTotal: 0, childrenReached: 0 }).parts).toEqual([
			'habits: too early to tell'
		]);
	});
});
