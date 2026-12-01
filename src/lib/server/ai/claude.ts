// The ONLY place the app talks to Claude. Every call goes through, in order:
//   1. the pause-everything switch (Phase 2)   → blocked if paused
//   2. the monthly cap (guardrail test 3)      → blocked if it could go over
//   3. the call itself (server only; the key never reaches the browser)
//   4. the cost log (add-only), by feature
// Tests pass in a pretend sender, so they never spend money.
import type { SupabaseClient } from '@supabase/supabase-js';
import { isPaused, writeLog } from '../safety/shared.ts';
import { aiModel, costUsd, worstCaseUsd } from './pricing.ts';

export interface AiRequest {
	feature: string;
	system: string;
	user: string;
	/** JSON schema the answer must follow (structured output). */
	schema: Record<string, unknown>;
	maxTokens: number;
}

export interface SenderReply {
	text: string;
	inputTokens: number;
	outputTokens: number;
	stopReason: string | null;
}

/** Sends one request to Claude. The real one uses Anthropic's package; tests use a pretend one. */
export type Sender = (model: string, req: AiRequest) => Promise<SenderReply>;

export type AiResult = { ok: true; json: unknown; costUsd: number } | { ok: false; reason: string; blocked: boolean };

/** Start of this month (UTC), when the cap resets. */
export function monthStartIso(now = new Date()): string {
	return new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), 1)).toISOString();
}

export interface Budget {
	/** This month's cap: your monthly cap plus any "+US$1 this month" boosts. */
	capUsd: number;
	/** Your usual monthly cap (0 = AI off). */
	baseCapUsd: number;
	/** Extra added this month with "+US$1 this month". */
	boostUsd: number;
	spentUsd: number;
	/** 0–100+ */
	percent: number;
	/** First of next month, when AI comes back on after a pause. */
	resetsOn: string;
	/**
	 * False when this month's spending couldn't be read. The cap then counts as
	 * reached: "can't tell" never means "$0 spent" (batch E-0, guardrail test 3).
	 */
	readable: boolean;
}

export const UNREADABLE_SPEND = "Couldn't check this month's AI spending, so the AI is paused for now. Everything else works.";

export async function budget(supabase: SupabaseClient, now = new Date()): Promise<Budget> {
	const month = monthStartIso(now).slice(0, 10);
	const [profile, usage, boosts] = await Promise.all([
		supabase.from('profiles').select('ai_monthly_cap_usd').maybeSingle(),
		supabase.from('ai_usage').select('cost_usd').gte('at', monthStartIso(now)),
		supabase.from('ai_cap_boosts').select('amount_usd').eq('month', month)
	]);
	const readable = !profile.error && !usage.error && !boosts.error && !!profile.data;
	const baseCapUsd = Number(profile.data?.ai_monthly_cap_usd ?? 0);
	// Boosts only top up an AI that's switched on; with a US$0 cap the AI stays off.
	const boostUsd = baseCapUsd > 0 ? (boosts.data ?? []).reduce((a, r) => a + Number(r.amount_usd), 0) : 0;
	const capUsd = baseCapUsd + boostUsd;
	const spentUsd = (usage.data ?? []).reduce((a, r) => a + Number(r.cost_usd), 0);
	const next = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth() + 1, 1));
	return {
		capUsd,
		baseCapUsd,
		boostUsd,
		spentUsd,
		percent: readable && capUsd > 0 ? (spentUsd / capUsd) * 100 : 100,
		resetsOn: next.toISOString().slice(0, 10),
		readable
	};
}

/**
 * "+US$1 this month": the PERSON's own control (a click on the Safety page, confirmed
 * twice). Not an agent action: it isn't on the agents' list, so no agent can raise
 * its own spending. Only tops up an AI that's switched on; Anthropic's console
 * limit is still the absolute ceiling.
 */
export async function addBoost(supabase: SupabaseClient): Promise<{ ok: boolean; message: string }> {
	const b = await budget(supabase);
	if (!b.readable) return { ok: false, message: "Couldn't check this month's AI spending. Nothing was added." };
	if (b.baseCapUsd <= 0) return { ok: false, message: 'Set a monthly cap first: with US$0 the AI is off.' };
	const { error } = await supabase.rpc('add_ai_boost');
	if (error) return { ok: false, message: 'Could not add it (at most 20 boosts a month).' };
	const after = await budget(supabase);
	await writeLog(supabase, {
		agent: 'you',
		action: 'ai.boost',
		result: 'done',
		detail: `Added US$1 to this month's AI cap (now US$${after.capUsd.toFixed(2)}).`
	});
	return { ok: true, message: `Added US$1 for this month. This month's cap is now US$${after.capUsd.toFixed(2)}.` };
}

