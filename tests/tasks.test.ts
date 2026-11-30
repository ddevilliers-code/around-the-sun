// Slice 3a: tasks and categories. Runs against the TEST project only.
import { beforeAll, beforeEach, describe, expect, it } from 'vitest';
import type { SupabaseClient } from '@supabase/supabase-js';
import { adminClient, ensureTestUsers, signInAs, type TestUser } from './test-supabase.ts';
import * as tasks from '../src/lib/server/tasks.ts';

let ids: Record<TestUser, string>;
let alice: SupabaseClient;
let bob: SupabaseClient;
let aliceCats: { id: string; name: string }[];
let bobCats: { id: string; name: string }[];
let today: string;

beforeAll(async () => {
	ids = await ensureTestUsers();
	alice = await signInAs('alice');
	bob = await signInAs('bob');
	aliceCats = (await alice.from('categories').select('id, name').order('position')).data ?? [];
	bobCats = (await bob.from('categories').select('id, name').order('position')).data ?? [];
	today = await tasks.todayFor(alice);
}, 60_000);

beforeEach(async () => {
	for (const id of Object.values(ids)) await adminClient().from('tasks').delete().eq('user_id', id);
});

async function newTask(client: SupabaseClient, title: string, extra: Record<string, unknown> = {}) {
	const { data, error } = await client.from('tasks').insert({ title, ...extra }).select('id').single();
	if (error) throw error;
	return data.id as string;
}
async function row(id: string) {
	const { data } = await adminClient().from('tasks').select('*').eq('id', id).single();
	return data;
}

describe('Categories', () => {
	it('everyone has the basic categories in order, with the 3 optional extras hidden (SPEC v0.8)', async () => {
		// Start from the defaults (a click-through may have switched one on).
		await adminClient().from('categories').update({ hidden: true }).eq('user_id', ids.alice).in('name', ['Pets', 'Car & transport', 'Travel']);
		const rows = (await alice.from('categories').select('name, hidden').order('position')).data ?? [];
		expect(rows.map((c) => c.name)).toEqual([
			'Work', 'Money', 'Health', 'Fitness', 'Food', 'Self-care', 'Family', 'Partner', 'Friends & social',
			'Home', 'Errands & shopping', 'Admin', 'Growth & learning', 'Creative', 'Projects',
			'Pets', 'Car & transport', 'Travel'
		]);
		expect(rows.filter((c) => c.hidden).map((c) => c.name)).toEqual(['Pets', 'Car & transport', 'Travel']);
		expect(bobCats).toHaveLength(18);
	});

	it("Alice can hide or show her own categories, but not rename them, and not touch Bob's", async () => {
		const pets = (await alice.from('categories').select('id').eq('name', 'Pets').single()).data!.id as string;
		expect((await tasks.setCategoryHidden(alice, pets, false)).ok).toBe(true);
		expect((await alice.from('categories').select('hidden').eq('id', pets).single()).data?.hidden).toBe(false);
		expect((await tasks.setCategoryHidden(alice, pets, true)).ok).toBe(true);
		expect((await alice.from('categories').select('hidden').eq('id', pets).single()).data?.hidden).toBe(true);

		// Renaming isn't allowed (only "hidden" can change).
		const r = await alice.from('categories').update({ name: 'Renamed' }).eq('id', pets);
		expect(r.error).not.toBeNull();

		// Bob's category: not found for Alice, and unchanged.
		const bobWork = bobCats.find((c) => c.name === 'Work')!.id;
		expect((await tasks.setCategoryHidden(alice, bobWork, true)).ok).toBe(false);
		expect((await adminClient().from('categories').select('hidden').eq('id', bobWork).single()).data?.hidden).toBe(false);
	});

	it("Bob can't see Alice's categories, or change any category", async () => {
		const seen = await bob.from('categories').select('id').in('id', aliceCats.map((c) => c.id));
		expect(seen.data).toEqual([]);
		await bob.from('categories').update({ name: 'hacked' }).eq('id', bobCats[0].id);
		expect((await bob.from('categories').select('name').eq('id', bobCats[0].id).single()).data?.name).toBe('Work');
	});
});

