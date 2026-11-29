// Quick sorting: "✓ Looks right", "Accept all suggestions", and sort-then-plan.
// TEST project only.
import { beforeAll, beforeEach, describe, expect, it } from 'vitest';
import type { SupabaseClient } from '@supabase/supabase-js';
import { adminClient, ensureTestUsers, signInAs, type TestUser } from './test-supabase.ts';
import * as tasks from '../src/lib/server/tasks.ts';

let ids: Record<TestUser, string>;
let alice: SupabaseClient;
let bob: SupabaseClient;
let cats: Record<string, string>;

beforeAll(async () => {
	ids = await ensureTestUsers();
	alice = await signInAs('alice');
	bob = await signInAs('bob');
	cats = Object.fromEntries(((await alice.from('categories').select('id, name')).data ?? []).map((c) => [c.name, c.id]));
}, 60_000);

beforeEach(async () => {
	for (const id of Object.values(ids)) await adminClient().from('tasks').delete().eq('user_id', id);
});

/** A dumped item with the AI's suggestion, as the dump agent would add it. */
async function dumped(title: string, suggestion: Record<string, unknown>) {
	const { data, error } = await alice
		.from('tasks')
		.insert({ title, source: 'voice', ai_suggestion: { category_id: null, rank: null, due_date: null, quantity: null, question: null, flags: [], ...suggestion } })
		.select('id')
		.single();
	if (error) throw error;
	return data.id as string;
}
const row = async (id: string) => (await adminClient().from('tasks').select('category_id, rank, due_date, planned_for').eq('id', id).single()).data;

describe('✓ Looks right', () => {
	it('takes the AI’s category, rank and due date', async () => {
		const id = await dumped('Call accountant', { category_id: cats.Money, rank: 'important', due_date: '2026-12-04' });
		expect((await tasks.acceptSuggestion(alice, id)).ok).toBe(true);
		expect(await row(id)).toMatchObject({ category_id: cats.Money, rank: 'important', due_date: '2026-12-04' });
	});

	it('does nothing when the AI wasn’t sure (no category or no rank)', async () => {
		const id = await dumped('Something vague', { category_id: cats.Money, rank: null });
		expect((await tasks.acceptSuggestion(alice, id)).ok).toBe(false);
		expect(await row(id)).toMatchObject({ category_id: null, rank: null });
	});

	it('never overwrites what you already picked', async () => {
		const id = await dumped('Gym', { category_id: cats.Money, rank: 'less_important' });
		await tasks.updateTask(alice, id, { category_id: cats.Health });
		await tasks.acceptSuggestion(alice, id);
		expect(await row(id)).toMatchObject({ category_id: cats.Health, rank: 'less_important' });
	});

	it("Bob can't accept suggestions on Alice's items", async () => {
		const id = await dumped('Private', { category_id: cats.Money, rank: 'important' });
		expect((await tasks.acceptSuggestion(bob, id)).ok).toBe(false);
		expect(await row(id)).toMatchObject({ category_id: null, rank: null });
	});
});

describe('Accept all suggestions', () => {
	it('sorts every item the AI was sure about and leaves the rest', async () => {
		const a = await dumped('A', { category_id: cats.Home, rank: 'important' });
		const b = await dumped('B', { category_id: cats.Work, rank: 'time_sensitive' });
		const c = await dumped('C', { category_id: null, rank: 'important' });
		const r = await tasks.acceptAllSuggestions(alice);
		expect(r.message).toContain('Sorted 2 items');
		expect((await row(a))?.rank).toBe('important');
		expect((await row(b))?.rank).toBe('time_sensitive');
		expect(await row(c)).toMatchObject({ category_id: null, rank: null });
	});
});

describe('Sort and move onto a day (Plan screen)', () => {
	it('answers the two questions, then the item lands on the day', async () => {
		const id = await dumped('Book car service', {});
		const r = await tasks.sortAndPlan(alice, id, { category_id: cats.Home, rank: 'important' }, 'today');
		expect(r.ok).toBe(true);
		const today = await tasks.todayFor(alice);
		expect(await row(id)).toMatchObject({ category_id: cats.Home, rank: 'important', planned_for: today });
	});

	it('both questions are needed', async () => {
		const id = await dumped('X', {});
		expect((await tasks.sortAndPlan(alice, id, { category_id: cats.Home, rank: '' }, 'today')).ok).toBe(false);
		expect((await row(id))?.planned_for).toBeNull();
	});
});
