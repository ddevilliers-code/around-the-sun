// Batch P-1 (Dave, 11 Dec 2026): fewer areas. Tasks and Calendar sit inside Plan (the calendar
// is its Scheduled tab), Habits, Goals and Food sit under Body & Mind with an empty Workout
// tab, habits can be weekly or monthly with a set time and a length, and the weekly shop is a
// starter habit (Sunday 15:00, an hour) that is only ever switched on by you. Made-up data
// only, as Test Alice and Test Bob on the TEST database.
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { existsSync, readFileSync } from 'node:fs';
import type { SupabaseClient } from '@supabase/supabase-js';
import { adminClient, ensureTestUsers, signInAs, type TestUser } from './test-supabase.ts';
import * as habits from '../src/lib/server/habits.ts';
import { AREAS, LIFE_TABS, PLAN_TABS, STAGES, areaLabel, areaOf, subTabsFor } from '../src/lib/sections.ts';
import { consistency, habitDueOn, habitScheduleLabel, habitScheduledOn, monthDayIn } from '../src/lib/recurrence.ts';
import { habitBlocks, freeMinutes } from '../src/lib/load-check.ts';
import { HABIT_LIBRARY, WEEKLY_SHOP_KEY, findLibraryHabit, isWeeklyShop } from '../src/lib/habit-library.ts';
import { ACTIONS } from '../src/lib/server/safety/registry.ts';
import { DB_VERSION } from '../src/lib/db-version.ts';

const read = (p: string) => readFileSync(p, 'utf8');

