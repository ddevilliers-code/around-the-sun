// Slice 3b: habits, habit ticks, repeating tasks and the delete button.
// Runs against the TEST project only.
import { beforeAll, beforeEach, describe, expect, it } from 'vitest';
import type { SupabaseClient } from '@supabase/supabase-js';
import { adminClient, ensureTestUsers, signInAs, type TestUser } from './test-supabase.ts';
import * as tasks from '../src/lib/server/tasks.ts';
import * as habits from '../src/lib/server/habits.ts';
import { addMonths, habitDueOn } from '../src/lib/recurrence.ts';

let ids: Record<TestUser, string>;
let alice: SupabaseClient;
let bob: SupabaseClient;
let aliceCats: Record<string, string>;
let bobCats: Record<string, string>;
let today: string;

const catMap = async (c: SupabaseClient) =>
	Object.fromEntries(((await c.from('categories').select('id, name')).data ?? []).map((x) => [x.name, x.id]));

beforeAll(async () => {
	ids = await ensureTestUsers();
	alice = await signInAs('alice');
	bob = await signInAs('bob');
	aliceCats = await catMap(alice);
	bobCats = await catMap(bob);
	today = await tasks.todayFor(alice);
}, 60_000);

beforeEach(async () => {
	const admin = adminClient();
	for (const id of Object.values(ids)) {
		await admin.from('habit_ticks').delete().eq('user_id', id);
		await admin.from('habits').delete().eq('user_id', id);
		await admin.from('tasks').delete().eq('user_id', id);
	}
});

async function newHabit(client: SupabaseClient, cats: Record<string, string>, extra: Record<string, unknown> = {}) {
	const { data, error } = await client
		.from('habits')
		.insert({ name: 'Stretch', category_id: cats.Health, routine: 'morning', ...extra })
		.select('id')
		.single();
	if (error) throw error;
	return data.id as string;
}
const ticksOf = async (habitId: string) =>
	(await adminClient().from('habit_ticks').select('day, rating').eq('habit_id', habitId)).data ?? [];

describe('Habits are walled off between people', () => {
	it("Bob can't see, change or switch off Alice's habit", async () => {
		const id = await newHabit(alice, aliceCats);
		expect((await bob.from('habits').select('id').eq('id', id)).data).toEqual([]);
		expect((await habits.updateHabit(bob, id, { name: 'x', category_id: bobCats.Health, routine: 'night' })).ok).toBe(false);
		expect((await habits.setHabitActive(bob, id, false)).ok).toBe(false);
		const row = (await adminClient().from('habits').select('name, active').eq('id', id).single()).data;
		expect(row).toEqual({ name: 'Stretch', active: true });
	});

	it("Bob can't tick, re-rate or untick Alice's habit, or see her ticks", async () => {
		const id = await newHabit(alice, aliceCats);
		await habits.tickHabit(alice, id, 2);
		expect((await habits.tickHabit(bob, id, 1)).ok).toBe(false);
		expect((await habits.untickHabit(bob, id)).ok).toBe(false);
		expect((await bob.from('habit_ticks').select('id').eq('habit_id', id)).data).toEqual([]);
		expect(await ticksOf(id)).toEqual([{ day: today, rating: 2 }]);
	});

	it("Bob can't put a habit under Alice's category", async () => {
		const r = await bob.from('habits').insert({ name: 'x', category_id: aliceCats.Health, routine: 'morning' });
		expect(r.error).not.toBeNull();
	});

	it("Bob can't delete Alice's habit, even with its name", async () => {
		const id = await newHabit(alice, aliceCats);
		expect((await habits.deleteHabit(bob, id, 'Stretch')).ok).toBe(false);
		await bob.from('habits').delete().eq('id', id);
		expect((await adminClient().from('habits').select('id').eq('id', id)).data).toHaveLength(1);
	});
});

