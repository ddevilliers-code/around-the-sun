// Slice 3d: goals, the ladder rule, links, reached / missed / let go.
// Runs against the TEST project only.
import { beforeAll, beforeEach, describe, expect, it } from 'vitest';
import type { SupabaseClient } from '@supabase/supabase-js';
import { adminClient, ensureTestUsers, signInAs, type TestUser } from './test-supabase.ts';
import * as goals from '../src/lib/server/goals.ts';
import * as tasks from '../src/lib/server/tasks.ts';
import * as habits from '../src/lib/server/habits.ts';
import { addDays } from '../src/lib/recurrence.ts';

let ids: Record<TestUser, string>;
let alice: SupabaseClient;
let bob: SupabaseClient;
let aliceCats: Record<string, string>;
let bobCats: Record<string, string>;
let today: string;

const cats = async (c: SupabaseClient) =>
	Object.fromEntries(((await c.from('categories').select('id, name')).data ?? []).map((x) => [x.name, x.id]));

beforeAll(async () => {
	ids = await ensureTestUsers();
	alice = await signInAs('alice');
	bob = await signInAs('bob');
	aliceCats = await cats(alice);
	bobCats = await cats(bob);
	today = await tasks.todayFor(alice);
}, 60_000);

beforeEach(async () => {
	const admin = adminClient();
	for (const id of Object.values(ids)) {
		await admin.from('tasks').delete().eq('user_id', id);
		await admin.from('habit_ticks').delete().eq('user_id', id);
		await admin.from('habits').delete().eq('user_id', id);
		await admin.from('goal_misses').delete().eq('user_id', id);
		// Children first (they point at their parents).
		await admin.from('goals').delete().eq('user_id', id).not('parent_id', 'is', null);
		await admin.from('goals').delete().eq('user_id', id);
	}
});

async function goal(c: SupabaseClient, catMap: Record<string, string>, title: string, level: string, extra: Record<string, unknown> = {}) {
	const { data, error } = await c
		.from('goals')
		.insert({ title, level, category_id: catMap['Growth & learning'], target_date: addDays(today, 30), ...extra })
		.select('id')
		.single();
	if (error) throw error;
	return data.id as string;
}
const row = async (id: string) => (await adminClient().from('goals').select('*').eq('id', id).single()).data;

describe('Goals are walled off between people', () => {
	it("Bob can't see, edit, reach or let go Alice's goal", async () => {
		const g = await goal(alice, aliceCats, 'Run 10k', 'quarter');
		expect((await bob.from('goals').select('id').eq('id', g)).data).toEqual([]);
		expect((await goals.updateGoal(bob, g, { title: 'x', level: 'quarter', category_id: bobCats['Growth & learning'] })).ok).toBe(false);
		expect((await goals.reachGoal(bob, g)).ok).toBe(false);
		expect((await goals.letGoGoal(bob, g)).ok).toBe(false);
		expect(await row(g)).toMatchObject({ title: 'Run 10k', achieved_at: null, dropped_at: null });
	});

	it("Bob can't put his goal under Alice's goal, or link his task or habit to it", async () => {
		const g = await goal(alice, aliceCats, 'Run 10k', 'year_1');
		const under = await bob.from('goals').insert({ title: 'x', level: 'month', category_id: bobCats['Growth & learning'], target_date: today, parent_id: g });
		expect(under.error).not.toBeNull();
		const t = await bob.from('tasks').insert({ title: 'x', goal_id: g });
		expect(t.error).not.toBeNull();
		const h = await bob.from('habits').insert({ name: 'x', category_id: bobCats.Health, routine: 'morning', goal_id: g });
		expect(h.error).not.toBeNull();
	});
});

describe('The ladder rule', () => {
	it('a goal can sit under a bigger goal', async () => {
		const year = await goal(alice, aliceCats, 'Fit', 'year_1');
		expect((await goals.addGoal(alice, { title: 'Run 5k', level: 'month', category_id: aliceCats.Health, parent_id: year })).ok).toBe(true);
	});

	it('not under a same-size or smaller goal, or under itself', async () => {
		const month = await goal(alice, aliceCats, 'A', 'month');
		const r1 = await goals.addGoal(alice, { title: 'B', level: 'month', category_id: aliceCats.Health, parent_id: month });
		expect(r1).toEqual({ ok: false, message: 'A goal can only sit under a bigger goal.' });
		expect((await goals.addGoal(alice, { title: 'C', level: 'quarter', category_id: aliceCats.Health, parent_id: month })).ok).toBe(false);
		const self = await alice.from('goals').update({ parent_id: month }).eq('id', month);
		expect(self.error).not.toBeNull();
	});

	it("a bigger goal can't be shrunk below a goal that sits under it", async () => {
		const quarter = await goal(alice, aliceCats, 'Q', 'quarter');
		await goal(alice, aliceCats, 'M', 'month', { parent_id: quarter });
		const shrink = await alice.from('goals').update({ level: 'week' }).eq('id', quarter);
		expect(shrink.error).not.toBeNull();
	});

	it('a new goal gets its "by" date from its level when none is given', async () => {
		await goals.addGoal(alice, { title: 'Tomorrow thing', level: 'tomorrow', category_id: aliceCats.Admin });
		const g = (await alice.from('goals').select('target_date').single()).data;
		expect(g?.target_date).toBe(addDays(today, 1));
	});
});