async function logUsage(
	supabase: SupabaseClient,
	model: string,
	row: { feature: string; input_tokens?: number; output_tokens?: number; cost_usd?: number; outcome: 'ok' | 'blocked' | 'failed' }
): Promise<boolean> {
	// One retry: a cost that isn't saved would never count towards the cap.
	for (let attempt = 0; attempt < 2; attempt++) {
		const { error } = await supabase.from('ai_usage').insert({ model, ...row });
		if (!error) return true;
	}
	return false;
}

/**
 * A billed call's cost couldn't be saved, so the cap can no longer be trusted.
 * CLAUDE.md §7: stop, log, tell the person, and only they can switch it back on.
 * This only ever turns the pause ON; turning it off stays the person's own click
 * (safety/user-controls.ts). Batch E-0, guardrail test 3.
 */
async function pauseForUnsavedCost(supabase: SupabaseClient, feature: string) {
	await supabase
		.from('safety_settings')
		.update({ ai_paused: true, changed_at: new Date().toISOString() })
		.not('user_id', 'is', null);
	try {
		await writeLog(supabase, {
			agent: 'ai',
			action: feature,
			result: 'blocked',
			detail: "An AI call's cost couldn't be saved, so everything was paused to keep the spending cap honest. Switch it back on in Settings when you're ready."
		});
	} catch {
		// The pause above is what matters; the log may be unreachable for the same reason.
	}
}

export async function callClaude(supabase: SupabaseClient, req: AiRequest, send: Sender = realSender): Promise<AiResult> {
	// The model comes from the server setting; an unpriced model is refused, never guessed.
	let model: string;
	try {
		model = aiModel();
	} catch (e) {
		const reason = e instanceof Error ? e.message : 'Unknown AI model.';
		await writeLog(supabase, { agent: 'ai', action: req.feature, result: 'blocked', detail: reason.slice(0, 200) });
		return { ok: false, reason, blocked: true };
	}

	const blocked = async (reason: string): Promise<AiResult> => {
		await logUsage(supabase, model, { feature: req.feature, outcome: 'blocked' });
		await writeLog(supabase, { agent: 'ai', action: req.feature, result: 'blocked', detail: reason });
		return { ok: false, reason, blocked: true };
	};

	// 1. Pause-everything switch.
	if (await isPaused(supabase)) return blocked('Paused: the kill switch is on.');

	// 2. Monthly cap: refuse unless even the most expensive outcome fits.
	const b = await budget(supabase);
	if (!b.readable) return blocked(UNREADABLE_SPEND);
	if (b.capUsd <= 0) return blocked('AI is off: no monthly cap set yet (Safety page).');
	const worst = worstCaseUsd(model, req.system.length + req.user.length, req.maxTokens);
	if (b.spentUsd + worst > b.capUsd) {
		return blocked(`Monthly AI cap reached (US$${b.spentUsd.toFixed(2)} of US$${b.capUsd.toFixed(2)}). Back on ${b.resetsOn}.`);
	}

	// 3. The call.
	let reply: SenderReply;
	try {
		reply = await send(model, req);
	} catch (e) {
		await logUsage(supabase, model, { feature: req.feature, outcome: 'failed' });
		return { ok: false, reason: e instanceof Error ? e.message : 'The AI could not be reached.', blocked: false };
	}

	// 4. Cost log (always, even if the answer is unusable: it was still billed).
	const cost = costUsd(model, reply.inputTokens, reply.outputTokens);
	const usable = reply.stopReason === 'end_turn';
	const saved = await logUsage(supabase, model, {
		feature: req.feature,
		input_tokens: reply.inputTokens,
		output_tokens: reply.outputTokens,
		cost_usd: cost,
		outcome: usable ? 'ok' : 'failed'
	});
	if (!saved) await pauseForUnsavedCost(supabase, req.feature);
	if (!usable) {
		return { ok: false, reason: reply.stopReason === 'refusal' ? 'The AI declined this one.' : 'The answer was cut short. Try a shorter dump.', blocked: false };
	}
	try {
		return { ok: true, json: JSON.parse(reply.text), costUsd: cost };
	} catch {
		return { ok: false, reason: 'The AI’s answer wasn’t in the expected shape.', blocked: false };
	}
}

/** The real sender: Anthropic's official package, server side only. */
export const realSender: Sender = async (model, req) => {
	const { ANTHROPIC_API_KEY } = await import('$app/env/private');
	if (!ANTHROPIC_API_KEY) throw new Error('AI is off: no API key is set on the server.');
	const { default: Anthropic } = await import('@anthropic-ai/sdk');
	const client = new Anthropic({ apiKey: ANTHROPIC_API_KEY });
	const response = await client.messages.create({
		model,
		max_tokens: req.maxTokens,
		system: req.system,
		messages: [{ role: 'user', content: req.user }],
		output_config: { effort: 'low', format: { type: 'json_schema', schema: req.schema } }
	});
	const text = response.content.map((b) => (b.type === 'text' ? b.text : '')).join('');
	return {
		text,
		inputTokens: response.usage.input_tokens,
		outputTokens: response.usage.output_tokens,
		stopReason: response.stop_reason
	};
};
