// The real wiring for the nightly backup: reads through the READ-ONLY backup login
// (BACKUP_DATABASE_URL) and stores encrypted files in Cloudflare R2. Server only.
import postgres from 'postgres';
import { AwsClient } from 'aws4fetch';
import { BACKUP_TABLES } from './format.ts';
import type { BackupSource, BackupStorage } from './job.ts';

export function r2Storage(env: { accountId: string; accessKeyId: string; secretAccessKey: string; bucket: string }): BackupStorage {
	const aws = new AwsClient({ accessKeyId: env.accessKeyId, secretAccessKey: env.secretAccessKey, service: 's3', region: 'auto' });
	const url = (key: string) => `https://${env.accountId}.r2.cloudflarestorage.com/${env.bucket}/${key}`;
	return {
		async put(key, bytes) {
			const r = await aws.fetch(url(key), { method: 'PUT', body: new Blob([new Uint8Array(bytes)]), headers: { 'content-type': 'application/octet-stream' } });
			if (!r.ok) throw new Error(`Upload failed (${r.status}).`);
		},
		async get(key) {
			const r = await aws.fetch(url(key));
			if (r.status === 404) return null;
			if (!r.ok) throw new Error(`Download failed (${r.status}).`);
			return new Uint8Array(await r.arrayBuffer());
		}
	};
}

const IDENT = /^[a-z_]+$/;

export function postgresSource(databaseUrl: string): BackupSource & { close(): Promise<void> } {
	// Dates, times and timestamps are kept exactly as the database writes them (text),
	// so a backup never shifts a date by a time zone.
	const asText = (oid: number) => ({ to: oid, from: [oid], serialize: (x: unknown) => String(x), parse: (x: string) => x });
	const sql = postgres(databaseUrl, {
		max: 1,
		prepare: false,
		idle_timeout: 5,
		types: { date: asText(1082), time: asText(1083), timestamp: asText(1114), timestamptz: asText(1184), numeric: asText(1700) }
	});
	return {
		async listUsers() {
			const rows = await sql<{ id: string }[]>`select id from public.profiles`;
			return rows.map((r) => r.id);
		},
		async isPaused(userId) {
			const rows = await sql<{ ai_paused: boolean }[]>`select ai_paused from public.safety_settings where user_id = ${userId}`;
			return rows.length === 0 || rows[0].ai_paused !== false; // can't tell = paused
		},
		async readRows(userId) {
			const out: Record<string, Record<string, unknown>[]> = {};
			for (const t of BACKUP_TABLES) {
				if (!IDENT.test(t.name) || !IDENT.test(t.owner)) throw new Error('Bad table name.');
				out[t.name] = (await sql.unsafe(`select * from public.${t.name} where ${t.owner} = $1`, [userId])) as unknown as Record<string, unknown>[];
			}
			return out;
		},
		async log(row) {
			await sql`insert into public.backup_runs ${sql(row)}`;
		},
		async close() {
			await sql.end({ timeout: 5 });
		}
	};
}
