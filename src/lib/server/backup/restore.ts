// Restoring a backup. Only ever run against the TEST project (scripts/restore-backup.ts
// and the restore test refuse the real one). Replaces the person's rows with the backup's.
import type { SupabaseClient } from '@supabase/supabase-js';
import { BACKUP_TABLES, prepareRestore, type Backup } from './format.ts';

/** Reads one person's rows from every backed-up table (used to compare after a restore). */
export async function readAllRows(client: SupabaseClient, userId: string): Promise<Record<string, Record<string, unknown>[]>> {
	const out: Record<string, Record<string, unknown>[]> = {};
	for (const t of BACKUP_TABLES) {
		const { data, error } = await client.from(t.name).select('*').eq(t.owner, userId);
		if (error) throw new Error(`Could not read ${t.name}: ${error.message}`);
		out[t.name] = data ?? [];
	}
	return out;
}

const strip = (row: Record<string, unknown>, skip: string[] = []) =>
	Object.fromEntries(Object.entries(row).filter(([k]) => !skip.includes(k)));

/**
 * Restores a backup into `targetUserId`'s account. Refuses someone else's backup and
 * backups from a newer database version (see prepareRestore). `admin` must be the
 * TEST project's admin client.
 */
export async function restoreBackup(admin: SupabaseClient, raw: Backup, targetUserId: string): Promise<{ rows: number }> {
	const backup = prepareRestore(raw, targetUserId);

	// 1. Clear the person's current rows (newest-dependent first). Categories go last:
	//    removing them also removes anything filed under them.
	for (const t of [...BACKUP_TABLES].reverse()) {
		if (t.name === 'profiles' || t.name === 'safety_settings') continue;
		const { error } = await admin.from(t.name).delete().eq(t.owner, targetUserId);
		if (error) throw new Error(`Could not clear ${t.name}: ${error.message}`);
	}

	// 2. Put the backup's rows back, in an order that respects the links between tables.
	let rows = 0;
	for (const t of BACKUP_TABLES) {
		const data = (backup.tables[t.name] ?? []).map((r) => strip(r, t.skip));
		if (!data.length) continue;
		if (t.name === 'profiles') {
			const { id: _id, ...fields } = data[0];
			const { error } = await admin.from('profiles').update(fields).eq('id', targetUserId);
			if (error) throw new Error(`Could not restore profiles: ${error.message}`);
		} else if (t.name === 'safety_settings') {
			const { error } = await admin.from('safety_settings').upsert(data);
			if (error) throw new Error(`Could not restore safety_settings: ${error.message}`);
		} else if (t.name === 'goals') {
			// Bigger goals first, then the links between them.
			const { error } = await admin.from('goals').insert(data.map((g) => ({ ...g, parent_id: null })));
			if (error) throw new Error(`Could not restore goals: ${error.message}`);
			for (const g of data.filter((g) => g.parent_id)) {
				const r = await admin.from('goals').update({ parent_id: g.parent_id }).eq('id', g.id as string);
				if (r.error) throw new Error(`Could not restore goal links: ${r.error.message}`);
			}
		} else {
			const { error } = await admin.from(t.name).insert(data);
			if (error) throw new Error(`Could not restore ${t.name}: ${error.message}`);
		}
		rows += data.length;
	}
	return { rows };
}
