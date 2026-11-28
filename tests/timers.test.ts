// Slice 3e: timers and learned estimates. Runs against the TEST project only.
import { beforeAll, beforeEach, describe, expect, it } from 'vitest';
import type { SupabaseClient } from '@supabase/supabase-js';
import { adminClient, ensureTestUsers, signInAs, type TestUser } from './test-supabase.ts';
import * as timers from '../src/lib/server/timers.ts';
import * as tasks from '../src/lib/server/tasks.ts';

let ids: Record<TestUser, string>;
let alice: SupabaseClient;
let bob: SupabaseClient;
let aliceCats: Record<string, string>;

beforeAll(async () => {
	ids = await ensureTestUsers();
	alice = await signInAs('alice');
	bob = await signInAs('bob');
	aliceCats = Object.fromEntries(((await alice.from('categories').select('id, name')).data ?? []).map((c) => [c.name, c.id]));
}, 60_000);

beforeEach(async () => {
	const admin = adminClient();
	for (const id of Object.values(ids)) {
		await admin.from('time_logs').delete().eq('user_id', id);
		await admin.from('tasks').delete().eq('user_id', id);
		await admin.from('habits').delete().eq('user_id', id);
	}
});

async function addTask(title: string, extra: Record<string, unknown> = {}) {
	const { data, error } = await alice.from('tasks').insert({ title, ...extra }).select('id').single();
	if (error) throw error;
	return data.id as string;
}
const running = async (c: SupabaseClient) => (await c.from('time_logs').select('id, task_id, habit_id').is('ended_at', null)).data ?? [];

/** Pretend a run happened: start/stop times set directly (test project admin only). */
async function pastRun(taskId: string, minutes: number, endedIso = new Date().toISOString()) {
	const end = Date.parse(endedIso);
	const { error } = await adminClient()
		.from('time_logs')
		.insert({ user_id: ids.alice, task_id: taskId, started_at: new Date(end - minutes * 60_000).toISOString(), ended_at: endedIso });
	if (error) throw error;
}

describe('Timers', () => {
	it('start, then stop; minutes are worked out from the times', async () => {
		const t = await addTask('Write');
		expect((await timers.startTimer(alice, { task: t })).ok).toBe(true);
		expect(await running(alice)).toEqual([expect.objectContaining({ task_id: t })]);
		const stop = await timers.stopTimer(alice);
		expect(stop.ok).toBe(true);
		expect(await running(alice)).toEqual([]);
		await pastRun(t, 25);
		const [withTime] = (await timers.timingHistory(alice)).apply([{ id: t, title: 'Write', estimate_minutes: null, quantity: null }]);
		expect(withTime.worked).toBe(25);
	});

	it('only one timer runs at a time; starting another stops the first', async () => {
		const a = await addTask('A');
		const b = await addTask('B');
		await timers.startTimer(alice, { task: a });
		await timers.startTimer(alice, { task: b });
		expect(await running(alice)).toEqual([expect.objectContaining({ task_id: b })]);
		const second = await alice.from('time_logs').insert({ task_id: a });
		expect(second.error).not.toBeNull(); // the database refuses a second running timer
	});

	it('ticking a task done stops its timer', async () => {
		const t = await addTask('A');
		await timers.startTimer(alice, { task: t });
		await tasks.tick(alice, t);
		expect(await running(alice)).toEqual([]);
	});

	it('stop, then undo: it carries on', async () => {
		const t = await addTask('A');
		await timers.startTimer(alice, { task: t });
		const { stoppedId } = await timers.stopTimer(alice);
		expect((await timers.undoStop(alice, stoppedId!)).ok).toBe(true);
		expect(await running(alice)).toHaveLength(1);
	});

	it('a habit can be timed too; a timer is for a task or a habit, never both', async () => {
		const { data: h } = await alice.from('habits').insert({ name: 'Stretch', category_id: aliceCats.Health, routine: 'morning' }).select('id').single();
		expect((await timers.startTimer(alice, { habit: h!.id })).ok).toBe(true);
		const t = await addTask('A');
		expect((await timers.startTimer(alice, { task: t, habit: h!.id })).ok).toBe(false);
		const both = await adminClient().from('time_logs').insert({ user_id: ids.alice, task_id: t, habit_id: h!.id, ended_at: new Date().toISOString() });
		expect(both.error).not.toBeNull();
	});

	it("a run can't end before it started", async () => {
		const t = await addTask('A');
		const r = await adminClient()
			.from('time_logs')
			.insert({ user_id: ids.alice, task_id: t, started_at: '2026-11-29T10:00:00Z', ended_at: '2026-11-29T09:00:00Z' });
		expect(r.error).not.toBeNull();
	});

	it('a run started by accident can be removed', async () => {
		const t = await addTask('A');
		await pastRun(t, 5);
		const { data } = await alice.from('time_logs').select('id').single();
		expect((await timers.removeRun(alice, data!.id)).ok).toBe(true);
		expect((await alice.from('time_logs').select('id')).data).toEqual([]);
	});
});

