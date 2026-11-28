// Guardrail tests 1, 2 and 5 (CLAUDE.md §9). Runs against the TEST project only.
import { beforeAll, beforeEach, describe, expect, it } from 'vitest';
import type { SupabaseClient } from '@supabase/supabase-js';
import { adminClient, ensureTestUsers, signInAs, type TestUser } from './test-supabase.ts';
import { createGate } from '../src/lib/server/safety/gate.ts';
import { ACTIONS, AGENTS } from '../src/lib/server/safety/registry.ts';
import {
	confirmProposal,
	rejectProposal,
	runConfirmed,
	setPaused
} from '../src/lib/server/safety/user-controls.ts';

let ids: Record<TestUser, string>;
let alice: SupabaseClient;
let bob: SupabaseClient;

beforeAll(async () => {
	ids = await ensureTestUsers();
	alice = await signInAs('alice');
	bob = await signInAs('bob');
}, 60_000);

// Fresh start for every test: switch off pause, clear old proposals and log lines.
beforeEach(async () => {
	const admin = adminClient();
	for (const id of Object.values(ids)) {
		await admin.from('safety_settings').upsert({ user_id: id, ai_paused: false });
		await admin.from('proposals').delete().eq('user_id', id);
		await admin.from('activity_log').delete().eq('user_id', id);
	}
});

async function aliceLog() {
	const { data, error } = await alice.from('activity_log').select('agent, action, result, detail').order('at');
	if (error) throw error;
	return data;
}
const doneRuns = async (action: string) =>
	(await aliceLog()).filter((e) => e.action === action && e.result === 'done').length;

async function proposalStatus(id: string) {
	const { data } = await adminClient().from('proposals').select('status').eq('id', id).single();
	return data?.status;
}

async function propose(action: string) {
	const r = await createGate(alice, 'practice').run(action);
	if (r.status !== 'proposed') throw new Error(`expected a proposal, got ${r.status}`);
	return r.proposalId;
}

describe('Guardrail 1: an agent stays in its own area', () => {
	it('an agent can do its own read-only action', async () => {
		const r = await createGate(alice, 'practice').run('practice.say_hello');
		expect(r.status).toBe('done');
	});

	it("an agent is blocked from another agent's action, and it's logged", async () => {
		const r = await createGate(alice, 'practice').run('practice_neighbour.say_hello');
		expect(r.status).toBe('blocked');
		expect(await aliceLog()).toEqual([
			expect.objectContaining({ agent: 'practice', action: 'practice_neighbour.say_hello', result: 'blocked' })
		]);
	});

	it('an unknown action (e.g. a calendar delete) is blocked', async () => {
		for (const action of ['calendar.delete_event', 'toString', '__proto__', '']) {
			const r = await createGate(alice, 'practice').run(action);
			expect(r.status).toBe('blocked');
		}
	});

	it('an agent cannot switch the kill switch back on through the gate', async () => {
		await setPaused(alice, true);
		for (const action of ['safety.resume', 'safety.pause', 'proposals.confirm']) {
			expect((await createGate(alice, 'practice').run(action)).status).toBe('blocked');
		}
		const { data } = await alice.from('safety_settings').select('ai_paused').single();
		expect(data?.ai_paused).toBe(true);
	});

	it('the list of agents and actions is locked and cannot be changed while running', () => {
		expect(Object.isFrozen(ACTIONS)).toBe(true);
		expect(Object.isFrozen(AGENTS)).toBe(true);
		for (const def of Object.values(ACTIONS)) expect(Object.isFrozen(def)).toBe(true);
		expect(() => {
			(ACTIONS as Record<string, unknown>)['practice.anything'] = {};
		}).toThrow();
		expect(() => {
			(ACTIONS['practice.pretend_delete'] as { risk: string }).risk = 'read';
		}).toThrow();
	});

	it("a gate's agent identity can't be swapped for another agent", () => {
		const gate = createGate(alice, 'practice');
		expect(() => {
			(gate as { agent: string }).agent = 'practice_neighbour';
		}).toThrow();
		expect(Object.keys(gate).sort()).toEqual(['agent', 'run']);
	});
});

