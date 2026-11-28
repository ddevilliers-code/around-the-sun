// Small helpers used by both the agent gate and the user's own controls.
import type { SupabaseClient } from '@supabase/supabase-js';

export type LogResult = 'done' | 'blocked' | 'proposed' | 'confirmed' | 'rejected' | 'failed';

/** Writes one line to the user's activity log. Throws if it can't, because an unlogged action must not happen. */
export async function writeLog(
	supabase: SupabaseClient,
	entry: { agent: string; action: string; result: LogResult; detail?: string }
): Promise<void> {
	const { error } = await supabase.from('activity_log').insert({
		agent: entry.agent.slice(0, 40),
		action: entry.action.slice(0, 80),
		result: entry.result,
		detail: entry.detail?.slice(0, 500) ?? null
	});
	if (error) throw new Error(`Could not write to the activity log: ${error.message}`);
}

/**
 * Is the kill switch on? If the answer can't be read for any reason, the answer
 * is "yes, paused": when in doubt, agents stay stopped.
 */
export async function isPaused(supabase: SupabaseClient): Promise<boolean> {
	const { data, error } = await supabase.from('safety_settings').select('ai_paused').maybeSingle();
	if (error || !data) return true;
	return data.ai_paused !== false;
}
