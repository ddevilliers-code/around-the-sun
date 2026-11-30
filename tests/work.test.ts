// Batch C part 1: work blocks, repeats, tucking tasks in, ticking. TEST project only.
import { beforeAll, beforeEach, describe, expect, it } from 'vitest';
import type { SupabaseClient } from '@supabase/supabase-js';
import { adminClient, ensureTestUsers, signInAs, type TestUser } from './test-supabase.ts';
import * as work from '../src/lib/server/work.ts';
import { addDays, weekday } from '../src/lib/recurrence.ts';

let ids: Record<TestUser, string>;
let alice: SupabaseClient;
let bob: SupabaseClient;
const start = '2027-03-03'; // a Wednesday, far enough ahead to be clear of other tests

beforeAll(async () => {
	ids = await ensureTestUsers();
	alice = await signInAs('alice');
	bob = await signInAs('bob');
}, 60_000);

beforeEach(async () => {
	const admin = adminClient();
	for (const id of Object.values(ids)) {
		await admin.from('tasks').delete().eq('user_id', id);
		await admin.from('work_blocks').delete().eq('user_id', id);
		await admin.from('work_series').delete().eq('user_id', id);
	}
});

const blocks = async (c: SupabaseClient) =>
	((await c.from('work_blocks').select('id, day, title, done_at, deleted_at').order('day')).data ?? []) as {
		id: string;
		day: string;
		title: string;
		done_at: string | null;
		deleted_at: string | null;
	}[];
const live = async (c: SupabaseClient) => (await blocks(c)).filter((b) => !b.deleted_at);

async function newTask(c: SupabaseClient, title: string, day: string) {
	const { data, error } = await c.from('tasks').insert({ title, planned_for: day }).select('id').single();
	if (error) throw error;
	return data.id as string;
}

describe('Adding blocks', () => {
	it('a one-off shift with set times, and a length-only block', async () => {
		expect((await work.addBlock(alice, { kind: 'shift', day: start, timing: 'times', starts: '09:00', ends: '17:00' })).ok).toBe(true);
		expect((await work.addBlock(alice, { kind: 'own', day: start, timing: 'length', hours: '3', mins: '0' })).ok).toBe(true);
		const rows = (await alice.from('work_blocks').select('kind, title, starts, ends, minutes').order('kind')).data ?? [];
		expect(rows).toEqual([
			{ kind: 'own', title: 'Work', starts: null, ends: null, minutes: 180 },
			{ kind: 'shift', title: 'Shift', starts: '09:00:00', ends: '17:00:00', minutes: null }
		]);
	});

	it('refuses nonsense', async () => {
		expect((await work.addBlock(alice, { kind: 'boss', day: start, timing: 'length', hours: '1' })).ok).toBe(false);
		expect((await work.addBlock(alice, { kind: 'shift', day: start, timing: 'times', starts: '17:00', ends: '09:00' })).ok).toBe(false);
		expect((await work.addBlock(alice, { kind: 'own', day: start, timing: 'length', hours: '0', mins: '2' })).ok).toBe(false);
		expect(await blocks(alice)).toEqual([]);
	});
});

describe('Repeats (the roster)', () => {
	it('weekly on Wed + Thu fills in ahead, and is safe to fill twice', async () => {
		const r = await work.addBlock(alice, { kind: 'shift', day: start, timing: 'times', starts: '09:00', ends: '17:00', repeat: 'weekly', weekdays: ['3', '4'] });
		expect(r.ok).toBe(true);
		const first = await live(alice);
		expect(first.slice(0, 4).map((b) => b.day)).toEqual([start, '2027-03-04', '2027-03-10', '2027-03-11']);
		expect(first.every((b) => [3, 4].includes(weekday(b.day)))).toBe(true);
		await work.ensureRoster(alice, start, addDays(start, 56));
		expect((await live(alice)).length).toBe(first.length); // no doubles
	});

	it('delete one day only: it stays gone when the roster fills in again', async () => {
		await work.addBlock(alice, { kind: 'shift', day: start, timing: 'times', starts: '09:00', ends: '17:00', repeat: 'weekly', weekdays: ['3'] });
		const target = (await live(alice)).find((b) => b.day === '2027-03-10')!;
		expect((await work.deleteBlock(alice, target.id, 'one')).ok).toBe(true);
		await work.ensureRoster(alice, start, addDays(start, 56));
		const days = (await live(alice)).map((b) => b.day);
		expect(days).not.toContain('2027-03-10');
		expect(days).toContain('2027-03-17');
	});

	it('delete this and all later ones: the repeat ends', async () => {
		await work.addBlock(alice, { kind: 'shift', day: start, timing: 'times', starts: '09:00', ends: '17:00', repeat: 'weekly', weekdays: ['3'] });
		const target = (await live(alice)).find((b) => b.day === '2027-03-17')!;
		expect((await work.deleteBlock(alice, target.id, 'later')).ok).toBe(true);
		await work.ensureRoster(alice, start, addDays(start, 120));
		expect((await live(alice)).map((b) => b.day)).toEqual([start, '2027-03-10']);
	});

	it('monthly on the 31st uses the last day of shorter months', async () => {
		await work.addBlock(alice, { kind: 'own', day: '2027-01-31', timing: 'length', hours: '2', repeat: 'monthly' });
		await work.ensureRoster(alice, '2027-01-01', '2027-04-30');
		expect((await live(alice)).map((b) => b.day).slice(0, 4)).toEqual(['2027-01-31', '2027-02-28', '2027-03-31', '2027-04-30']);
	});
});