describe('Timers are walled off between people', () => {
	it("Bob can't time Alice's task, or see, stop or remove her runs", async () => {
		const t = await addTask('Alice task');
		expect((await timers.startTimer(bob, { task: t })).ok).toBe(false);
		await timers.startTimer(alice, { task: t });
		expect(await running(bob)).toEqual([]);
		await timers.stopTimer(bob); // stops only Bob's own (none)
		expect(await running(alice)).toHaveLength(1);
		const [run] = await running(alice);
		expect((await timers.removeRun(bob, run.id)).ok).toBe(false);
		expect((await timers.undoStop(bob, run.id)).ok).toBe(false);
	});

	it("Bob can't time Alice's habit", async () => {
		const { data: h } = await alice.from('habits').insert({ name: 'Stretch', category_id: aliceCats.Health, routine: 'morning' }).select('id').single();
		expect((await timers.startTimer(bob, { habit: h!.id })).ok).toBe(false);
	});
});

describe('Learned estimates from real runs', () => {
	it('a finished, timed task teaches the estimate for the next one with the same title', async () => {
		const done = await addTask('Reply to emails', { quantity: 10 });
		await pastRun(done, 20);
		await tasks.tick(alice, done);
		const next = { id: 'new', title: 'reply to  EMAILS', estimate_minutes: null, quantity: 4 };
		const [e] = (await timers.timingHistory(alice)).apply([next]);
		expect(e.estimate).toMatchObject({ minutes: 8, source: 'learned', label: '≈ 8 min · learned from 1 run' });
	});

	it('runs over 12 hours are flagged and not learned from', async () => {
		const done = await addTask('Gym');
		await pastRun(done, 13 * 60);
		await tasks.tick(alice, done);
		const [self] = (await timers.timingHistory(alice)).apply([{ id: done, title: 'Gym', estimate_minutes: null, quantity: null }]);
		expect(self.runs[0].check).toBe(true);
		expect(self.worked).toBe(0);
		expect(self.estimate.source).toBe('default');
	});

	it('your own time always wins', async () => {
		const done = await addTask('Gym');
		await pastRun(done, 50);
		await tasks.tick(alice, done);
		const [e] = (await timers.timingHistory(alice)).apply([{ id: 'x', title: 'Gym', estimate_minutes: 40, quantity: null }]);
		expect(e.estimate).toMatchObject({ minutes: 40, source: 'set' });
	});

	it('"How many" can be set and cleared', async () => {
		const t = await addTask('Emails');
		await tasks.updateTask(alice, t, { quantity: '10' });
		expect((await alice.from('tasks').select('quantity').single()).data?.quantity).toBe(10);
		expect((await tasks.updateTask(alice, t, { quantity: '0' })).ok).toBe(false);
		await tasks.updateTask(alice, t, { quantity: '' });
		expect((await alice.from('tasks').select('quantity').single()).data?.quantity).toBeNull();
	});
});
