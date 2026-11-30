// Settings: values are checked by the database, and people are walled off. TEST project only.
import { beforeAll, describe, expect, it } from 'vitest';
import type { SupabaseClient } from '@supabase/supabase-js';
import { adminClient, ensureTestUsers, signInAs, type TestUser } from './test-supabase.ts';

let ids: Record<TestUser, string>;
let alice: SupabaseClient;
let bob: SupabaseClient;

beforeAll(async () => {
	ids = await ensureTestUsers();
	alice = await signInAs('alice');
	bob = await signInAs('bob');
	await adminClient()
		.from('profiles')
		.update({ theme: 'system', work_mode: 'employee', pay_cycle: 'fortnightly', pay_anchor: null, food_likes: '', food_dislikes: '' })
		.in('id', Object.values(ids));
}, 60_000);

const mine = async (c: SupabaseClient) =>
	(await c.from('profiles').select('theme, work_mode, pay_cycle, pay_anchor, food_likes, food_dislikes').single()).data;

describe('Settings', () => {
	it('start with sensible values', async () => {
		expect(await mine(alice)).toMatchObject({ theme: 'system', work_mode: 'employee', pay_cycle: 'fortnightly' });
	});

	it('save look, work mode, pay cycle and food likes', async () => {
		const { error } = await alice
			.from('profiles')
			.update({ theme: 'dark', work_mode: 'hybrid', pay_cycle: 'weekly', pay_anchor: '2026-11-27', food_likes: 'salmon', food_dislikes: 'mushrooms' })
			.eq('id', ids.alice);
		expect(error).toBeNull();
		expect(await mine(alice)).toEqual({ theme: 'dark', work_mode: 'hybrid', pay_cycle: 'weekly', pay_anchor: '2026-11-27', food_likes: 'salmon', food_dislikes: 'mushrooms' });
	});

	it('made-up values are refused by the database', async () => {
		for (const bad of [{ theme: 'neon' }, { look: 'retro' }, { work_mode: 'astronaut' }, { pay_cycle: 'daily' }, { food_likes: 'x'.repeat(1001) }]) {
			expect((await alice.from('profiles').update(bad).eq('id', ids.alice)).error).not.toBeNull();
		}
	});

	it('the look can be Sci-fi or Clean', async () => {
		expect((await alice.from('profiles').update({ look: 'clean' }).eq('id', ids.alice)).error).toBeNull();
		expect((await alice.from('profiles').select('look').single()).data?.look).toBe('clean');
		await alice.from('profiles').update({ look: 'sci-fi' }).eq('id', ids.alice);
	});

	it("Bob can't see or change Alice's settings", async () => {
		await bob.from('profiles').update({ theme: 'light', food_likes: 'hacked' }).eq('id', ids.alice);
		const r = (await adminClient().from('profiles').select('theme, food_likes').eq('id', ids.alice).single()).data;
		expect(r).toMatchObject({ theme: 'dark', food_likes: 'salmon' });
		expect((await bob.from('profiles').select('id').eq('id', ids.alice)).data).toEqual([]);
	});
});
