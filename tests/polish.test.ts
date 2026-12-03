// Batch I-0 (Dave, 3 Dec 2026): daily-use polish. Custom repeats ("every 47 days after I
// tick it"), "my day ends at" (3 am), and starter habits that notice your own.
// Made-up tasks and habits for Test Alice and Test Bob, TEST project only.
// The database tests need 0022 run there.
import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import type { SupabaseClient } from '@supabase/supabase-js';
import { adminClient, ensureTestUsers, signInAs, type TestUser } from './test-supabase.ts';
import { addDays, customOf, nextTaskDate, repeatDates, repeatLabel, taskRepeatsOn, type CustomRepeat } from '../src/lib/recurrence.ts';
import { dayEndLabel, DEFAULT_TIME_ZONE, todayIn } from '../src/lib/days.ts';
import { HABIT_LIBRARY, ownHabitFor } from '../src/lib/habit-library.ts';
import * as tasks from '../src/lib/server/tasks.ts';
import * as habits from '../src/lib/server/habits.ts';

const days = (every: number, afterDone = true): CustomRepeat => ({ every, unit: 'day', afterDone });

describe('Custom repeats: after I tick it', () => {
	it('every 47 days counts from the day it is ticked', () => {
		// Ticked on time.
		expect(nextTaskDate('every', '2026-12-01', '2026-12-01', '2026-12-01', [], days(47))).toBe('2027-01-17');
		// Ticked 4 days late: the next one moves 4 days later too.
		expect(nextTaskDate('every', '2026-12-01', '2026-12-01', '2026-12-05', [], days(47))).toBe('2027-01-21');
		// Ticked 9 days early: the next one comes 9 days sooner.
		expect(nextTaskDate('every', '2026-12-01', '2026-12-10', '2026-12-01', [], days(47))).toBe('2027-01-17');
	});

	it('ticked so early the next would land on or before this one: the day after it instead', () => {
		expect(nextTaskDate('every', '2026-12-01', '2026-12-10', '2026-12-01', [], days(3))).toBe('2026-12-11');
	});

	it('weeks and months after the tick (a short month uses its last day)', () => {
		expect(nextTaskDate('every', '2026-12-03', '2026-12-03', '2026-12-03', [], { every: 2, unit: 'week', afterDone: true })).toBe('2026-12-17');
		expect(nextTaskDate('every', '2026-01-31', '2026-01-31', '2026-01-31', [], { every: 1, unit: 'month', afterDone: true })).toBe('2026-02-28');
	});
});

describe('Custom repeats: on a fixed schedule', () => {
	it('every 10 days from the start, whenever it is ticked', () => {
		expect(nextTaskDate('every', '2026-12-01', '2026-12-01', '2026-12-01', [], days(10, false))).toBe('2026-12-11');
		// Ticked late (15 Dec): the next on the schedule after today, not 10 days after the tick.
		expect(nextTaskDate('every', '2026-12-01', '2026-12-01', '2026-12-15', [], days(10, false))).toBe('2026-12-21');
	});

	it('every 3 weeks', () => {
		expect(nextTaskDate('every', '2026-12-01', '2026-12-01', '2026-12-01', [], { every: 3, unit: 'week', afterDone: false })).toBe('2026-12-22');
	});

	it('months keep the start day: the 31st goes to the 28th in February, then back to the 31st', () => {
		const monthly: CustomRepeat = { every: 1, unit: 'month', afterDone: false };
		expect(nextTaskDate('every', '2026-01-31', '2026-01-31', '2026-01-31', [], monthly)).toBe('2026-02-28');
		expect(nextTaskDate('every', '2026-01-31', '2026-02-28', '2026-02-28', [], monthly)).toBe('2026-03-31');
		expect(nextTaskDate('every', '2026-10-31', '2026-10-31', '2026-10-31', [], { every: 2, unit: 'month', afterDone: false })).toBe('2026-12-31');
	});

	it('knows which days are on the schedule', () => {
		expect(taskRepeatsOn('every', '2026-12-01', '2026-12-21', [], days(10, false))).toBe(true);
		expect(taskRepeatsOn('every', '2026-12-01', '2026-12-20', [], days(10, false))).toBe(false);
		expect(taskRepeatsOn('every', '2026-12-01', '2026-12-21', [], null)).toBe(false);
	});
});