describe('Linking tasks and habits', () => {
	it('link and unlink a task', async () => {
		const g = await goal(alice, aliceCats, 'G', 'month');
		const { data } = await alice.from('tasks').insert({ title: 't' }).select('id').single();
		await tasks.updateTask(alice, data!.id, { goal_id: g });
		expect((await alice.from('tasks').select('goal_id').single()).data?.goal_id).toBe(g);
		await tasks.updateTask(alice, data!.id, { goal_id: '' });
		expect((await alice.from('tasks').select('goal_id').single()).data?.goal_id).toBeNull();
	});

	it('link a habit', async () => {
		const g = await goal(alice, aliceCats, 'G', 'month');
		const r = await habits.addHabit(alice, { name: 'Stretch', category_id: aliceCats.Health, routine: 'morning', repeat_kind: 'daily', goal_id: g });
		expect(r.ok).toBe(true);
		expect((await alice.from('habits').select('goal_id').single()).data?.goal_id).toBe(g);
	});

	it("a repeating task's next copy keeps its goal", async () => {
		const g = await goal(alice, aliceCats, 'G', 'year_1');
		const { data } = await alice.from('tasks').insert({ title: 'Weekly run', rank: 'important', category_id: aliceCats.Health }).select('id').single();
		await tasks.updateTask(alice, data!.id, { due_date: today, repeat_kind: 'weekly', goal_id: g });
		await tasks.tick(alice, data!.id);
		const copy = (await alice.from('tasks').select('goal_id, due_date').is('done_at', null).single()).data;
		expect(copy).toEqual({ goal_id: g, due_date: addDays(today, 7) });
	});

	it('progress counts linked tasks', async () => {
		const g = await goal(alice, aliceCats, 'G', 'month');
		await alice.from('tasks').insert([{ title: 'a', goal_id: g }, { title: 'b', goal_id: g }]);
		const { data: t } = await alice.from('tasks').select('id').eq('title', 'a').single();
		await tasks.tick(alice, t!.id);
		const view = (await goals.loadLadder(alice)).goals.find((x) => x.id === g)!;
		expect(view.progress.parts).toEqual(['1 of 2 linked tasks done']);
	});
});

describe('Reached, missed, let go', () => {
	it('reach, then undo', async () => {
		const g = await goal(alice, aliceCats, 'G', 'month');
		expect(await goals.reachGoal(alice, g)).toMatchObject({ ok: true, undo: { kind: 'reach', id: g } });
		expect((await row(g))?.achieved_at).not.toBeNull();
		expect((await goals.reachGoal(alice, g)).ok).toBe(false); // only once
		await goals.undoGoal(alice, 'reach', g);
		expect((await row(g))?.achieved_at).toBeNull();
	});

	it('missed → new date records exactly one miss and makes it active again', async () => {
		const g = await goal(alice, aliceCats, 'G', 'week', { target_date: addDays(today, -2) });
		expect((await goals.loadLadder(alice)).goals.find((x) => x.id === g)?.status).toBe('missed');
		expect((await goals.newDate(alice, g, addDays(today, 7))).ok).toBe(true);
		const misses = (await alice.from('goal_misses').select('due_date').eq('goal_id', g)).data;
		expect(misses).toEqual([{ due_date: addDays(today, -2) }]);
		const view = (await goals.loadLadder(alice)).goals.find((x) => x.id === g)!;
		expect(view).toMatchObject({ status: 'active', misses: 1 });
	});

	it("a goal that isn't missed can't use New date, and the date can't be in the past", async () => {
		const g = await goal(alice, aliceCats, 'G', 'month');
		expect((await goals.newDate(alice, g, addDays(today, 60))).ok).toBe(false);
		const m = await goal(alice, aliceCats, 'M', 'week', { target_date: addDays(today, -2) });
		expect((await goals.newDate(alice, m, addDays(today, -1))).ok).toBe(false);
	});

	it('let go keeps the goal; nobody can hard-delete a goal or a miss', async () => {
		const g = await goal(alice, aliceCats, 'G', 'month', { target_date: addDays(today, -1) });
		await goals.newDate(alice, g, addDays(today, 3));
		await goals.letGoGoal(alice, g);
		await alice.from('goals').delete().eq('id', g);
		await alice.from('goal_misses').delete().eq('goal_id', g);
		expect((await row(g))?.dropped_at).not.toBeNull();
		expect((await adminClient().from('goal_misses').select('id').eq('goal_id', g)).data).toHaveLength(1);
	});
});
