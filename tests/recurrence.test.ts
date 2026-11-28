// The "how often" engine (no database needed).
import { describe, expect, it } from 'vitest';
import {
	addMonths,
	consistency,
	habitDueOn,
	lastSevenDays,
	nextTaskDate,
	taskRepeatsOn,
	weekday,
	weekStart,
	type HabitSchedule
} from '../src/lib/recurrence.ts';

describe('Date basics', () => {
	it('weekdays: 1 = Monday … 7 = Sunday', () => {
		expect(weekday('2026-11-30')).toBe(1); // Monday
		expect(weekday('2026-11-28')).toBe(6); // Saturday
		expect(weekday('2026-11-29')).toBe(7); // Sunday
	});
	it('weeks start on Monday', () => {
		expect(weekStart('2026-11-29')).toBe('2026-11-23');
		expect(weekStart('2026-11-30')).toBe('2026-11-30');
	});
	it('month ends: the 31st becomes the last day of shorter months', () => {
		expect(addMonths('2026-01-31', 1)).toBe('2026-02-28');
		expect(addMonths('2028-01-31', 1)).toBe('2028-02-29'); // leap year
		expect(addMonths('2026-10-31', 1)).toBe('2026-11-30');
		expect(addMonths('2026-12-15', 1)).toBe('2027-01-15'); // over the year end
	});
});

describe('Repeating tasks: next due date', () => {
	const today = '2026-11-28';

	it('daily, weekly, fortnightly', () => {
		expect(nextTaskDate('daily', today, today, today)).toBe('2026-11-29');
		expect(nextTaskDate('weekly', today, today, today)).toBe('2026-12-05');
		expect(nextTaskDate('fortnightly', today, today, today)).toBe('2026-12-12');
	});

	it('monthly from the 31st lands on the 30th in November, then back on the 31st', () => {
		expect(nextTaskDate('monthly', '2026-10-31', '2026-10-31', '2026-10-31')).toBe('2026-11-30');
		expect(nextTaskDate('monthly', '2026-10-31', '2026-10-31', '2026-11-30')).toBe('2026-12-31');
	});

	it('monthly on the 31st keeps coming back to the 31st (copies remember the start date)', () => {
		// The copy due 30 Nov still has the 31 Oct start, so the next is 31 Dec, not 30 Dec.
		expect(nextTaskDate('monthly', '2026-10-31', '2026-11-30', '2026-11-30')).toBe('2026-12-31');
	});

	it('monthly from 31 Jan in a leap year lands on 29 Feb', () => {
		expect(nextTaskDate('monthly', '2028-01-31', '2028-01-31', '2028-01-31')).toBe('2028-02-29');
	});

	it('quarterly and yearly', () => {
		expect(nextTaskDate('quarterly', '2026-11-30', '2026-11-30', '2026-11-30')).toBe('2027-02-28');
		expect(nextTaskDate('yearly', '2028-02-29', '2028-02-29', '2028-02-29')).toBe('2029-02-28');
	});

	it('specific days: Mon/Wed/Fri', () => {
		expect(nextTaskDate('days', today, today, today, [1, 3, 5])).toBe('2026-11-30'); // Sat → Mon
		expect(nextTaskDate('days', '2026-11-30', '2026-11-30', '2026-11-30', [1, 3, 5])).toBe('2026-12-02');
		expect(nextTaskDate('days', today, today, today, [])).toBeNull();
	});

	it('ticked late: the next one is after today, never in the past', () => {
		// Daily task due 20 Nov, ticked on 28 Nov → next is 29 Nov, not 21 Nov.
		expect(nextTaskDate('daily', '2026-11-20', '2026-11-20', '2026-11-28')).toBe('2026-11-29');
		// Monthly due 1 Nov, ticked 20 Nov → 1 Dec.
		expect(nextTaskDate('monthly', '2026-11-01', '2026-11-01', '2026-11-20')).toBe('2026-12-01');
	});

	it('ticked early: the next one is after the due date', () => {
		// Rent due 1 Dec, paid on 28 Nov → next is 1 Jan.
		expect(nextTaskDate('monthly', '2026-12-01', '2026-12-01', '2026-11-28')).toBe('2027-01-01');
	});

	it('nothing repeats before its start', () => {
		expect(taskRepeatsOn('daily', '2026-12-01', '2026-11-30')).toBe(false);
	});
});

describe('Habits: due today?', () => {
	const daily: HabitSchedule = { repeat_kind: 'daily', repeat_days: null, times_per_week: null };
	const monWedFri: HabitSchedule = { repeat_kind: 'days', repeat_days: [1, 3, 5], times_per_week: null };
	const threeAWeek: HabitSchedule = { repeat_kind: 'times_per_week', repeat_days: null, times_per_week: 3 };

	it('daily habits are always due; specific-day habits only on their days', () => {
		expect(habitDueOn(daily, '2026-11-28', [])).toBe(true);
		expect(habitDueOn(monWedFri, '2026-11-30', [])).toBe(true); // Monday
		expect(habitDueOn(monWedFri, '2026-11-28', [])).toBe(false); // Saturday
	});

	it('times-a-week habits stop showing once the week’s target is met', () => {
		const week = ['2026-11-23', '2026-11-24']; // Mon, Tue of the week of 23 Nov
		expect(habitDueOn(threeAWeek, '2026-11-25', week)).toBe(true);
		expect(habitDueOn(threeAWeek, '2026-11-26', [...week, '2026-11-25'])).toBe(false);
		// A new week starts fresh on Monday.
		expect(habitDueOn(threeAWeek, '2026-11-30', [...week, '2026-11-25'])).toBe(true);
	});

	it('a habit ticked today still shows (so it can be unticked)', () => {
		expect(habitDueOn(monWedFri, '2026-11-28', ['2026-11-28'])).toBe(true);
	});
});

describe('Habits: consistency', () => {
	const daily: HabitSchedule = { repeat_kind: 'daily', repeat_days: null, times_per_week: null };
	const twiceAWeek: HabitSchedule = { repeat_kind: 'times_per_week', repeat_days: null, times_per_week: 2 };

	it('daily: days done ÷ days due; today only counts once done', () => {
		// Added 3 days ago; done 2 of the 3 finished days, not yet today.
		expect(consistency(daily, ['2026-11-25', '2026-11-27'], '2026-11-28', '2026-11-25')).toBe(67);
		expect(consistency(daily, ['2026-11-25', '2026-11-26', '2026-11-27', '2026-11-28'], '2026-11-28', '2026-11-25')).toBe(100);
	});

	it('nothing to measure yet on the day it was added', () => {
		expect(consistency(daily, [], '2026-11-28', '2026-11-28')).toBeNull();
	});

	it('times a week: weeks the target was met ÷ finished weeks', () => {
		// Week of 16 Nov: 2 ticks (met). Week of 23 Nov (still running, Sat): 1 tick → not counted yet.
		expect(consistency(twiceAWeek, ['2026-11-16', '2026-11-18', '2026-11-24'], '2026-11-28', '2026-11-16')).toBe(100);
		// Week of 9 Nov finished with only 1 tick (missed).
		expect(consistency(twiceAWeek, ['2026-11-10', '2026-11-16', '2026-11-18'], '2026-11-28', '2026-11-09')).toBe(50);
	});

	it('last 7 days shows done, missed and not-due', () => {
		const days = lastSevenDays(daily, ['2026-11-27'], '2026-11-28', '2026-11-25');
		expect(days.map((d) => d.state)).toEqual(['not-due', 'not-due', 'not-due', 'missed', 'missed', 'done', 'today']);
	});
});
