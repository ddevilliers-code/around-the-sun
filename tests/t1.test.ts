// Batch T-1 (Dave, 17 Dec 2026): habits in your own order, split around a set time (the gym),
// and skip: not done, not a failure. Made-up habits, TEST project only.
import { beforeAll, beforeEach, describe, expect, it } from 'vitest';
import type { SupabaseClient } from '@supabase/supabase-js';
import { adminClient, ensureTestUsers, signInAs, type TestUser } from './test-supabase.ts';
import * as tasks from '../src/lib/server/tasks.ts';
import * as habits from '../src/lib/server/habits.ts';
import { loadLadder } from '../src/lib/server/goals.ts';
import { habitHistory } from '../src/lib/habit-levels.ts';
import { habitBlocks, pastBedtime } from '../src/lib/load-check.ts';
import { habitsByDay } from '../src/lib/week-board.ts';
import { dueVerySoon, sortDump, splitDated } from '../src/lib/dump-sort.ts';
import { addDays, consistency, type HabitSchedule } from '../src/lib/recurrence.ts';
import { BACKUP_TABLES } from '../src/lib/server/backup/format.ts';

const sched = (extra: Partial<HabitSchedule> = {}): HabitSchedule => ({ repeat_kind: 'daily', repeat_days: null, times_per_week: null, ...extra });
const times = { morning: '06:45', midday: '12:30', night: '22:20' };

describe('A routine splits around a habit with its own time', () => {
	const before = { name: 'Water', routine: 'morning', minutes: 20, ticked: false };
	const gym = { name: 'Gym', routine: 'morning', minutes: 45, ticked: false, at: '07:15:00' };
	const after = { name: 'Shower', routine: 'morning', minutes: 15, ticked: false };
	const show = (list: Parameters<typeof habitBlocks>[0]) => habitBlocks(list, times).blocks.map((b) => [b.title, b.starts, b.ends]).sort((a, b) => a[1].localeCompare(b[1]));

	it('what’s below the gym comes after it, what’s above stays before', () => {
		expect(show([before, gym, after])).toEqual([
			['Morning habits', '06:45', '07:05'],
			['Gym', '07:15', '08:00'],
			['Morning habits after Gym', '08:00', '08:15']
		]);
	});
	it('no gym that day (not due, or skipped): one piece, in order', () => {
		const day = habitBlocks([before, after], times).blocks;
		expect(day).toHaveLength(1);
		expect(day[0]).toMatchObject({ title: 'Morning habits', starts: '06:45', ends: '07:20' });
		expect(day[0].habits.map((h) => h.name)).toEqual(['Water', 'Shower']);
	});
	it('a routine with no start time is still counted once, as planned time', () => {
		const day = habitBlocks([before, gym, after], { morning: null });
		expect(day.untimedMinutes).toBe(35);
		expect(day.blocks.map((b) => b.title)).toEqual(['Gym']);
	});
	it('a set time earlier than the routine never pulls it forward, and a long first part pushes the rest on', () => {
		expect(show([{ ...gym, at: '05:00' }, after])[1]).toEqual(['Morning habits after Gym', '06:45', '07:00']);
		expect(show([{ ...before, minutes: 90 }, gym, after]).at(-1)).toEqual(['Morning habits after Gym', '08:15', '08:30']);
	});
	it('says how far the night runs past bedtime, and nothing when it fits', () => {
		const night = (minutes: number) => habitBlocks([{ name: 'Read', routine: 'night', minutes, ticked: false }], times).blocks;
		expect(pastBedtime(night(42), '06:30', '23:00')).toBe(2);
		expect(pastBedtime(night(40), '06:30', '23:00')).toBe(0);
		expect(pastBedtime(night(42), '06:30', '00:30')).toBe(0); // bedtime after midnight: left alone
		expect(pastBedtime([], '06:30', '23:00')).toBe(0);
	});
});

