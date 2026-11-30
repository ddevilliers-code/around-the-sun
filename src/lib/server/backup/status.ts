// The quiet backup status (CLAUDE.md §8: sync and backup problems show as a quiet
// status indicator, never an alert). Only says "backed up" when a run was checked.
import type { SupabaseClient } from '@supabase/supabase-js';

export interface BackupStatus {
	/** 'ok' = last run checked fine within 36 hours; 'problem' = failed or too old; 'none' = never run (not set up yet). */
	state: 'ok' | 'problem' | 'none';
	lastOk: string | null;
	detail: string;
}

export async function backupStatus(supabase: SupabaseClient, now = Date.now()): Promise<BackupStatus> {
	const { data } = await supabase.from('backup_runs').select('at, outcome, detail').order('at', { ascending: false }).limit(10);
	const runs = data ?? [];
	if (!runs.length) return { state: 'none', lastOk: null, detail: 'Backups aren’t set up yet.' };
	const lastOk = runs.find((r) => r.outcome === 'ok')?.at ?? null;
	const latest = runs[0];
	if (latest.outcome === 'skipped_paused') return { state: 'ok', lastOk, detail: 'Skipped last night: everything was paused.' };
	if (latest.outcome === 'failed') return { state: 'problem', lastOk, detail: `Last backup failed: ${latest.detail ?? 'unknown problem'}` };
	if (!lastOk || now - Date.parse(lastOk) > 36 * 3600_000) return { state: 'problem', lastOk, detail: 'No checked backup in the last 36 hours.' };
	return { state: 'ok', lastOk, detail: 'Backed up and checked.' };
}
