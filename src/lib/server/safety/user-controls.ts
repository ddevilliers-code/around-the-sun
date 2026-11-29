// The USER's own controls: confirm, reject, run a confirmed proposal, and the
// kill switch. Only the Safety page (the user's own clicks) uses this file.
// Agents are never given these functions; they only get a gate (gate.ts).
import type { SupabaseClient } from '@supabase/supabase-js';
import { confirmationsNeeded, findAction } from './registry.ts';
import { isPaused, writeLog } from './shared.ts';

export type ControlResult = { ok: true; message: string } | { ok: false; message: string };

interface ProposalRow {
	id: string;
	agent: string;
	action: string;
	params: Record<string, unknown>;
	confirmations_needed: number;
	confirmations_given: number;
	status: string;
}

/** One confirmation step. When the last step is given, the action runs straight away. */
export async function confirmProposal(
	supabase: SupabaseClient,
	id: string,
	step: number
): Promise<ControlResult> {
	const { data, error } = await supabase.rpc('confirm_proposal', { p_id: id, p_step: step });
	if (error || !data) return { ok: false, message: `Could not confirm: ${error?.message ?? 'no reply'}` };
	const p = data as ProposalRow;
	await writeLog(supabase, {
		agent: p.agent,
		action: p.action,
		result: 'confirmed',
		detail: `You gave OK ${step} of ${p.confirmations_needed}.`
	});
	if (p.status !== 'confirmed') return { ok: true, message: 'First OK given. One more step to go.' };
	return runConfirmed(supabase, id);
}

export async function rejectProposal(supabase: SupabaseClient, id: string): Promise<ControlResult> {
	const { data, error } = await supabase.rpc('reject_proposal', { p_id: id });
	if (error || !data) return { ok: false, message: `Could not reject: ${error?.message ?? 'no reply'}` };
	const p = data as ProposalRow;
	await writeLog(supabase, { agent: p.agent, action: p.action, result: 'rejected', detail: 'You said no.' });
	return { ok: true, message: 'Rejected. Nothing was done.' };
}

/** Runs a proposal the user has fully confirmed. Checks everything again first. */
export async function runConfirmed(supabase: SupabaseClient, id: string): Promise<ControlResult> {
	const { data: p, error } = await supabase
		.from('proposals')
		.select('id, agent, action, params, confirmations_needed, confirmations_given, status')
		.eq('id', id)
		.maybeSingle<ProposalRow>();
	if (error || !p) return { ok: false, message: 'Proposal not found.' };

	const blocked = async (reason: string): Promise<ControlResult> => {
		await writeLog(supabase, { agent: p.agent, action: p.action, result: 'blocked', detail: reason });
		return { ok: false, message: reason };
	};

	// Kill switch is checked again right before running, even after your OK.
	if (await isPaused(supabase)) return blocked('Paused: the kill switch is on. It will not run until you resume.');

	// The locked list decides, not the saved proposal: same area, and enough OKs for its risk.
	const def = findAction(p.action);
	if (!def || def.agent !== p.agent) return blocked('Not allowed: action is not in this agent’s area.');
	const needed = Math.max(confirmationsNeeded(def.risk), p.confirmations_needed);
	if (p.status !== 'confirmed' || p.confirmations_given < needed) return blocked('Not fully confirmed.');

	// Claim it: this succeeds only once, so one OK = one run.
	const claim = await supabase.rpc('claim_proposal', { p_id: id });
	if (claim.error) return blocked('Already run or no longer allowed.');

	let ok = true;
	let message: string;
	try {
		const out = await def.run(p.params ?? {}, { supabase });
		message = typeof out === 'string' ? out : out.note;
	} catch (e) {
		ok = false;
		message = e instanceof Error ? e.message : 'Unknown error';
	}
	await supabase.rpc('finish_proposal', { p_id: id, p_ok: ok });
	await writeLog(supabase, { agent: p.agent, action: p.action, result: ok ? 'done' : 'failed', detail: message });
	return { ok, message };
}

/** The kill switch. Only the user's own click on the Safety page calls this. */
export async function setPaused(supabase: SupabaseClient, paused: boolean): Promise<ControlResult> {
	const { data, error } = await supabase
		.from('safety_settings')
		.update({ ai_paused: paused, changed_at: new Date().toISOString() })
		.not('user_id', 'is', null)
		.select('ai_paused');
	if (error || !data || data.length !== 1) {
		return { ok: false, message: 'Could not change the switch. Agents stay as they were.' };
	}
	await writeLog(supabase, {
		agent: 'you',
		action: paused ? 'safety.pause' : 'safety.resume',
		result: 'done',
		detail: paused ? 'You paused all AI and syncs.' : 'You switched AI and syncs back on.'
	});
	return { ok: true, message: paused ? 'Paused. All agents are stopped.' : 'Resumed.' };
}