describe('A skipped day doesn’t count against you', () => {
	const today = '2026-12-17'; // a Thursday
	const since = '2026-12-14';
	it('daily: left out of the %, while a real miss still counts', () => {
		expect(consistency(sched(), ['2026-12-14', '2026-12-15'], today, since)).toBe(67);
		expect(consistency(sched(), ['2026-12-14', '2026-12-15'], today, since, ['2026-12-16'])).toBe(100);
		expect(consistency(sched(), ['2026-12-14'], today, since, ['2026-12-16'])).toBe(50);
	});
	it('every day skipped: nothing to measure, not 0%', () => {
		expect(consistency(sched(), [], today, since, ['2026-12-14', '2026-12-15', '2026-12-16'])).toBeNull();
	});
	it('chosen days and monthly', () => {
		const tue = sched({ repeat_kind: 'days', repeat_days: [2] });
		expect(consistency(tue, [], today, since)).toBe(0);
		expect(consistency(tue, [], today, since, ['2026-12-15'])).toBeNull();
		const monthly = sched({ repeat_kind: 'monthly', month_day: 15 });
		expect(consistency(monthly, [], today, since)).toBe(0);
		expect(consistency(monthly, [], today, since, ['2026-12-15'])).toBeNull();
	});
	it('times a week: a week with a skip that missed its target is left out; a met one still counts', () => {
		const three = sched({ repeat_kind: 'times_per_week', times_per_week: 3 });
		expect(consistency(three, ['2026-12-08'], today, '2026-12-07')).toBe(0);
		expect(consistency(three, ['2026-12-08'], today, '2026-12-07', ['2026-12-11'])).toBeNull();
		expect(consistency(three, ['2026-12-08', '2026-12-09', '2026-12-10'], today, '2026-12-07', ['2026-12-11'])).toBe(100);
	});
	it('a tick beats a skip on the same day, in the % and in the squares', () => {
		expect(consistency(sched(), ['2026-12-14', '2026-12-15', '2026-12-16'], today, since, ['2026-12-16'])).toBe(100);
		const cells = habitHistory(sched(), [{ day: '2026-12-15', rating: 3 }], today, since, 4, ['2026-12-15', '2026-12-16']);
		expect(cells.map((c) => c.state)).toEqual(['missed', 'done', 'skipped', 'today']);
	});
	it('a skipped day takes no time on This week', () => {
		const list = [{ id: 'a', ...sched() }, { id: 'b', ...sched({ repeat_kind: 'times_per_week', times_per_week: 2 }) }];
		const days = habitsByDay(list, [], today, '2026-12-20', [{ habit_id: 'a', day: '2026-12-18' }, { habit_id: 'b', day: today }]);
		expect([...days].map(([d, l]) => [d.slice(8), l.map((h) => h.id).join('')])).toEqual([['17', 'a'], ['18', 'b'], ['19', 'ab'], ['20', 'a']]);
	});
});

describe('Due very soon goes to the top of the Dump', () => {
	const today = '2026-12-17';
	const t = (title: string, rank: string, due_date: string | null) => ({ title, rank, due_date, created_at: '2026-12-01', category_id: null });
	const list = [t('undated', 'time_sensitive', null), t('in two weeks', 'time_sensitive', '2026-12-31'), t('tomorrow', 'less_important', '2026-12-18'), t('late', 'important', '2026-12-10')];
	it('overdue, today and tomorrow first (soonest first), whatever the rank', () => {
		expect(sortDump(list, 'urgent', [], today).map((x) => x.title)).toEqual(['late', 'tomorrow', 'in two weeks', 'undated']);
		expect(dueVerySoon({ due_date: '2026-12-19' }, today)).toBe(false);
	});
	it('they sit in the main list, not folded under “Has a date”; later dates stay there', () => {
		const s = splitDated(sortDump(list, 'urgent', [], today), today);
		expect(s.ranked.map((x) => x.title)).toEqual(['late', 'tomorrow', 'undated']);
		expect(s.dated.map((x) => x.title)).toEqual(['in two weeks']);
	});
	it('the other sorts are as before', () => {
		expect(sortDump(list, 'rank', [], today).map((x) => x.title)).toEqual(sortDump(list, 'rank').map((x) => x.title));
		expect(splitDated(list).ranked.map((x) => x.title)).toEqual(['undated']);
	});
});

