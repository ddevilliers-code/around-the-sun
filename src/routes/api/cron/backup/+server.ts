// Nightly backup, called by Vercel's scheduler (vercel.json). Only Vercel can call it:
// the request must carry the secret CRON_SECRET. Reads through the read-only backup
// login, encrypts per person, stores in Cloudflare R2, checks each upload.
import { error, json } from '@sveltejs/kit';
import type { RequestHandler } from './$types';
import { keyFrom } from '#lib/server/backup/format.ts';
import { runNightlyBackup } from '#lib/server/backup/job.ts';
import { postgresSource, r2Storage } from '#lib/server/backup/live.ts';
import { liveOrLocal } from '#lib/server/where.ts';

export const GET: RequestHandler = async ({ request }) => {
	const env = process.env;
	// Batch K-0: only the live app backs up, never a test version (even with a wrong setting).
	if (!liveOrLocal(env)) error(403, 'Backups only run on the live app.');
	if (!env.CRON_SECRET || request.headers.get('authorization') !== `Bearer ${env.CRON_SECRET}`) error(401, 'Not allowed.');
	if (!env.BACKUP_DATABASE_URL || !env.R2_ACCOUNT_ID || !env.R2_ACCESS_KEY_ID || !env.R2_SECRET_ACCESS_KEY || !env.R2_BUCKET) {
		error(503, 'Backups are not set up yet.');
	}
	const key = keyFrom(env.BACKUP_ENCRYPTION_KEY);
	const source = postgresSource(env.BACKUP_DATABASE_URL);
	try {
		const summary = await runNightlyBackup(
			source,
			r2Storage({ accountId: env.R2_ACCOUNT_ID, accessKeyId: env.R2_ACCESS_KEY_ID, secretAccessKey: env.R2_SECRET_ACCESS_KEY, bucket: env.R2_BUCKET }),
			key
		);
		return json(summary);
	} finally {
		await source.close();
	}
};