describe('Fewer areas (the menu)', () => {
	it('the menu is the loop, then Body & Mind and Money', () => {
		expect(STAGES.map((s) => s.label)).toEqual(['Capture', 'Plan', 'Do', 'Review']);
		expect(AREAS.map((a) => a.label)).toEqual(['Body & Mind', 'Money']);
	});
	it('every old address still has its screen, and lights the line it now lives under', () => {
		for (const old of ['/plan', '/calendar', '/habits', '/goals', '/food', '/week', '/review']) expect(existsSync(`src/routes/(app)${old}/+page.svelte`), old).toBe(true);
		expect(areaOf('/plan')).toBe('/week');
		expect(areaOf('/calendar')).toBe('/week');
		expect(areaOf('/plan/review')).toBe('/plan/review'); // the nightly review is still Review
		for (const p of ['/habits', '/goals', '/goals/abc', '/food', '/food/recipes/1', '/life/workout']) expect(areaOf(p), p).toBe('/life');
		expect(areaLabel('/calendar')).toBe('Plan');
		expect(areaLabel('/food')).toBe('Body & Mind');
		expect(areaOf('/money')).toBe('/money');
	});
	// Batch Z-1 (24 Dec 2026) changed this on purpose: Plan's pages are the week board, the day
	// planner and the calendar, listed in the side menu (and as one slim strip on a phone). The
	// board's four columns are a switch on the board itself, and its row of links went.
	it('Plan has three pages: the week board, the day planner and the calendar', () => {
		expect(PLAN_TABS.map((t) => t.label)).toEqual(['Week board', 'Day planner', 'Calendar']);
		expect(PLAN_TABS.map((t) => t.href)).toEqual(['/week', '/plan', '/calendar']);
		for (const t of PLAN_TABS) expect(subTabsFor(t.href)).toMatchObject({ label: 'Plan', on: t.href });
		expect(subTabsFor('/plan/review')).toMatchObject({ label: 'Review', on: '/plan/review' });
		const board = read('src/routes/(app)/week/+page.svelte');
		expect(board).not.toContain('All tasks');
		expect(board).not.toMatch(/<a href="\/calendar"/);
	});
	it('Body & Mind has four tabs: Habits, Goals, Food, Workout', () => {
		expect(LIFE_TABS.map((t) => t.label)).toEqual(['Habits', 'Goals', 'Food', 'Workout']);
		for (const t of LIFE_TABS) {
			expect(existsSync(`src/routes/(app)${t.href}/+page.svelte`), t.href).toBe(true);
			expect(subTabsFor(t.href)?.on).toBe(t.href);
		}
		expect(subTabsFor('/food/recipes/1')?.on).toBe('/food');
		expect(subTabsFor('/money')).toBeNull();
		expect(subTabsFor('/today')).toBeNull();
	});
	it('the Workout tab connects to no outside service (batch Q-1 put your own workout log in it)', () => {
		for (const f of ['src/routes/(app)/life/workout/+page.svelte', 'src/routes/(app)/life/workout/+page.server.ts']) expect(read(f), f).not.toMatch(/fetch\(|https?:\/\//);
		// No agent gained a workout-app action either.
		expect(Object.keys(ACTIONS).filter((a) => /growstate/i.test(a))).toEqual([]);
	});
});

describe('Weekly and monthly habits (logic)', () => {
	const weekly = { repeat_kind: 'days' as const, repeat_days: [7], times_per_week: null, at_time: '15:00:00' };
	const monthly = (d: number) => ({ repeat_kind: 'monthly' as const, repeat_days: null, times_per_week: null, month_day: d });

	it('weekly on Sunday falls on Sundays only', () => {
		expect(habitScheduledOn(weekly, '2031-03-16')).toBe(true); // a Sunday
		expect(habitScheduledOn(weekly, '2031-03-17')).toBe(false);
		expect(habitDueOn(weekly, '2031-03-18', [])).toBe(false);
		expect(habitScheduleLabel(weekly)).toBe('Weekly on Sunday, 15:00');
	});
	it('monthly falls on its day; the 31st means the last day of a shorter month', () => {
		expect(habitScheduledOn(monthly(15), '2031-03-15')).toBe(true);
		expect(habitScheduledOn(monthly(15), '2031-03-16')).toBe(false);
		expect(monthDayIn('2031-02-10', 31)).toBe(28);
		expect(monthDayIn('2032-02-10', 31)).toBe(29); // a leap year
		expect(habitScheduledOn(monthly(31), '2031-02-28')).toBe(true);
		expect(habitScheduledOn(monthly(31), '2031-04-30')).toBe(true);
		expect(habitScheduledOn(monthly(31), '2031-03-30')).toBe(false);
		expect(habitScheduleLabel(monthly(15))).toBe('Monthly on day 15');
		expect(habitScheduleLabel(monthly(31))).toContain('last day');
	});
	it('a monthly habit is measured on its one day, not every day', () => {
		// Due on the 15th, ticked: 100%. Missed: 0%. Not due yet in the window: nothing to measure.
		expect(consistency(monthly(15), ['2031-03-15'], '2031-03-20', '2031-01-01')).toBe(100);
		expect(consistency(monthly(15), [], '2031-03-20', '2031-01-01')).toBe(0);
		expect(consistency(monthly(25), [], '2031-03-20', '2031-03-01')).toBeNull();
	});
	it('a habit with a set time is its own block in the day and comes out of free time', () => {
		const day = habitBlocks(
			[
				// Batch T-1: anything listed below a set-time habit comes after it, so the walk goes first.
				{ name: 'Walk', routine: 'midday', minutes: 10, ticked: false },
				{ name: 'Weekly shop', routine: 'midday', minutes: 60, ticked: false, at: '15:00:00' }
			],
			{ morning: '07:00', midday: '12:30', night: '20:30' }
		);
		const shop = day.blocks.find((b) => b.own);
		expect(shop).toMatchObject({ title: 'Weekly shop', starts: '15:00', ends: '16:00', minutes: 60 });
		// The routine's block holds only the habit without its own time: nothing is counted twice.
		expect(day.blocks.find((b) => !b.own)).toMatchObject({ starts: '12:30', ends: '12:40', minutes: 10 });
		expect(freeMinutes('07:00', '22:00', day.blocks)).toBe(15 * 60 - 70);
	});
	it('a set time with no length still shows, as a short mark', () => {
		const day = habitBlocks([{ name: 'Call Mum', routine: 'night', minutes: null, ticked: false, at: '18:00' }], {});
		expect(day.blocks).toHaveLength(1);
		expect(day.blocks[0]).toMatchObject({ starts: '18:00', ends: '18:15' });
	});
	it('the form’s fields are checked: weekly needs a day, monthly a day of the month, the time must be a time', () => {
		const base = { name: 'Thing', category_id: '00000000-0000-4000-8000-000000000001', routine: 'midday' };
		expect(habits.cleanHabitFields({ ...base, repeat_kind: 'weekly', week_day: '7', at_time: '15:00' })).toMatchObject({ values: { repeat_kind: 'days', repeat_days: [7], month_day: null, at_time: '15:00' } });
		expect(habits.cleanHabitFields({ ...base, repeat_kind: 'weekly', week_day: '9' })).toHaveProperty('error');
		expect(habits.cleanHabitFields({ ...base, repeat_kind: 'monthly', month_day: '15', at_time: '' })).toMatchObject({ values: { repeat_kind: 'monthly', month_day: 15, at_time: null } });
		expect(habits.cleanHabitFields({ ...base, repeat_kind: 'monthly', month_day: '32' })).toHaveProperty('error');
		expect(habits.cleanHabitFields({ ...base, repeat_kind: 'daily', at_time: '25:99' })).toHaveProperty('error');
		// A form that doesn't send the time (older screens) leaves it alone.
		expect((habits.cleanHabitFields({ ...base, repeat_kind: 'daily' }) as { values: Record<string, unknown> }).values).not.toHaveProperty('at_time');
	});
});

describe('The weekly shop (starter habit)', () => {
	it('is in the starter list: Sunday 15:00 for an hour', () => {
		expect(findLibraryHabit(WEEKLY_SHOP_KEY)).toMatchObject({ name: 'Weekly shop', days: [7], at: '15:00', allowance: 60 });
		expect(HABIT_LIBRARY.filter((h) => h.key === WEEKLY_SHOP_KEY)).toHaveLength(1);
		expect(isWeeklyShop({ library_key: WEEKLY_SHOP_KEY, name: 'Anything' })).toBe(true);
		expect(isWeeklyShop({ library_key: null, name: ' weekly shop ' })).toBe(true);
		expect(isWeeklyShop({ library_key: null, name: 'Stretch' })).toBe(false);
	});
});

// ---- on the TEST database ---------------------------------------------------------------
let ids: Record<TestUser, string>;
let alice: SupabaseClient;
let bob: SupabaseClient;
let aliceCats: Record<string, string>;

const wipe = async () => {
	for (const id of Object.values(ids)) {
		await adminClient().from('habit_ticks').delete().eq('user_id', id);
		await adminClient().from('habits').delete().eq('user_id', id);
		await adminClient().from('tasks').delete().eq('user_id', id);
	}
};

beforeAll(async () => {
	ids = await ensureTestUsers();
	alice = await signInAs('alice');
	bob = await signInAs('bob');
	aliceCats = Object.fromEntries(((await alice.from('categories').select('id, name')).data ?? []).map((x) => [x.name, x.id]));
}, 60_000);
beforeEach(async () => {
	await wipe();
});
afterAll(async () => {
	await wipe();
});

describe('Habits with a time, in the database', () => {
	it('the database is on update 41', async () => {
		expect(DB_VERSION).toBeGreaterThanOrEqual(41);
		expect((await alice.rpc('app_db_version')).data).toBe(DB_VERSION);
	});

	it('the weekly shop is never there until you switch it on; then it is Sunday 15:00 for an hour, and adjustable', async () => {
		expect((await alice.from('habits').select('id')).data).toEqual([]);
		const on = await habits.setLibraryHabit(alice, WEEKLY_SHOP_KEY, true);
		expect(on).toMatchObject({ ok: true, message: '“Weekly shop” is on.' });
		const row = (await alice.from('habits').select(habits.HABIT_COLUMNS).eq('library_key', WEEKLY_SHOP_KEY).single<habits.Habit>()).data!;
		expect(row).toMatchObject({ name: 'Weekly shop', repeat_kind: 'days', repeat_days: [7], at_time: '15:00:00', allowance_minutes: 60, active: true });
		// Switching it on twice doesn't make two.
		await habits.setLibraryHabit(alice, WEEKLY_SHOP_KEY, true);
		expect((await alice.from('habits').select('id')).data).toHaveLength(1);
		// Adjustable: Saturday 10:30 for 45 minutes.
		const moved = await habits.updateHabit(alice, row.id, { name: 'Weekly shop', category_id: row.category_id, routine: 'midday', repeat_kind: 'weekly', week_day: '6', at_time: '10:30', allowance_minutes: '45' });
		expect(moved.ok).toBe(true);
		expect((await alice.from('habits').select('repeat_days, at_time, allowance_minutes').eq('id', row.id).single()).data).toEqual({ repeat_days: [6], at_time: '10:30:00', allowance_minutes: 45 });
		// Bob has none, and can't see or change Alice's.
		expect((await bob.from('habits').select('id')).data).toEqual([]);
		expect((await habits.updateHabit(bob, row.id, { name: 'x', category_id: row.category_id, routine: 'night', repeat_kind: 'daily', at_time: '01:00' })).ok).toBe(false);
		expect((await adminClient().from('habits').select('at_time').eq('id', row.id).single()).data).toEqual({ at_time: '10:30:00' });
	});

	it('a monthly habit saves with its day; the database refuses one without a day, a bad day or a bad word', async () => {
		const add = await habits.addHabit(alice, { name: 'Pay rent check', category_id: aliceCats.Home, routine: 'morning', repeat_kind: 'monthly', month_day: '1', at_time: '09:00', allowance_minutes: '10' });
		expect(add.ok).toBe(true);
		expect((await alice.from('habits').select('repeat_kind, month_day, at_time').eq('name', 'Pay rent check').single()).data).toEqual({ repeat_kind: 'monthly', month_day: 1, at_time: '09:00:00' });
		const base = { name: 'Bad', category_id: aliceCats.Home, routine: 'morning' };
		expect((await alice.from('habits').insert({ ...base, repeat_kind: 'monthly' })).error).toBeTruthy();
		expect((await alice.from('habits').insert({ ...base, repeat_kind: 'monthly', month_day: 32 })).error).toBeTruthy();
		expect((await alice.from('habits').insert({ ...base, repeat_kind: 'yearly' })).error).toBeTruthy();
		// The older kinds still save.
		expect((await alice.from('habits').insert({ ...base, name: 'Daily one', repeat_kind: 'daily' })).error).toBeNull();
		expect((await alice.from('habits').insert({ ...base, name: 'Days one', repeat_kind: 'days', repeat_days: [1, 3] })).error).toBeNull();
		expect((await alice.from('habits').insert({ ...base, name: 'Times one', repeat_kind: 'times_per_week', times_per_week: 2 })).error).toBeNull();
	});

	it('changing a monthly habit back to daily clears its day; turning it into a task keeps it monthly', async () => {
		await habits.addHabit(alice, { name: 'Monthly tidy', category_id: aliceCats.Home, routine: 'morning', repeat_kind: 'monthly', month_day: '31' });
		const h = (await alice.from('habits').select('id, category_id').eq('name', 'Monthly tidy').single()).data!;
		const task = await habits.taskFromHabit(alice, h.id);
		expect(task.ok).toBe(true);
		const t = (await alice.from('tasks').select('repeat_kind, due_date').eq('title', 'Monthly tidy').single()).data!;
		expect(t.repeat_kind).toBe('monthly');
		expect(Number(t.due_date.slice(8, 10))).toBe(monthDayIn(t.due_date, 31));
		await habits.setHabitActive(alice, h.id, true);
		expect((await habits.updateHabit(alice, h.id, { name: 'Monthly tidy', category_id: h.category_id, routine: 'morning', repeat_kind: 'daily', at_time: '' })).ok).toBe(true);
		expect((await alice.from('habits').select('repeat_kind, month_day, at_time').eq('id', h.id).single()).data).toEqual({ repeat_kind: 'daily', month_day: null, at_time: null });
	});
});