describe('Custom repeats: calendar dates and labels', () => {
	it('a fixed schedule shows its coming dates', () => {
		expect(repeatDates('every', '2026-12-01', '2026-12-01', '2026-12-01', '2026-12-31', [], 60, days(10, false))).toEqual([
			'2026-12-11',
			'2026-12-21',
			'2026-12-31'
		]);
	});

	it('"after I tick it" shows a guess: as if each is ticked on its due day', () => {
		expect(repeatDates('every', '2026-12-01', '2026-12-01', '2026-12-01', '2027-03-31', [], 60, days(47))).toEqual(['2027-01-17', '2027-03-05']);
		expect(repeatDates('every', '2026-12-01', '2026-12-01', '2026-12-01', '2027-03-31', [], 60, null)).toEqual([]);
	});

	it('labels say what it does', () => {
		expect(repeatLabel('every', null, days(47))).toBe('every 47 days, after done');
		expect(repeatLabel('every', null, { every: 1, unit: 'week', afterDone: false })).toBe('every week');
		expect(repeatLabel('every', null, { every: 3, unit: 'month', afterDone: false })).toBe('every 3 months');
	});

	it('reads the three parts from a task row', () => {
		expect(customOf({ repeat_every: 47, repeat_unit: 'day', repeat_after_done: true })).toEqual(days(47));
		expect(customOf({ repeat_every: null, repeat_unit: null, repeat_after_done: null })).toBeNull();
		expect(customOf({ repeat_every: 2, repeat_unit: 'year', repeat_after_done: false })).toBeNull();
	});
});

describe('My day ends at', () => {
	// Adelaide in December is UTC+10:30.
	it('12:40 am with a 3 am day end is still the day before', () => {
		expect(todayIn('Australia/Adelaide', new Date('2026-12-03T14:10:00Z'), '03:00')).toBe('2026-12-03');
	});
	it('3:00 am and after is the new day', () => {
		expect(todayIn('Australia/Adelaide', new Date('2026-12-03T16:30:00Z'), '03:00')).toBe('2026-12-04');
		expect(todayIn('Australia/Adelaide', new Date('2026-12-03T16:31:00Z'), '03:00')).toBe('2026-12-04');
		expect(todayIn('Australia/Adelaide', new Date('2026-12-03T16:29:00Z'), '03:00')).toBe('2026-12-03');
	});
	it('midnight works as before', () => {
		expect(todayIn('Australia/Adelaide', new Date('2026-12-03T14:10:00Z'), '00:00')).toBe('2026-12-04');
		expect(todayIn('Australia/Adelaide', new Date('2026-12-03T14:10:00Z'))).toBe('2026-12-04');
	});
	it('says the time in words (Settings and its message)', () => {
		expect(dayEndLabel('00:00')).toBe('midnight');
		expect(dayEndLabel('03:00')).toBe('3 am');
		expect(dayEndLabel('05:00:00')).toBe('5 am');
	});
	it('works across a month and year end', () => {
		expect(todayIn('Australia/Adelaide', new Date('2026-12-31T14:00:00Z'), '03:00')).toBe('2026-12-31');
	});
});

describe('Starter habits notice your own (logic)', () => {
	const item = (key: string) => HABIT_LIBRARY.find((x) => x.key === key)!;
	const mine = (name: string, routine = 'morning', library_key: string | null = null, active = true) => ({ name, routine, library_key, active });

	it('same name, ignoring capitals and spaces', () => {
		expect(ownHabitFor(item('workout'), [mine(' workout ', 'midday')])).toMatchObject({ name: ' workout ' });
		expect(ownHabitFor(item('workout'), [mine('Workout', 'morning', 'workout')])).toBeNull(); // the starter one itself
		expect(ownHabitFor(item('workout'), [mine('Workouts')])).toBeNull();
	});
	it('a name the list uses twice ("Brush teeth") needs the same routine', () => {
		const night = [mine('Brush teeth', 'night')];
		expect(ownHabitFor(item('brush-teeth-pm'), night)).not.toBeNull();
		expect(ownHabitFor(item('brush-teeth-am'), night)).toBeNull();
	});
	it('prefers one that is on', () => {
		expect(ownHabitFor(item('floss'), [mine('Floss', 'night', null, false), { ...mine('floss', 'night'), active: true }])).toMatchObject({ name: 'floss' });
	});
});

// ---- database tests (need 0022 on the TEST project) ----

let ids: Record<TestUser, string>;
let alice: SupabaseClient;
let bob: SupabaseClient;
let today: string;
const TITLE = 'I0 prescription';

async function clearTasks() {
	await adminClient().from('tasks').delete().eq('user_id', ids.alice).like('title', 'I0 %');
}
async function addTask(due: string | null) {
	const r = await alice.from('tasks').insert({ title: TITLE, due_date: due }).select('id').single();
	return r.data!.id as string;
}
const row = async (id: string) =>
	(await adminClient().from('tasks').select('due_date, repeat_kind, repeat_every, repeat_unit, repeat_after_done, done_at').eq('id', id).single()).data!;
const copyOf = async (id: string) =>
	(await adminClient().from('tasks').select('due_date, repeat_kind, repeat_every, repeat_unit, repeat_after_done').eq('repeated_from', id).maybeSingle()).data;

