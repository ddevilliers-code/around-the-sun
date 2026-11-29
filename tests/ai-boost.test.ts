// "+US$1 this month": adds US$1 to the AI cap for the current month only.
// TEST project only, pretend AI (no cost).
import { beforeAll, beforeEach, describe, expect, it } from 'vitest';
import type { SupabaseClient } from '@supabase/supabase-js';
import { adminClient, ensureTestUsers, signInAs, type TestUser } from './test-supabase.ts';
import { addBoost, budget, callClaude, monthStartIso } from '../src/lib/server/ai/claude.ts';
import { createGate } from '../src/lib/server/safety/gate.ts';
import { logRows, pretendAi, resetAi } from './ai-helpers.ts';

let ids: Record<TestUser, string>;
let alice: SupabaseClient;
let bob: SupabaseClient;

beforeAll(async () => {
	ids = await ensureTestUsers();
	alice = await signInAs('alice');
	bob = await signInAs('bob');
}, 60_000);

beforeEach(async () => {
	await resetAi(ids.alice, 13);
	await resetAi(ids.bob, 13);
});

const thisMonth = () => monthStartIso().slice(0, 10);
const lastMonth = () => {
	const now = new Date();
	return new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth() - 1, 1)).toISOString().slice(0, 10);
};

describe('+US$1 this month', () => {
	it('adds US$1 to this month’s cap, and it’s logged', async () => {
		expect((await addBoost(alice)).ok).toBe(true);
		expect(await budget(alice)).toMatchObject({ baseCapUsd: 13, boostUsd: 1, capUsd: 14 });
		expect((await logRows(alice)).at(-1)).toMatchObject({ agent: 'you', action: 'ai.boost', result: 'done' });
	});

	it('only counts for the month it was added: last month’s boosts don’t carry over', async () => {
		await adminClient().from('ai_cap_boosts').insert({ user_id: ids.alice, month: lastMonth(), amount_usd: 1 });
		expect((await budget(alice)).capUsd).toBe(13);
	});

	it('the extra dollar lets through a call that the usual cap would block', async () => {
		await alice.from('ai_usage').insert({ feature: 'voice_dump', model: 'claude-haiku-5-5', cost_usd: 13, outcome: 'ok' });
		const ai = pretendAi({ ok: true });
		const req = { feature: 'voice_dump', system: 'x', user: 'hi', schema: { type: 'object' }, maxTokens: 1000 };
		expect((await callClaude(alice, req, ai.send)).ok).toBe(false);
		await addBoost(alice);
		expect((await callClaude(alice, req, ai.send)).ok).toBe(true);
	});

	it('with a US$0 cap (AI off), a boost is refused and AI stays off', async () => {
		await adminClient().from('profiles').update({ ai_monthly_cap_usd: 0 }).eq('id', ids.alice);
		expect((await addBoost(alice)).ok).toBe(false);
		expect((await budget(alice)).capUsd).toBe(0);
	});

	it('boosts can’t be edited, removed, back-dated or made bigger than US$1', async () => {
		await addBoost(alice);
		await alice.from('ai_cap_boosts').delete().eq('user_id', ids.alice);
		await alice.from('ai_cap_boosts').update({ amount_usd: 100 }).eq('user_id', ids.alice);
		expect((await budget(alice)).capUsd).toBe(14);
		expect((await alice.from('ai_cap_boosts').insert({ amount_usd: 50 })).error).not.toBeNull();
		expect((await alice.from('ai_cap_boosts').insert({ month: lastMonth() })).error).not.toBeNull();
		expect((await alice.from('ai_cap_boosts').insert({ month: '2030-01-01' })).error).not.toBeNull();
	});

	it('at most 20 boosts a month', async () => {
		const rows = Array.from({ length: 20 }, () => ({ user_id: ids.alice, month: thisMonth(), amount_usd: 1 }));
		await adminClient().from('ai_cap_boosts').insert(rows);
		expect((await addBoost(alice)).ok).toBe(false);
		expect((await budget(alice)).boostUsd).toBe(20);
	});

	it("Bob can't see Alice's boosts or add one for her", async () => {
		await addBoost(alice);
		expect((await bob.from('ai_cap_boosts').select('id')).data).toEqual([]);
		expect((await bob.from('ai_cap_boosts').insert({ user_id: ids.alice })).error).not.toBeNull();
		expect((await budget(alice)).boostUsd).toBe(1);
	});

	it('no agent can raise its own spending: "boost" isn’t on any agent’s list', async () => {
		for (const agent of ['dump', 'practice'] as const) {
			expect((await createGate(alice, agent).run('ai.boost')).status).toBe('blocked');
		}
		expect((await budget(alice)).boostUsd).toBe(0);
	});
});
