// Guardrail test 3: the API spending cap blocks calls once reached.
// Runs against the TEST project only, with a pretend AI (no real calls, no cost).
import { beforeAll, beforeEach, describe, expect, it } from 'vitest';
import type { SupabaseClient } from '@supabase/supabase-js';
import { adminClient, ensureTestUsers, signInAs, type TestUser } from './test-supabase.ts';
import { budget, callClaude } from '../src/lib/server/ai/claude.ts';
import { costUsd } from '../src/lib/server/ai/pricing.ts';
import { setPaused } from '../src/lib/server/safety/user-controls.ts';
import { breakTable, logRows, pretendAi, resetAi, usageRows } from './ai-helpers.ts';

let ids: Record<TestUser, string>;
let alice: SupabaseClient;
let bob: SupabaseClient;

beforeAll(async () => {
	ids = await ensureTestUsers();
	alice = await signInAs('alice');
	bob = await signInAs('bob');
}, 60_000);

beforeEach(async () => {
	await resetAi(ids.alice, 1);
	await resetAi(ids.bob, 1);
});

const req = (maxTokens = 1000) => ({ feature: 'voice_dump', system: 'x', user: 'hello', schema: { type: 'object' }, maxTokens });

describe('Guardrail 3: the spending cap blocks calls once reached', () => {
	it('under the cap: the call goes ahead and its exact cost is logged by feature', async () => {
		const ai = pretendAi({ ok: true }, { input: 2000, output: 800 });
		const r = await callClaude(alice, req(), ai.send);
		expect(r.ok).toBe(true);
		expect(ai.calls).toHaveLength(1);
		const [row] = await usageRows(alice);
		expect(row).toMatchObject({ feature: 'voice_dump', input_tokens: 2000, output_tokens: 800, outcome: 'ok' });
		expect(Number(row.cost_usd)).toBeCloseTo(costUsd('claude-haiku-5-5', 2000, 800), 8);
	});

	it('cap of US$0 (the starting value): AI is off, nothing is called', async () => {
		await adminClient().from('profiles').update({ ai_monthly_cap_usd: 0 }).eq('id', ids.alice);
		const ai = pretendAi({});
		const r = await callClaude(alice, req(), ai.send);
		expect(r).toMatchObject({ ok: false, blocked: true });
		expect(ai.calls).toHaveLength(0);
	});

	it('once the month’s spending reaches the cap, the call is blocked and logged as blocked', async () => {
		await alice.from('ai_usage').insert({ feature: 'voice_dump', model: 'claude-haiku-5-5', cost_usd: 1.0, outcome: 'ok' });
		const ai = pretendAi({});
		const r = await callClaude(alice, req(), ai.send);
		expect(r).toMatchObject({ ok: false, blocked: true });
		expect(ai.calls).toHaveLength(0);
		expect((await usageRows(alice)).at(-1)?.outcome).toBe('blocked');
		expect((await logRows(alice)).at(-1)).toMatchObject({ agent: 'ai', result: 'blocked' });
	});

	it('a call that MIGHT push spending over the cap is refused before it is made', async () => {
		// US$0.9999 spent of US$1; even a small call could go over.
		await alice.from('ai_usage').insert({ feature: 'voice_dump', model: 'claude-haiku-5-5', cost_usd: 0.9999, outcome: 'ok' });
		const ai = pretendAi({});
		expect((await callClaude(alice, req(4000), ai.send)).ok).toBe(false);
		expect(ai.calls).toHaveLength(0);
	});

	it('80% and 100% are reported for the quiet notice and the pause', async () => {
		await alice.from('ai_usage').insert({ feature: 'voice_dump', model: 'claude-haiku-5-5', cost_usd: 0.8, outcome: 'ok' });
		expect(Math.round((await budget(alice)).percent)).toBe(80);
		await alice.from('ai_usage').insert({ feature: 'voice_dump', model: 'claude-haiku-5-5', cost_usd: 0.2, outcome: 'ok' });
		expect(Math.round((await budget(alice)).percent)).toBe(100);
	});

	it('the pause-everything switch also blocks all AI', async () => {
		await setPaused(alice, true);
		const ai = pretendAi({});
		expect((await callClaude(alice, req(), ai.send)).ok).toBe(false);
		expect(ai.calls).toHaveLength(0);
	});

	it('nobody can delete or lower logged costs to sneak under the cap', async () => {
		await alice.from('ai_usage').insert({ feature: 'voice_dump', model: 'claude-haiku-5-5', cost_usd: 1.0, outcome: 'ok' });
		await alice.from('ai_usage').delete().eq('user_id', ids.alice);
		await alice.from('ai_usage').update({ cost_usd: 0 }).eq('user_id', ids.alice);
		expect((await budget(alice)).spentUsd).toBeCloseTo(1.0, 6);
	});

	it("Bob can't see Alice's AI costs, or add to her log", async () => {
		await alice.from('ai_usage').insert({ feature: 'voice_dump', model: 'claude-haiku-5-5', cost_usd: 0.5, outcome: 'ok' });
		expect(await usageRows(bob)).toEqual([]);
		const forged = await bob.from('ai_usage').insert({ user_id: ids.alice, feature: 'x', model: 'x', cost_usd: 5, outcome: 'ok' });
		expect(forged.error).not.toBeNull();
	});

	// Batch E-0 (ADD-LATER 42): the cap fails SAFE.
	it("if this month's spending can't be read, the cap counts as reached: nothing is called", async () => {
		const broken = breakTable(alice, 'ai_usage', ['select']);
		const b = await budget(broken);
		expect(b.readable).toBe(false);
		expect(b.percent).toBe(100);
		const ai = pretendAi({});
		const r = await callClaude(broken, req(), ai.send);
		expect(r).toMatchObject({ ok: false, blocked: true });
		expect(ai.calls).toHaveLength(0);
		expect((await logRows(alice)).at(-1)).toMatchObject({ agent: 'ai', result: 'blocked' });
	});

	it("if the boosts or the cap can't be read either, nothing is called", async () => {
		for (const [table, op] of [['ai_cap_boosts', 'select'], ['profiles', 'select']] as const) {
			const ai = pretendAi({});
			expect((await callClaude(breakTable(alice, table, [op]), req(), ai.send)).ok).toBe(false);
			expect(ai.calls).toHaveLength(0);
		}
	});

	it("if a billed call's cost can't be saved, everything is paused, and only the person can switch it back on", async () => {
		const ai = pretendAi({ ok: true });
		await callClaude(breakTable(alice, 'ai_usage', ['insert']), req(), ai.send);
		expect(ai.calls).toHaveLength(1);
		const { data } = await adminClient().from('safety_settings').select('ai_paused').eq('user_id', ids.alice).single();
		expect(data!.ai_paused).toBe(true);
		expect((await logRows(alice)).some((l) => l.agent === 'ai' && /couldn't be saved/.test(l.detail ?? ''))).toBe(true);
		// The next call is blocked by the pause.
		const next = pretendAi({});
		expect((await callClaude(alice, req(), next.send)).ok).toBe(false);
		expect(next.calls).toHaveLength(0);
		// Only the person's own switch turns it back on.
		expect((await setPaused(alice, false)).ok).toBe(true);
		expect((await callClaude(alice, req(), pretendAi({ ok: true }).send)).ok).toBe(true);
	});

	it("Bob's outage doesn't pause Alice", async () => {
		await callClaude(breakTable(bob, 'ai_usage', ['insert']), req(), pretendAi({ ok: true }).send);
		const { data } = await adminClient().from('safety_settings').select('user_id, ai_paused').in('user_id', [ids.alice, ids.bob]);
		expect(data!.find((r) => r.user_id === ids.alice)!.ai_paused).toBe(false);
		expect(data!.find((r) => r.user_id === ids.bob)!.ai_paused).toBe(true);
	});

	it('a failed or cut-short answer is still logged (it was still billed)', async () => {
		const send = async () => ({ text: '{', inputTokens: 100, outputTokens: 4000, stopReason: 'max_tokens' });
		const r = await callClaude(alice, req(), send);
		expect(r.ok).toBe(false);
		expect((await usageRows(alice))[0]).toMatchObject({ output_tokens: 4000, outcome: 'failed' });
	});
});