beforeAll(async () => {
	ids = await ensureTestUsers();
	alice = await signInAs('alice');
	bob = await signInAs('bob');
	await adminClient().from('profiles').update({ day_ends_at: '03:00' }).in('id', [ids.alice, ids.bob]);
	today = await tasks.todayFor(alice);
}, 60_000);
beforeEach(clearTasks);
afterAll(async () => {
	await clearTasks();
	await adminClient().from('profiles').update({ day_ends_at: '03:00' }).in('id', [ids.alice, ids.bob]);
});

describe('Custom repeats in the database', () => {
	it('"every 47 days after I tick it": saved, and ticking makes the next copy 47 days after today', async () => {
		const id = await addTask(today);
		expect(await tasks.updateTask(alice, id, { repeat_kind: 'every', repeat_every: '47', repeat_unit: 'day', repeat_from: 'after' })).toMatchObject({ ok: true });
		expect(await row(id)).toMatchObject({ repeat_kind: 'every', repeat_every: 47, repeat_unit: 'day', repeat_after_done: true });

		const r = await tasks.tick(alice, id);
		expect(r).toMatchObject({ ok: true });
		expect(await copyOf(id)).toEqual({ due_date: addDays(today, 47), repeat_kind: 'every', repeat_every: 47, repeat_unit: 'day', repeat_after_done: true });
	});

	it('ticked well before it is due: the next is never on or before the one just ticked', async () => {
		const id = await addTask(addDays(today, 10));
		await tasks.updateTask(alice, id, { repeat_kind: 'every', repeat_every: '3', repeat_unit: 'day', repeat_from: 'after' });
		await tasks.tick(alice, id);
		expect((await copyOf(id))?.due_date).toBe(addDays(today, 11));
	});

	it('a fixed schedule: every 2 weeks from the due date', async () => {
		const id = await addTask(today);
		await tasks.updateTask(alice, id, { repeat_kind: 'every', repeat_every: '2', repeat_unit: 'week', repeat_from: 'fixed' });
		expect(await row(id)).toMatchObject({ repeat_after_done: false });
		await tasks.tick(alice, id);
		expect((await copyOf(id))?.due_date).toBe(addDays(today, 14));
	});

	it('no due date yet: it starts today', async () => {
		const id = await addTask(null);
		await tasks.updateTask(alice, id, { repeat_kind: 'every', repeat_every: '5', repeat_unit: 'day', repeat_from: 'after' });
		expect((await row(id)).due_date).toBe(today);
	});

	it('switching to an ordinary repeat, or none, clears the custom parts', async () => {
		const id = await addTask(today);
		await tasks.updateTask(alice, id, { repeat_kind: 'every', repeat_every: '5', repeat_unit: 'day', repeat_from: 'after' });
		await tasks.updateTask(alice, id, { repeat_kind: 'weekly' });
		expect(await row(id)).toMatchObject({ repeat_kind: 'weekly', repeat_every: null, repeat_unit: null, repeat_after_done: null });
		await tasks.updateTask(alice, id, { repeat_kind: '' });
		expect(await row(id)).toMatchObject({ repeat_kind: null, repeat_every: null });
	});

	it('refuses numbers out of range and unknown units', async () => {
		const id = await addTask(today);
		expect(await tasks.updateTask(alice, id, { repeat_kind: 'every', repeat_every: '53', repeat_unit: 'week' })).toEqual({ ok: false, message: 'How often must be 1 to 52 weeks.' });
		expect(await tasks.updateTask(alice, id, { repeat_kind: 'every', repeat_every: '0', repeat_unit: 'day' })).toMatchObject({ ok: false });
		expect(await tasks.updateTask(alice, id, { repeat_kind: 'every', repeat_every: '2', repeat_unit: 'year' })).toEqual({ ok: false, message: 'Pick days, weeks or months.' });
		expect((await row(id)).repeat_kind).toBeNull();
	});

	it('the database itself refuses a half-set custom repeat', async () => {
		const id = await addTask(today);
		const half = await alice.from('tasks').update({ repeat_kind: 'every', repeat_anchor: today }).eq('id', id);
		expect(half.error?.code).toBe('23514');
		const extra = await alice.from('tasks').update({ repeat_kind: 'weekly', repeat_anchor: today, repeat_every: 3 }).eq('id', id);
		expect(extra.error?.code).toBe('23514');
		const tooBig = await alice.from('tasks').update({ repeat_kind: 'every', repeat_anchor: today, repeat_every: 400, repeat_unit: 'day', repeat_after_done: true }).eq('id', id);
		expect(tooBig.error?.code).toBe('23514');
	});

	it('the calendar shows the coming custom dates', async () => {
		const id = await addTask(today);
		await tasks.updateTask(alice, id, { repeat_kind: 'every', repeat_every: '10', repeat_unit: 'day', repeat_from: 'fixed' });
		const cal = await tasks.calendarTasks(alice, today, addDays(today, 25));
		expect(cal.filter((x) => x.task.id === id).map((x) => [x.day, x.kind])).toEqual([
			[today, 'due'],
			[addDays(today, 10), 'repeat'],
			[addDays(today, 20), 'repeat']
		]);
	});
});