describe('Deleting a habit (batch B)', () => {
	it('needs the confirm name; then it goes for good with its ticks and timed runs', async () => {
		const admin = adminClient();
		const id = await newHabit(alice, aliceCats);
		await habits.tickHabit(alice, id, 3);
		await admin.from('time_logs').insert({ user_id: ids.alice, habit_id: id, ended_at: new Date().toISOString() });

		expect((await habits.deleteHabit(alice, id, 'stretch')).ok).toBe(false); // wrong name: not deleted
		expect((await habits.deleteHabit(alice, id, '')).ok).toBe(false);
		expect((await admin.from('habits').select('id').eq('id', id)).data).toHaveLength(1);

		const r = await habits.deleteHabit(alice, id, 'Stretch');
		expect(r).toMatchObject({ ok: true });
		expect((await admin.from('habits').select('id').eq('id', id)).data).toEqual([]);
		expect(await ticksOf(id)).toEqual([]);
		expect((await admin.from('time_logs').select('id').eq('habit_id', id)).data).toEqual([]);
	});

	it('switching off still keeps the habit and its history', async () => {
		const id = await newHabit(alice, aliceCats);
		await habits.tickHabit(alice, id, 1);
		expect((await habits.setHabitActive(alice, id, false)).ok).toBe(true);
		expect(await ticksOf(id)).toHaveLength(1);
	});
});

describe('Habits due today, grouped (Today and the nightly review)', () => {
	it("groups by routine and carries today's level", async () => {
		const a = await newHabit(alice, aliceCats, { name: 'Floss', routine: 'night' });
		await newHabit(alice, aliceCats, { name: 'Water', routine: 'morning' });
		await habits.tickHabit(alice, a, 2);
		const list = (await alice.from('habits').select(habits.HABIT_COLUMNS).returns<habits.Habit[]>()).data ?? [];
		const ticks = await habits.loadTicks(alice, today, today);
		const groups = habits.dueRoutines(list, ticks, today);
		expect(groups.map((g) => [g.value, g.habits.map((x) => [x.habit.name, x.rating])])).toEqual([
			['morning', [['Water', null]]],
			['night', [['Floss', 2]]]
		]);
	});
});

describe('Habit ticks', () => {
	it('tick with a rating, change the rating, untick', async () => {
		const id = await newHabit(alice, aliceCats);
		expect((await habits.tickHabit(alice, id, 1)).ok).toBe(true);
		expect((await habits.tickHabit(alice, id, 3)).ok).toBe(true);
		expect(await ticksOf(id)).toEqual([{ day: today, rating: 3 }]); // still one tick
		expect((await habits.untickHabit(alice, id)).ok).toBe(true);
		expect(await ticksOf(id)).toEqual([]);
	});

	it('only one tick per habit per day', async () => {
		const id = await newHabit(alice, aliceCats);
		await alice.from('habit_ticks').insert({ habit_id: id, day: today, rating: 2 });
		const second = await alice.from('habit_ticks').insert({ habit_id: id, day: today, rating: 3 });
		expect(second.error).not.toBeNull();
	});

	it('only ratings 1–3 are allowed', async () => {
		const id = await newHabit(alice, aliceCats);
		expect((await habits.tickHabit(alice, id, 4)).ok).toBe(false);
		expect((await alice.from('habit_ticks').insert({ habit_id: id, day: today, rating: 0 })).error).not.toBeNull();
	});

	it('switching a habit off keeps its ticks; switching back on carries on', async () => {
		const id = await newHabit(alice, aliceCats);
		await habits.tickHabit(alice, id, 2);
		await habits.setHabitActive(alice, id, false);
		expect(await ticksOf(id)).toHaveLength(1);
		await habits.setHabitActive(alice, id, true);
		expect((await alice.from('habits').select('active').eq('id', id).single()).data?.active).toBe(true);
	});
});