describe('Tasks are walled off between people', () => {
	it("Bob can't see, change, tick or delete Alice's task", async () => {
		const id = await newTask(alice, 'Alice secret');
		expect((await bob.from('tasks').select('id').eq('id', id)).data).toEqual([]);
		expect((await tasks.updateTask(bob, id, { title: 'hacked' })).ok).toBe(false);
		expect((await tasks.tick(bob, id)).ok).toBe(false);
		expect((await tasks.remove(bob, id)).ok).toBe(false);
		await bob.from('tasks').delete().eq('id', id);
		const r = await row(id);
		expect(r).toMatchObject({ title: 'Alice secret', done_at: null, deleted_at: null });
	});

	it("Bob can't file a task under Alice's category, on create or on edit", async () => {
		const create = await bob.from('tasks').insert({ title: 'x', category_id: aliceCats[0].id });
		expect(create.error).not.toBeNull();
		const id = await newTask(bob, 'Bob task');
		expect((await tasks.updateTask(bob, id, { category_id: aliceCats[0].id })).ok).toBe(false);
		expect((await row(id))?.category_id).toBeNull();
	});

	it('nobody can create a task for someone else, or hard-delete one', async () => {
		const forged = await bob.from('tasks').insert({ title: 'x', user_id: ids.alice });
		expect(forged.error).not.toBeNull();
		const id = await newTask(alice, 'keep me');
		await alice.from('tasks').delete().eq('id', id);
		expect(await row(id)).not.toBeNull();
	});
});

describe('Capture, sort and edit', () => {
	it('capture lands in To sort (no category, no rank)', async () => {
		expect((await tasks.capture(alice, '  Ring   the dentist ')).ok).toBe(true);
		const { data } = await alice.from('tasks').select('title, category_id, rank');
		expect(data).toEqual([{ title: 'Ring the dentist', category_id: null, rank: null }]);
	});

	it('empty or too-long titles are refused', async () => {
		expect((await tasks.capture(alice, '   ')).ok).toBe(false);
		expect((await tasks.capture(alice, 'x'.repeat(201))).ok).toBe(false);
	});

	it('editing title, category, rank and due date works', async () => {
		const id = await newTask(alice, 'old');
		const r = await tasks.updateTask(alice, id, {
			title: 'new', category_id: aliceCats[2].id, rank: 'important', due_date: '2026-12-24'
		});
		expect(r.ok).toBe(true);
		expect(await row(id)).toMatchObject({
			title: 'new', category_id: aliceCats[2].id, rank: 'important', due_date: '2026-12-24'
		});
	});

	it('a made-up rank is refused', async () => {
		const id = await newTask(alice, 'x');
		expect((await tasks.updateTask(alice, id, { rank: 'whenever' })).ok).toBe(false);
	});
});

describe('Today and the frog', () => {
	it('Do today puts it on today; Not today takes it off and removes the crown', async () => {
		const id = await newTask(alice, 'x');
		await tasks.planToday(alice, id);
		expect((await row(id))?.planned_for).toBe(today);
		await tasks.crownFrog(alice, id);
		await tasks.takeOffToday(alice, id);
		expect(await row(id)).toMatchObject({ planned_for: null, is_frog: false });
	});

	it('only one frog per day: crowning another moves the crown', async () => {
		const a = await newTask(alice, 'a', { planned_for: today });
		const b = await newTask(alice, 'b', { planned_for: today });
		await tasks.crownFrog(alice, a);
		expect((await tasks.crownFrog(alice, b)).ok).toBe(true);
		expect((await row(a))?.is_frog).toBe(false);
		expect((await row(b))?.is_frog).toBe(true);
		await alice.from('tasks').update({ is_frog: true }).eq('id', a);
		expect((await row(a))?.is_frog).toBe(false);
	});

	it('a task not on a day cannot be the frog', async () => {
		const id = await newTask(alice, 'x');
		expect((await tasks.crownFrog(alice, id)).ok).toBe(false);
	});

	it('only one little frog per day, and never frog and little frog at once', async () => {
		const a = await newTask(alice, 'a', { planned_for: today });
		const b = await newTask(alice, 'b', { planned_for: today });
		expect((await alice.from('tasks').update({ is_little_frog: true }).eq('id', a)).error).toBeNull();
		expect((await alice.from('tasks').update({ is_little_frog: true }).eq('id', b)).error).not.toBeNull();
		expect((await alice.from('tasks').update({ is_frog: true }).eq('id', a)).error).not.toBeNull();
	});

	it('estimate, quantity and goal columns exist with sensible limits', async () => {
		expect((await alice.from('tasks').insert({ title: 'x', estimate_minutes: 30, quantity: 10 })).error).toBeNull();
		expect((await alice.from('tasks').insert({ title: 'x', quantity: 0 })).error).not.toBeNull();
		expect((await alice.from('tasks').insert({ title: 'x', estimate_minutes: 5000 })).error).not.toBeNull();
		// goal_id isn't writable until goals exist (slice 3d).
		expect((await alice.from('tasks').insert({ title: 'x', goal_id: crypto.randomUUID() })).error).not.toBeNull();
	});
});