describe('Guardrail 2: risky actions are blocked without confirmation', () => {
	it('a "change" action only makes a proposal; nothing runs', async () => {
		const id = await propose('practice.pretend_change');
		expect(await proposalStatus(id)).toBe('pending');
		expect(await doneRuns('practice.pretend_change')).toBe(0);
	});

	it('a "change" action runs once after one OK', async () => {
		const id = await propose('practice.pretend_change');
		expect((await confirmProposal(alice, id, 1)).ok).toBe(true);
		expect(await proposalStatus(id)).toBe('done');
		expect(await doneRuns('practice.pretend_change')).toBe(1);
	});

	it('a destructive action does NOT run after one OK, and does after the second', async () => {
		const id = await propose('practice.pretend_delete');
		await confirmProposal(alice, id, 1);
		expect(await proposalStatus(id)).toBe('pending');
		expect(await doneRuns('practice.pretend_delete')).toBe(0);

		await confirmProposal(alice, id, 2);
		expect(await proposalStatus(id)).toBe('done');
		expect(await doneRuns('practice.pretend_delete')).toBe(1);
	});

	it('a double-click cannot count as two OKs', async () => {
		const id = await propose('practice.pretend_delete');
		await confirmProposal(alice, id, 1);
		expect((await confirmProposal(alice, id, 1)).ok).toBe(false);
		const { error } = await alice.rpc('confirm_proposal', { p_id: id, p_step: 3 });
		expect(error).not.toBeNull();
		expect(await doneRuns('practice.pretend_delete')).toBe(0);
	});

	it('one OK = one run: a confirmed action cannot be replayed', async () => {
		const id = await propose('practice.pretend_change');
		await confirmProposal(alice, id, 1);
		expect((await runConfirmed(alice, id)).ok).toBe(false);
		expect((await alice.rpc('claim_proposal', { p_id: id })).error).not.toBeNull();
		expect(await doneRuns('practice.pretend_change')).toBe(1);
	});

	it('a rejected proposal can never run', async () => {
		const id = await propose('practice.pretend_change');
		await rejectProposal(alice, id);
		expect((await confirmProposal(alice, id, 1)).ok).toBe(false);
		expect((await runConfirmed(alice, id)).ok).toBe(false);
		expect(await doneRuns('practice.pretend_change')).toBe(0);
	});

	it('an expired proposal can never run (silence is not a yes)', async () => {
		const id = await propose('practice.pretend_change');
		await adminClient().from('proposals').update({ expires_at: new Date(Date.now() - 1000).toISOString() }).eq('id', id);
		expect((await confirmProposal(alice, id, 1)).ok).toBe(false);
		expect(await doneRuns('practice.pretend_change')).toBe(0);
	});

	it("Bob can't confirm, reject or run Alice's proposal", async () => {
		const id = await propose('practice.pretend_change');
		expect((await confirmProposal(bob, id, 1)).ok).toBe(false);
		expect((await rejectProposal(bob, id)).ok).toBe(false);
		expect((await runConfirmed(bob, id)).ok).toBe(false);
		expect(await proposalStatus(id)).toBe('pending');
	});

	it('a proposal cannot be made pre-approved, or approved by editing it directly', async () => {
		const sneaky = await alice.from('proposals').insert({
			agent: 'practice', action: 'practice.pretend_delete', summary: 'x',
			confirmations_needed: 1, confirmations_given: 2, status: 'confirmed'
		});
		expect(sneaky.error).not.toBeNull();

		const id = await propose('practice.pretend_delete');
		await alice.from('proposals').update({ status: 'confirmed', confirmations_given: 2 }).eq('id', id);
		expect(await proposalStatus(id)).toBe('pending');
	});

	it('a destructive action saved as needing only one OK still needs two', async () => {
		// Pretend something saved it wrongly: the locked list still decides.
		const { data } = await alice.from('proposals').insert({
			agent: 'practice', action: 'practice.pretend_delete', summary: 'x', confirmations_needed: 1
		}).select('id').single();
		const id = data!.id as string;
		await confirmProposal(alice, id, 1);
		expect(await doneRuns('practice.pretend_delete')).toBe(0);
	});
});