describe('Starter library and habit settings', () => {
	it('switching a starter habit on adds it once; off and on again reuses it', async () => {
		expect((await habits.setLibraryHabit(alice, 'floss', true)).ok).toBe(true);
		await habits.setLibraryHabit(alice, 'floss', false);
		await habits.setLibraryHabit(alice, 'floss', true);
		const rows = (await alice.from('habits').select('name, routine, active, library_key')).data;
		expect(rows).toEqual([{ name: 'Floss', routine: 'night', active: true, library_key: 'floss' }]);
	});

	it('settings are checked: days need at least one day, times a week 1–6', async () => {
		const base = { name: 'Gym', category_id: aliceCats.Health, routine: 'midday' };
		expect((await habits.addHabit(alice, { ...base, repeat_kind: 'days', repeat_days: [] })).ok).toBe(false);
		expect((await habits.addHabit(alice, { ...base, repeat_kind: 'times_per_week', times_per_week: 9 })).ok).toBe(false);
		expect((await habits.addHabit(alice, { ...base, repeat_kind: 'days', repeat_days: ['1', '3', '5'] })).ok).toBe(true);
		const row = (await alice.from('habits').select('repeat_kind, repeat_days').single()).data;
		expect(row).toEqual({ repeat_kind: 'days', repeat_days: [1, 3, 5] });
	});
});

describe('Repeating tasks', () => {
	async function repeatingTask(kind: string, due: string, days: string[] = []) {
		const { data } = await alice.from('tasks').insert({ title: 'Pay rent', rank: 'important', category_id: aliceCats.Money }).select('id').single();
		const id = data!.id as string;
		const r = await tasks.updateTask(alice, id, { due_date: due, repeat_kind: kind, repeat_days: days });
		if (!r.ok) throw new Error(r.message);
		return id;
	}
	const open = async () =>
		(await alice.from('tasks').select('id, title, due_date, repeat_kind, repeat_anchor, repeated_from').is('deleted_at', null).is('done_at', null)).data ?? [];

	it('ticking makes exactly one next copy, with the right date', async () => {
		const id = await repeatingTask('monthly', today);
		const r = await tasks.tick(alice, id);
		expect(r.ok).toBe(true);
		expect(await open()).toEqual([
			expect.objectContaining({ title: 'Pay rent', due_date: addMonths(today, 1), repeat_kind: 'monthly', repeat_anchor: today, repeated_from: id })
		]);
	});

	it('ticking twice does not make two copies', async () => {
		const id = await repeatingTask('weekly', today);
		await tasks.tick(alice, id);
		expect((await tasks.tick(alice, id)).ok).toBe(false);
		expect(await open()).toHaveLength(1);
	});

	it('undo un-ticks the original and removes the copy', async () => {
		const id = await repeatingTask('daily', today);
		await tasks.tick(alice, id);
		expect((await tasks.undo(alice, 'tick', id)).ok).toBe(true);
		const rows = await open();
		expect(rows.map((r) => r.id)).toEqual([id]);
	});

	it('"Doesn’t repeat" stops it', async () => {
		const id = await repeatingTask('weekly', today);
		await tasks.updateTask(alice, id, { repeat_kind: '' });
		await tasks.tick(alice, id);
		expect(await open()).toEqual([]);
	});

	it('a repeat with no due date starts today', async () => {
		const { data } = await alice.from('tasks').insert({ title: 'Water plants' }).select('id').single();
		await tasks.updateTask(alice, data!.id, { repeat_kind: 'weekly' });
		const row = (await alice.from('tasks').select('due_date, repeat_anchor').eq('id', data!.id).single()).data;
		expect(row).toEqual({ due_date: today, repeat_anchor: today });
	});

	it("Bob can't tick Alice's repeating task (and no copy appears)", async () => {
		const id = await repeatingTask('daily', today);
		expect((await tasks.tick(bob, id)).ok).toBe(false);
		const { error } = await bob.rpc('tick_task', { p_id: id, p_next_due: '2030-01-01' });
		expect(error).not.toBeNull();
		expect(await open()).toHaveLength(1);
		expect((await adminClient().from('tasks').select('id').eq('user_id', ids.bob)).data).toEqual([]);
	});

	it('the next date can never be before the current due date', async () => {
		const id = await repeatingTask('daily', today);
		const { error } = await alice.rpc('tick_task', { p_id: id, p_next_due: '2000-01-01' });
		expect(error).not.toBeNull();
	});
});

