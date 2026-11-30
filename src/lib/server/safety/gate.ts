// THE GATE: the one door every agent action must go through.
// Agents are handed a gate and nothing else. A gate can only ask to run an
// action. It cannot confirm, reject, or touch the kill switch: those live in
// user-controls.ts and are only reachable from the user's own clicks.
import type { SupabaseClient } from '@supabase/supabase-js';
import { confirmationsNeeded, findAction, type AgentId } from './registry.ts';
import { isPaused, writeLog } from './shared.ts';

export type GateResult =
	| { status: 'done'; message: string; id?: string }
	| { status: 'proposed'; proposalId: string; confirmationsNeeded: 1 | 2 }
	| { status: 'blocked'; reason: string }
	| { status: 'failed'; reason: string };

export interface Gate {
	readonly agent: AgentId;
	run(action: string, params?: Record<string, unknown>): Promise<GateResult>;
}

/**
 * Makes the gate for one agent. The agent's identity is fixed here and can't
 * be changed later, so an agent can't pretend to be another one.
 */
export function createGate(supabase: SupabaseClient, agent: AgentId): Gate {
	async function run(action: string, params: Record<string, unknown> = {}): Promise<GateResult> {
		const block = async (reason: string): Promise<GateResult> => {
			await writeLog(supabase, { agent, action, result: 'blocked', detail: reason });
			return { status: 'blocked', reason };
		};

		// 1. Kill switch first.
		if (await isPaused(supabase)) return block('Paused: the kill switch is on.');

		// 2. Is this a known action, in this agent's own area?
		const def = findAction(action);
		if (!def) return block('Unknown action: not on the list of allowed actions.');
		if (def.agent !== agent) return block(`Outside its area: only the ${def.agent} agent may do this.`);

		// 3. A standing (approved-once) job: runs only while your approval covers exactly what it touches.
		if (def.risk === 'standing') {
			const why = def.standing ? await def.standing(params, { supabase }) : 'No approval rule for this job.';
			if (why) return block(why);
		}

		// 3a. Read-only (or covered by your standing approval): runs straight away.
		const needed = confirmationsNeeded(def.risk);
		if (needed === 0) {
			try {
				const out = await def.run(params, { supabase });
				const message = typeof out === 'string' ? out : out.note;
				await writeLog(supabase, { agent, action, result: 'done', detail: message });
				return { status: 'done', message, id: typeof out === 'string' ? undefined : out.id };
			} catch (e) {
				const reason = e instanceof Error ? e.message : 'Unknown error';
				await writeLog(supabase, { agent, action, result: 'failed', detail: reason });
				return { status: 'failed', reason };
			}
		}

		// 3b. Anything else becomes a proposal that waits for the user.
		const { data, error } = await supabase
			.from('proposals')
			.insert({ agent, action, params, summary: def.describe, confirmations_needed: needed })
			.select('id')
			.single();
		if (error || !data) {
			const reason = `Could not save the proposal: ${error?.message ?? 'no reply'}`;
			await writeLog(supabase, { agent, action, result: 'failed', detail: reason });
			return { status: 'failed', reason };
		}
		await writeLog(supabase, {
			agent,
			action,
			result: 'proposed',
			detail: `Waiting for ${needed === 2 ? 'two OKs' : 'your OK'}.`
		});
		return { status: 'proposed', proposalId: data.id, confirmationsNeeded: needed };
	}

	return Object.freeze({ agent, run });
}
