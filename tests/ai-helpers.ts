// Shared helpers for the AI tests: a pretend AI (no real calls, no cost) and resets.
import type { SupabaseClient } from '@supabase/supabase-js';
import { adminClient } from './test-supabase.ts';
import type { AiRequest, Sender } from '../src/lib/server/ai/claude.ts';

/** A pretend AI that always answers with `answer`. Records every request it gets. */
export function pretendAi(answer: unknown, tokens = { input: 1000, output: 500 }) {
	const calls: AiRequest[] = [];
	const send: Sender = async (_model, req) => {
		calls.push(req);
		return { text: JSON.stringify(answer), inputTokens: tokens.input, outputTokens: tokens.output, stopReason: 'end_turn' };
	};
	return { send, calls };
}

export async function resetAi(userId: string, capUsd: number) {
	const admin = adminClient();
	await admin.from('ai_usage').delete().eq('user_id', userId);
	await admin.from('ai_cap_boosts').delete().eq('user_id', userId);
	await admin.from('activity_log').delete().eq('user_id', userId);
	await admin.from('events').delete().eq('user_id', userId);
	await admin.from('tasks').delete().eq('user_id', userId);
	await admin.from('profiles').update({ ai_monthly_cap_usd: capUsd }).eq('id', userId);
	await admin.from('safety_settings').upsert({ user_id: userId, ai_paused: false });
}

export const usageRows = async (c: SupabaseClient) =>
	(await c.from('ai_usage').select('feature, input_tokens, output_tokens, cost_usd, outcome').order('at')).data ?? [];

export const logRows = async (c: SupabaseClient) =>
	(await c.from('activity_log').select('agent, action, result, detail').order('at')).data ?? [];

export const task = (title: string, extra: Record<string, unknown> = {}) => ({
	kind: 'task',
	title,
	category: '',
	rank: '',
	due_date: '',
	day: '',
	starts: '',
	ends: '',
	estimate_minutes: 0,
	quantity: 0,
	question: '',
	said: [],
	...extra
});