describe('Delete button', () => {
	it('deleting hides the task, undo brings it back', async () => {
		const { data } = await alice.from('tasks').insert({ title: 'x' }).select('id').single();
		const id = data!.id as string;
		expect(await tasks.remove(alice, id)).toMatchObject({ ok: true, undo: { kind: 'delete', id } });
		expect((await alice.from('tasks').select('id').is('deleted_at', null)).data).toEqual([]);
		await tasks.undo(alice, 'delete', id);
		expect((await alice.from('tasks').select('id').is('deleted_at', null)).data).toEqual([{ id }]);
	});
});

describe('Make this a habit, and the Workout starter (batch D-1)', () => {
	it('turns your task into a habit with the days and time you picked; the task leaves, Undo brings it back', async () => {
		const { data: t } = await alice.from('tasks').insert({ title: 'Gym session', category_id: aliceCats.Fitness }).select('id').single();
		const r = await habits.habitFromTask(alice, t!.id, { routine: 'morning', repeat_kind: 'days', repeat_days: ['1', '2', '3', '4', '5'], allowance_minutes: '90' });
		expect(r.ok).toBe(true);
		const h = (await alice.from('habits').select('name, category_id, routine, repeat_kind, repeat_days, allowance_minutes').eq('name', 'Gym session').single()).data;
		expect(h).toEqual({ name: 'Gym session', category_id: aliceCats.Fitness, routine: 'morning', repeat_kind: 'days', repeat_days: [1, 2, 3, 4, 5], allowance_minutes: 90 });
		expect((await adminClient().from('tasks').select('deleted_at').eq('id', t!.id).single()).data?.deleted_at).not.toBeNull();
		expect((await tasks.undo(alice, 'delete', t!.id)).ok).toBe(true);
		expect((await adminClient().from('tasks').select('deleted_at').eq('id', t!.id).single()).data?.deleted_at).toBeNull();
	});

	it("refuses bad days or routines, and Bob can't turn Alice's task into a habit", async () => {
		const { data: t } = await alice.from('tasks').insert({ title: 'Stretch more' }).select('id').single();
		expect((await habits.habitFromTask(alice, t!.id, { routine: 'never', repeat_kind: 'daily' })).ok).toBe(false);
		expect((await habits.habitFromTask(alice, t!.id, { routine: 'night', repeat_kind: 'days', repeat_days: ['9'] })).ok).toBe(false);
		expect((await habits.habitFromTask(bob, t!.id, { routine: 'night', repeat_kind: 'daily' })).ok).toBe(false);
		expect((await adminClient().from('habits').select('id').eq('name', 'Stretch more')).data).toEqual([]);
	});

	it('Workout: Fitness, 90 min, Monday to Friday only', async () => {
		expect((await habits.setLibraryHabit(alice, 'workout', true)).ok).toBe(true);
		const h = (await alice.from('habits').select(habits.HABIT_COLUMNS).eq('library_key', 'workout').single<habits.Habit>()).data!;
		expect(h).toMatchObject({ name: 'Workout', category_id: aliceCats.Fitness, allowance_minutes: 90, repeat_kind: 'days', repeat_days: [1, 2, 3, 4, 5] });
		expect(habitDueOn(h, '2026-11-30', [])).toBe(true); // Monday
		expect(habitDueOn(h, '2026-12-05', [])).toBe(false); // Saturday
	});
});

