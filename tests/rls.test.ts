// Guardrail test 7: one user can't see (or change) another user's data.
// Runs against the TEST project only (see test-supabase.ts).
import { beforeAll, describe, expect, it } from 'vitest';
import type { SupabaseClient } from '@supabase/supabase-js';
import {
	adminClient,
	anonClient,
	ensureTestUsers,
	signInAs,
	TEST_USERS,
	type TestUser
} from './test-supabase.ts';

let ids: Record<TestUser, string>;
let alice: SupabaseClient;
let bob: SupabaseClient;

beforeAll(async () => {
	ids = await ensureTestUsers();
	alice = await signInAs('alice');
	bob = await signInAs('bob');
}, 60_000);

async function aliceProfileAsAdmin() {
	const { data, error } = await adminClient()
		.from('profiles')
		.select('*')
		.eq('id', ids.alice)
		.single();
	if (error) throw error;
	return data;
}

describe('Guardrail 7: users are walled off from each other', () => {
	it('Alice can read her own profile', async () => {
		const { data, error } = await alice.from('profiles').select('id, display_name');
		expect(error).toBeNull();
		expect(data).toEqual([{ id: ids.alice, display_name: TEST_USERS.alice.display_name }]);
	});

	it('Alice can update her own profile (the lock is not just "deny everything")', async () => {
		const { data, error } = await alice
			.from('profiles')
			.update({ display_name: 'Alice edited' })
			.eq('id', ids.alice)
			.select();
		expect(error).toBeNull();
		expect(data).toHaveLength(1);
		await adminClient()
			.from('profiles')
			.update({ display_name: TEST_USERS.alice.display_name })
			.eq('id', ids.alice);
	});

	it("Bob sees only his own profile, never Alice's", async () => {
		const all = await bob.from('profiles').select('id');
		expect(all.error).toBeNull();
		expect(all.data).toEqual([{ id: ids.bob }]);

		const targeted = await bob.from('profiles').select('id').eq('id', ids.alice);
		expect(targeted.data).toEqual([]);
	});

	it("Bob cannot change Alice's profile", async () => {
		const { data } = await bob
			.from('profiles')
			.update({ display_name: 'hacked' })
			.eq('id', ids.alice)
			.select();
		expect(data ?? []).toHaveLength(0);
		expect((await aliceProfileAsAdmin()).display_name).toBe(TEST_USERS.alice.display_name);
	});

	it("Bob cannot delete Alice's profile", async () => {
		const { data } = await bob.from('profiles').delete().eq('id', ids.alice).select();
		expect(data ?? []).toHaveLength(0);
		expect((await aliceProfileAsAdmin()).id).toBe(ids.alice);
	});

	it('Bob cannot create a profile pretending to be someone else', async () => {
		const { error } = await bob
			.from('profiles')
			.insert({ id: crypto.randomUUID(), display_name: 'impostor' });
		expect(error).not.toBeNull();
	});

	it('A logged-out visitor sees nothing', async () => {
		const { data } = await anonClient().from('profiles').select('id');
		expect(data ?? []).toHaveLength(0);
	});
});

describe('Guardrail 7: every table has row-level security switched on', () => {
	it('no table in the app database is missing RLS', async () => {
		const { data, error } = await adminClient().rpc('tables_without_rls');
		expect(error).toBeNull();
		expect(data).toEqual([]);
	});

	it('ordinary users cannot run the database check themselves', async () => {
		const { error } = await bob.rpc('tables_without_rls');
		expect(error).not.toBeNull();
	});
});
