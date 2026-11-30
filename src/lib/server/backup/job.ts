// The nightly backup job, written so every part can be swapped in tests
// (where to read from, where to store, how to log). Real wiring: routes/api/cron/backup.
import { BACKUP_TABLES, SCHEMA_VERSION, buildBackup, decryptBackup, encryptBackup, rowCount } from './format.ts';

export interface BackupStorage {
	put(key: string, bytes: Uint8Array): Promise<void>;
	get(key: string): Promise<Uint8Array | null>;
}

export interface BackupSource {
	/** Everyone who has data (profile ids). */
	listUsers(): Promise<string[]>;
	/** Is this person's pause switch on? (When it can't be read: yes.) */
	isPaused(userId: string): Promise<boolean>;
	/** One person's rows from every table. */
	readRows(userId: string): Promise<Record<string, Record<string, unknown>[]>>;
	/** Writes one line to the backup log. */
	log(row: { user_id: string; schema_version: number; object_key?: string; bytes?: number; rows?: number; outcome: 'ok' | 'skipped_paused' | 'failed'; detail?: string }): Promise<void>;
}

export interface RunSummary {
	ok: number;
	skipped: number;
	failed: number;
}

export const backupKey = (userId: string, now: Date) => `backups/${userId}/${now.toISOString().slice(0, 10)}.atsb`;

/**
 * Backs up each person separately: skips anyone who has paused everything, encrypts,
 * uploads, then READS IT BACK and checks it decrypts to the same thing. Only then is
 * it logged as "ok" (the app never says "backed up" unless it checked).
 */
export async function runNightlyBackup(source: BackupSource, storage: BackupStorage, key: Buffer, now = new Date()): Promise<RunSummary> {
	const summary: RunSummary = { ok: 0, skipped: 0, failed: 0 };
	for (const userId of await source.listUsers()) {
		try {
			if (await source.isPaused(userId)) {
				await source.log({ user_id: userId, schema_version: SCHEMA_VERSION, outcome: 'skipped_paused', detail: 'Paused: the kill switch is on.' });
				summary.skipped++;
				continue;
			}
			const tables = await source.readRows(userId);
			for (const t of BACKUP_TABLES) tables[t.name] ??= [];
			const backup = buildBackup(userId, tables, now);
			const { bytes, sha256 } = encryptBackup(backup, key);
			const objectKey = backupKey(userId, now);
			await storage.put(objectKey, bytes);

			const back = await storage.get(objectKey);
			if (!back) throw new Error('Uploaded file could not be read back.');
			const check = decryptBackup(Buffer.from(back), key);
			if (check.sha256 !== sha256) throw new Error('Uploaded file did not match.');

			await source.log({ user_id: userId, schema_version: SCHEMA_VERSION, object_key: objectKey, bytes: bytes.length, rows: rowCount(backup), outcome: 'ok' });
			summary.ok++;
		} catch (e) {
			const detail = (e instanceof Error ? e.message : 'Unknown error').slice(0, 300);
			await source.log({ user_id: userId, schema_version: SCHEMA_VERSION, outcome: 'failed', detail }).catch(() => {});
			summary.failed++;
		}
	}
	return summary;
}

/** Storage kept in memory, for tests. */
export function memoryStorage(): BackupStorage & { files: Map<string, Uint8Array> } {
	const files = new Map<string, Uint8Array>();
	return {
		files,
		async put(key, bytes) {
			files.set(key, new Uint8Array(bytes));
		},
		async get(key) {
			return files.get(key) ?? null;
		}
	};
}