describe('My day ends at (database)', () => {
	afterEach(() => {
		vi.useRealTimers();
	});

	it('only midnight to 5 am can be saved', async () => {
		expect((await alice.from('profiles').update({ day_ends_at: '04:00' }).eq('id', ids.alice)).error).toBeNull();
		expect((await alice.from('profiles').update({ day_ends_at: '06:00' }).eq('id', ids.alice)).error?.code).toBe('23514');
		await alice.from('profiles').update({ day_ends_at: '03:00' }).eq('id', ids.alice);
	});

	it('a habit ticked at 12:30 am counts for the day you are still in', async () => {
		const tz = ((await alice.from('profiles').select('time_zone').single()).data?.time_zone as string | null) ?? DEFAULT_TIME_ZONE;
		// The most recent 12:30 am where Alice lives (within the last day).
		const clock = new Intl.DateTimeFormat('en-AU', { timeZone: tz, hour: '2-digit', minute: '2-digit', hourCycle: 'h23' });
		let at = new Date(Math.floor(Date.now() / 60_000) * 60_000);
		while (clock.format(at) !== '00:30') at = new Date(at.getTime() - 60_000);
		const calendarDay = todayIn(tz, at, '00:00');

		const cat = (await adminClient().from('categories').select('id').eq('user_id', ids.alice).limit(1).single()).data!.id;
		const h = (await adminClient().from('habits').insert({ user_id: ids.alice, name: 'I0 late habit', category_id: cat, routine: 'night' }).select('id').single()).data!.id;
		try {
			vi.useFakeTimers({ toFake: ['Date'] });
			vi.setSystemTime(at);
			expect(await tasks.todayFor(alice)).toBe(addDays(calendarDay, -1));
			expect(await habits.tickHabit(alice, h, 3)).toMatchObject({ ok: true });
			vi.useRealTimers();
			const ticks = (await adminClient().from('habit_ticks').select('day').eq('habit_id', h)).data;
			expect(ticks).toEqual([{ day: addDays(calendarDay, -1) }]);

			// With the day ending at midnight, the same moment is already the new day.
			await alice.from('profiles').update({ day_ends_at: '00:00' }).eq('id', ids.alice);
			vi.useFakeTimers({ toFake: ['Date'] });
			vi.setSystemTime(at);
			expect(await tasks.todayFor(alice)).toBe(calendarDay);
		} finally {
			vi.useRealTimers();
			await alice.from('profiles').update({ day_ends_at: '03:00' }).eq('id', ids.alice);
			await adminClient().from('habits').delete().eq('id', h);
		}
	});
});

describe('Starter habits notice your own (database)', () => {
	const clearHabits = async () => {
		await adminClient().from('habits').delete().in('user_id', [ids.alice, ids.bob]).in('name', ['Workout', 'Floss']);
	};
	beforeEach(clearHabits);
	afterAll(clearHabits);

	it('your own "Workout" is used, never a second one', async () => {
		const cat = (await adminClient().from('categories').select('id').eq('user_id', ids.alice).limit(1).single()).data!.id;
		await adminClient().from('habits').insert({ user_id: ids.alice, name: 'Workout', category_id: cat, routine: 'midday', active: false });

		expect(await habits.setLibraryHabit(alice, 'workout', true)).toMatchObject({ ok: true });
		const rows = (await alice.from('habits').select('name, routine, active, library_key').eq('name', 'Workout')).data;
		expect(rows).toEqual([{ name: 'Workout', routine: 'midday', active: true, library_key: null }]);

		expect(await habits.setLibraryHabit(alice, 'workout', false)).toMatchObject({ ok: true });
		const after = (await alice.from('habits').select('active').eq('name', 'Workout')).data;
		expect(after).toEqual([{ active: false }]);
	});

	it("Bob's habits don't count for Alice", async () => {
		const bobCat = (await adminClient().from('categories').select('id').eq('user_id', ids.bob).limit(1).single()).data!.id;
		await adminClient().from('habits').insert({ user_id: ids.bob, name: 'Floss', category_id: bobCat, routine: 'night', active: false });

		expect(await habits.setLibraryHabit(alice, 'floss', true)).toMatchObject({ ok: true });
		expect((await alice.from('habits').select('name, library_key').eq('name', 'Floss')).data).toEqual([{ name: 'Floss', library_key: 'floss' }]);
		expect((await adminClient().from('habits').select('active').eq('user_id', ids.bob).eq('name', 'Floss')).data).toEqual([{ active: false }]);
	});
});