describe('With the database', () => {
	let ids: Record<TestUser, string>;
	let alice: SupabaseClient;
	let bob: SupabaseClient;
	let cats: Record<string, string>;
	let today: string;
	const admin = adminClient();

	beforeAll(async () => {
		ids = await ensureTestUsers();
		alice = await signInAs('alice');
		bob = await signInAs('bob');
		cats = Object.fromEntries(((await alice.from('categories').select('id, name')).data ?? []).map((c) => [c.name, c.id]));
		today = await tasks.todayFor(alice);
	}, 60_000);
	beforeEach(async () => {
		for (const id of Object.values(ids)) {
			await admin.from('habits').delete().eq('user_id', id); // its ticks and skips go with it
			await admin.from('tasks').delete().eq('user_id', id);
		}
	});
	const add = async (name: string, extra: Record<string, unknown> = {}) => {
		const { data, error } = await alice.from('habits').insert({ name, category_id: cats.Health, routine: 'morning', ...extra }).select('id').single();
		if (error) throw error;
		return data.id as string;
	};
	const skipsOf = async () => ((await admin.from('habit_skips').select('habit_id, day').eq('user_id', ids.alice)).data ?? []) as { habit_id: string; day: string }[];
	const routines = async () => {
		const list = (await alice.from('habits').select(habits.HABIT_COLUMNS).eq('active', true).returns<habits.Habit[]>()).data ?? [];
		return habits.dueRoutines(list, await habits.loadTicks(alice, addDays(today, -7), today), today, await habits.loadSkips(alice, today, today));
	};
	const names = async () => (await routines()).flatMap((r) => r.habits.map((h) => h.habit.name));

	it('your order is saved and followed; a new habit goes at the end', async () => {
		const [a, b, c] = [await add('A', { allowance_minutes: 5 }), await add('B', { allowance_minutes: 60 }), await add('C')];
		expect(await names()).toEqual(['A', 'B', 'C']); // as added, not longest first
		expect((await habits.reorderHabits(alice, 'morning', [c, a, b])).ok).toBe(true);
		await add('New');
		expect(await names()).toEqual(['C', 'A', 'B', 'New']);
	});
	it('until you place it, a set-time habit goes last, so nothing is pushed after it by accident', async () => {
		await add('Gym', { at_time: '07:15' });
		await add('Water');
		expect(await names()).toEqual(['Water', 'Gym']);
	});
	it('only habits in that routine, and a bad order is refused', async () => {
		const night = await add('Read', { routine: 'night' });
		expect((await habits.reorderHabits(alice, 'morning', [night])).ok).toBe(false);
		expect((await habits.reorderHabits(alice, 'evening', [night])).ok).toBe(false);
		expect((await habits.reorderHabits(alice, 'night', [night, night])).ok).toBe(false);
	});

	it('skip one, then tick it: done wins and the skip is gone', async () => {
		const a = await add('A');
		expect((await habits.skipHabit(alice, a)).ok).toBe(true);
		expect((await routines())[0].habits[0]).toMatchObject({ rating: null, skipped: true });
		expect((await habits.tickHabit(alice, a, 3)).ok).toBe(true);
		expect((await routines())[0].habits[0]).toMatchObject({ rating: 3, skipped: false });
		expect(await skipsOf()).toEqual([]);
	});
	it('skipping a routine leaves ticks and other routines alone; Undo takes back only that tap', async () => {
		const [a, b, c] = [await add('A'), await add('B'), await add('C')];
		const night = await add('Read', { routine: 'night' });
		await habits.tickHabit(alice, a, 3);
		await habits.skipHabit(alice, b);
		const r = await habits.skipRoutine(alice, 'morning');
		expect(r.ok && r.undo?.kind).toBe('skip');
		expect((await skipsOf()).map((s) => s.habit_id).sort()).toEqual([b, c].sort());
		expect((await habits.undoSkips(alice, (r.ok && r.undo?.id) || '')).ok).toBe(true);
		expect((await skipsOf()).map((s) => s.habit_id)).toEqual([b]);
		expect((await alice.from('habit_ticks').select('habit_id')).data).toEqual([{ habit_id: a }]);
		// The whole day, then put it all back.
		await habits.skipRoutine(alice, 'all');
		expect((await skipsOf()).map((s) => s.habit_id).sort()).toEqual([b, c, night].sort());
		expect((await habits.skipRoutine(alice, 'all')).ok).toBe(false); // nothing left to skip
		expect((await habits.unskip(alice, 'night')).ok).toBe(true);
		expect((await skipsOf()).map((s) => s.habit_id).sort()).toEqual([b, c].sort());
		expect((await habits.unskip(alice, 'all')).ok).toBe(true);
		expect(await skipsOf()).toEqual([]);
	});
	it('a week back and a week ahead, no further; only habits due that day', async () => {
		const a = await add('A');
		await add('Other day', { repeat_kind: 'days', repeat_days: [((new Date(`${addDays(today, 2)}T00:00:00Z`).getUTCDay() + 6) % 7) + 1] });
		expect((await habits.skipRoutine(alice, 'all', addDays(today, -7))).ok).toBe(true);
		expect((await habits.skipRoutine(alice, 'all', addDays(today, 7))).ok).toBe(true);
		for (const bad of [addDays(today, 8), addDays(today, -8), 'soon']) expect((await habits.skipHabit(alice, a, bad)).ok).toBe(false);
		expect((await skipsOf()).every((s) => s.habit_id === a)).toBe(true);
		expect((await habits.skipRoutine(alice, 'evening')).ok).toBe(false);
	});
	it('a goal’s progress leaves skipped days out too', async () => {
		const goal = (await alice.from('goals').insert({ title: 'T-1 made-up goal', level: 'month', category_id: cats.Health, target_date: addDays(today, 20) }).select('id').single()).data!.id as string;
		const a = await add('A', { goal_id: goal });
		await admin.from('habits').update({ created_at: `${addDays(today, -2)}T00:00:00Z` }).eq('id', a);
		await alice.from('habit_ticks').insert({ habit_id: a, day: addDays(today, -2), rating: 3 });
		const progress = async () => (await loadLadder(alice)).goals.find((g) => g.id === goal)!.progress;
		const missed = await progress();
		await habits.skipHabit(alice, a, addDays(today, -1));
		const skipped = await progress();
		await admin.from('habits').delete().eq('id', a);
		await admin.from('goals').delete().eq('id', goal);
		expect(skipped).not.toEqual(missed);
	});

	it('Test Bob can’t see, add or take away Alice’s skips, or change her order', async () => {
		const a = await add('A');
		const r = await habits.skipHabit(alice, a);
		expect((await bob.from('habit_skips').select('id')).data).toEqual([]);
		expect((await bob.from('habit_skips').insert({ habit_id: a, day: addDays(today, 1) })).error).not.toBeNull();
		expect((await habits.skipHabit(bob, a)).ok).toBe(false);
		expect((await habits.unskip(bob, a)).ok).toBe(false);
		expect((await habits.undoSkips(bob, (r.ok && r.undo?.id) || '')).ok).toBe(false);
		expect((await habits.reorderHabits(bob, 'morning', [a])).ok).toBe(false);
		expect(await skipsOf()).toHaveLength(1);
		expect((await admin.from('habits').select('sort_order').eq('id', a).single()).data!.sort_order).toBeNull();
	});
	it('a skip can’t be edited or moved, or made for someone else', async () => {
		const a = await add('A');
		await habits.skipHabit(alice, a);
		expect((await alice.from('habit_skips').update({ day: addDays(today, 1) }).eq('habit_id', a)).error).not.toBeNull();
		expect((await alice.from('habit_skips').insert({ habit_id: a, day: addDays(today, 1), user_id: ids.bob })).error).not.toBeNull();
		expect((await alice.from('habit_skips').insert({ habit_id: a, day: today })).error?.code).toBe('23505');
	});
	it('skips are in the backup, after the habits they point at', () => {
		const t = BACKUP_TABLES.map((x) => x.name);
		expect(t.indexOf('habit_skips')).toBeGreaterThan(t.indexOf('habits'));
	});

	it('editing a monthly task in a short month keeps it on the 31st; a new date restarts it', async () => {
		const { data } = await alice.from('tasks').insert({ title: 'Month end', category_id: cats.Admin, rank: 'important', due_date: '2031-02-28', repeat_kind: 'monthly', repeat_anchor: '2031-01-31' }).select('id').single();
		const id = data!.id as string;
		const row = async () => (await alice.from('tasks').select('title, due_date, repeat_anchor').eq('id', id).single()).data!;
		expect((await tasks.updateTask(alice, id, { title: 'Month end check', due_date: '2031-02-28', repeat_kind: 'monthly' })).ok).toBe(true);
		expect(await row()).toEqual({ title: 'Month end check', due_date: '2031-02-28', repeat_anchor: '2031-01-31' });
		expect((await tasks.tick(alice, id)).ok).toBe(true);
		const next = (await alice.from('tasks').select('due_date').is('done_at', null).eq('title', 'Month end check').single()).data!;
		expect(next.due_date).toBe('2031-03-31');
		// A different date, or a different repeat, starts again from the date shown.
		await tasks.updateTask(alice, id, { due_date: '2031-02-20', repeat_kind: 'monthly' });
		expect((await row()).repeat_anchor).toBe('2031-02-20');
		await admin.from('tasks').update({ repeat_anchor: '2031-01-31' }).eq('id', id);
		await tasks.updateTask(alice, id, { due_date: '2031-02-20', repeat_kind: 'weekly' });
		expect((await row()).repeat_anchor).toBe('2031-02-20');
	});
});