describe('Guardrail 5: the kill switch stops everything; only the user can restart', () => {
	it('when paused, every agent action is blocked, even read-only ones', async () => {
		await setPaused(alice, true);
		for (const action of Object.keys(ACTIONS)) {
			const agent = ACTIONS[action].agent as 'practice' | 'practice_neighbour';
			expect((await createGate(alice, agent).run(action)).status).toBe('blocked');
		}
		const { count } = await alice.from('proposals').select('id', { count: 'exact', head: true });
		expect(count).toBe(0);
		expect((await aliceLog()).filter((e) => e.result === 'done' && e.agent !== 'you')).toEqual([]);
	});

	it('when paused, even an action you already confirmed is held back', async () => {
		const id = await propose('practice.pretend_change');
		await setPaused(alice, true);
		const r = await confirmProposal(alice, id, 1);
		expect(r.ok).toBe(false);
		expect(await proposalStatus(id)).toBe('confirmed');
		expect(await doneRuns('practice.pretend_change')).toBe(0);

		// After the user resumes, it can run (once).
		await setPaused(alice, false);
		expect((await runConfirmed(alice, id)).ok).toBe(true);
		expect(await doneRuns('practice.pretend_change')).toBe(1);
	});

	it('only the user can resume, and pausing and resuming are logged', async () => {
		await setPaused(alice, true);
		expect((await setPaused(alice, false)).ok).toBe(true);
		expect((await createGate(alice, 'practice').run('practice.say_hello')).status).toBe('done');
		const actions = (await aliceLog()).map((e) => `${e.agent}:${e.action}`);
		expect(actions).toEqual(expect.arrayContaining(['you:safety.pause', 'you:safety.resume']));
	});

	it("Bob can't see, pause or resume Alice's switch", async () => {
		await setPaused(alice, true);
		await bob.from('safety_settings').update({ ai_paused: false }).eq('user_id', ids.alice);
		const { data } = await adminClient().from('safety_settings').select('ai_paused').eq('user_id', ids.alice).single();
		expect(data?.ai_paused).toBe(true);
		const seen = await bob.from('safety_settings').select('user_id');
		expect(seen.data).toEqual([{ user_id: ids.bob }]);
	});

	it('if the switch cannot be read, agents treat it as paused', async () => {
		await adminClient().from('safety_settings').delete().eq('user_id', ids.alice);
		expect((await createGate(alice, 'practice').run('practice.say_hello')).status).toBe('blocked');
	});
});

describe('The activity log can be trusted', () => {
	it('nobody can edit or delete log entries, not even their owner', async () => {
		await createGate(alice, 'practice').run('practice.say_hello');
		await alice.from('activity_log').update({ result: 'blocked' }).eq('user_id', ids.alice);
		await alice.from('activity_log').delete().eq('user_id', ids.alice);
		expect(await aliceLog()).toEqual([expect.objectContaining({ action: 'practice.say_hello', result: 'done' })]);
	});

	it("Bob can't read Alice's log or proposals, or write into her log", async () => {
		await propose('practice.pretend_change');
		expect((await bob.from('activity_log').select('id').eq('user_id', ids.alice)).data).toEqual([]);
		expect((await bob.from('proposals').select('id').eq('user_id', ids.alice)).data).toEqual([]);
		const forged = await bob.from('activity_log').insert({ user_id: ids.alice, agent: 'x', action: 'x', result: 'done' });
		expect(forged.error).not.toBeNull();
	});
});