describe('Walled off between people', () => {
	it("Bob can't see, change, tick or delete Alice's blocks", async () => {
		await work.addBlock(alice, { kind: 'shift', day: start, timing: 'times', starts: '09:00', ends: '17:00' });
		const [b] = await live(alice);
		expect(await blocks(bob)).toEqual([]);
		expect((await work.updateBlock(bob, b.id, { kind: 'own', day: start, timing: 'length', hours: '1' })).ok).toBe(false);
		expect((await work.tickBlock(bob, b.id)).ok).toBe(false);
		expect((await work.deleteBlock(bob, b.id)).ok).toBe(false);
		const row = (await adminClient().from('work_blocks').select('kind, done_at, deleted_at').eq('id', b.id).single()).data;
		expect(row).toEqual({ kind: 'shift', done_at: null, deleted_at: null });
	});

	it("Bob can't tuck his task into Alice's block, or move Alice's task", async () => {
		await work.addBlock(alice, { kind: 'shift', day: start, timing: 'times', starts: '09:00', ends: '17:00' });
		const [b] = await live(alice);
		const bobTask = await newTask(bob, 'Bob task', start);
		const aliceTask = await newTask(alice, 'Alice task', start);
		expect((await work.nestTask(bob, bobTask, b.id)).ok).toBe(false);
		const direct = await bob.from('tasks').update({ block_id: b.id }).eq('id', bobTask);
		expect(direct.error).not.toBeNull(); // the database refuses someone else's block
		expect((await work.nestTask(bob, aliceTask, b.id)).ok).toBe(false);
		expect((await adminClient().from('tasks').select('block_id').eq('id', aliceTask).single()).data?.block_id).toBeNull();
	});
});

describe('Tucking tasks in and ticking the block', () => {
	it('only a task on the same day can go in; ticking sends the unticked ones to the Dump', async () => {
		await work.addBlock(alice, { kind: 'shift', day: start, timing: 'times', starts: '09:00', ends: '17:00' });
		const [b] = await live(alice);
		const a = await newTask(alice, 'Email the boss', start);
		const c = await newTask(alice, 'Order stock', start);
		const other = await newTask(alice, 'Other day', addDays(start, 1));
		expect((await work.nestTask(alice, a, b.id)).ok).toBe(true);
		expect((await work.nestTask(alice, c, b.id)).ok).toBe(true);
		expect((await work.nestTask(alice, other, b.id)).ok).toBe(false);

		await alice.from('tasks').update({ done_at: new Date().toISOString() }).eq('id', a);
		expect((await work.tickBlock(alice, b.id)).ok).toBe(true);

		const rows = Object.fromEntries(
			((await adminClient().from('tasks').select('id, planned_for, block_id, done_at').in('id', [a, c])).data ?? []).map((t) => [t.id, t])
		);
		expect(rows[a]).toMatchObject({ planned_for: start, block_id: b.id }); // done one stays
		expect(rows[a].done_at).not.toBeNull();
		expect(rows[c]).toMatchObject({ planned_for: null, block_id: null, done_at: null }); // back to the Dump
		expect((await live(alice))[0].done_at).not.toBeNull();
		expect((await work.untickBlock(alice, b.id)).ok).toBe(true);
	});

	it('deleting a block lets its tasks out onto the same day', async () => {
		await work.addBlock(alice, { kind: 'own', day: start, timing: 'length', hours: '2' });
		const [b] = await live(alice);
		const t = await newTask(alice, 'Invoice', start);
		await work.nestTask(alice, t, b.id);
		await work.deleteBlock(alice, b.id);
		const row = (await adminClient().from('tasks').select('planned_for, block_id').eq('id', t).single()).data;
		expect(row).toEqual({ planned_for: start, block_id: null });
	});
});