describe('Undo', () => {
	it('undo after tick puts it back as not done', async () => {
		const id = await newTask(alice, 'x', { planned_for: today });
		const r = await tasks.tick(alice, id);
		expect(r).toMatchObject({ ok: true, undo: { kind: 'tick', id } });
		expect((await row(id))?.done_at).not.toBeNull();
		expect((await tasks.undo(alice, 'tick', id)).ok).toBe(true);
		expect(await row(id)).toMatchObject({ done_at: null, planned_for: today });
	});

	it('delete hides it everywhere; undo brings it back exactly as it was', async () => {
		const id = await newTask(alice, 'x', { planned_for: today, rank: 'important', category_id: aliceCats[0].id });
		await tasks.crownFrog(alice, id);
		const before = await row(id);
		expect((await tasks.remove(alice, id)).ok).toBe(true);
		const visible = await alice.from('tasks').select('id').is('deleted_at', null);
		expect(visible.data).toEqual([]);
		expect((await tasks.undo(alice, 'delete', id)).ok).toBe(true);
		expect(await row(id)).toEqual(before);
	});

	it('undoing a deleted frog after another task took the crown brings it back without the crown', async () => {
		const a = await newTask(alice, 'a', { planned_for: today });
		const b = await newTask(alice, 'b', { planned_for: today });
		await tasks.crownFrog(alice, a);
		await tasks.remove(alice, a);
		await tasks.crownFrog(alice, b);
		expect((await tasks.undo(alice, 'delete', a)).ok).toBe(true);
		expect(await row(a)).toMatchObject({ deleted_at: null, is_frog: false });
		expect((await row(b))?.is_frog).toBe(true);
	});

	it("Bob can't undo on Alice's tasks", async () => {
		const id = await newTask(alice, 'x');
		await tasks.remove(alice, id);
		expect((await tasks.undo(bob, 'delete', id)).ok).toBe(false);
		expect((await row(id))?.deleted_at).not.toBeNull();
	});
});

describe('Day order (drag to reorder, batch A)', () => {
	it('saves your order, and only on your own tasks for that day', async () => {
		const a = await newTask(alice, 'First', { planned_for: today });
		const b = await newTask(alice, 'Second', { planned_for: today });
		const c = await newTask(alice, 'Third', { planned_for: today });
		expect((await tasks.reorderDay(alice, today, [c, a, b])).ok).toBe(true);
		const rows = (await alice.from('tasks').select('id, day_order').in('id', [a, b, c])).data ?? [];
		expect(Object.fromEntries(rows.map((r) => [r.id, r.day_order]))).toEqual({ [c]: 0, [a]: 1, [b]: 2 });

		// Bob can't reorder Alice's tasks.
		expect((await tasks.reorderDay(bob, today, [b, a])).ok).toBe(false);
		expect((await row(b)).day_order).toBe(2);
	});

	it('refuses nonsense', async () => {
		expect((await tasks.reorderDay(alice, 'tuesday', [])).ok).toBe(false);
		expect((await tasks.reorderDay(alice, today, ['not-an-id'])).ok).toBe(false);
		const a = await newTask(alice, 'Twice', { planned_for: today });
		expect((await tasks.reorderDay(alice, today, [a, a])).ok).toBe(false);
	});
});

describe('Dated tasks on the Calendar (batch D-2)', () => {
	it("due, planned and coming repeats show on their days; Bob never sees Alice's", async () => {
		const due = await newTask(alice, 'Henry meeting', { due_date: '2027-02-10' });
		const planned = await newTask(alice, 'Hang out with Dad', { planned_for: '2027-02-12' });
		const weekly = await newTask(alice, 'Bins out', { due_date: '2027-02-02', repeat_kind: 'weekly', repeat_anchor: '2027-02-02' });
		const items = await tasks.calendarTasks(alice, '2027-02-01', '2027-02-28');
		const byKey = items.map((i) => `${i.task.id === due ? 'henry' : i.task.id === planned ? 'dad' : i.task.id === weekly ? 'bins' : '?'}:${i.day}:${i.kind}`);
		expect(byKey).toEqual(expect.arrayContaining(['henry:2027-02-10:due', 'dad:2027-02-12:planned', 'bins:2027-02-02:due', 'bins:2027-02-09:repeat', 'bins:2027-02-23:repeat']));
		expect(await tasks.calendarTasks(bob, '2027-02-01', '2027-02-28')).toEqual([]);
	});

	it('"+ Task" on a day saves the due date; a bad date is refused', async () => {
		expect((await tasks.capture(alice, 'Book venue', '2027-03-05')).ok).toBe(true);
		expect((await alice.from('tasks').select('due_date').eq('title', 'Book venue').single()).data?.due_date).toBe('2027-03-05');
		expect((await tasks.capture(alice, 'Bad', 'next friday')).ok).toBe(false);
	});
});

