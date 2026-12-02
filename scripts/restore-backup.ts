// Restores one downloaded backup file into the TEST project, to prove a real backup works.
// Usage: node scripts/restore-backup.ts <path-to-file.atsb> <test-user-email>
// Needs BACKUP_ENCRYPTION_KEY in .env.test. Refuses to touch the real project.
import { readFileSync } from 'node:fs';
import { adminClient, testEnv } from '../tests/test-supabase.ts';
import { decryptBackup, keyFrom } from '../src/lib/server/backup/format.ts';
import { readAllRows, restoreBackup } from '../src/lib/server/backup/restore.ts';

const [file, email] = process.argv.slice(2);
if (!file || !email) {
	console.error('Usage: node scripts/restore-backup.ts <file.atsb> <test-user-email>');
	process.exit(1);
}
testEnv(); // refuses if .env.test points at the real project
const envTest = Object.fromEntries(
	readFileSync('.env.test', 'utf8')
		.split(/\r?\n/)
		.map((l) => l.match(/^\s*([A-Z0-9_]+)\s*=\s*(.*?)\s*$/))
		.filter((m): m is RegExpMatchArray => !!m)
		.map((m) => [m[1], m[2]])
);
const { backup } = decryptBackup(readFileSync(file), keyFrom(envTest.BACKUP_ENCRYPTION_KEY));

const admin = adminClient();
const { data } = await admin.auth.admin.listUsers({ perPage: 1000 });
const user = data.users.find((u) => u.email === email);
if (!user) throw new Error(`No test user ${email}.`);
// A real backup belongs to a real person's id; for a test restore it's re-labelled to the test user.
const relabelled = JSON.parse(JSON.stringify(backup).replaceAll(backup.user_id, user.id));
const r = await restoreBackup(admin, relabelled, user.id);
const after = await readAllRows(admin, user.id);
const total = Object.values(after).reduce((a, rows) => a + rows.length, 0);
console.log(`Restored ${r.rows} rows into ${email}; the test project now holds ${total} rows for them.`);

// Table by table: does the test project now hold exactly what the backup had?
// (Profiles and safety settings are updated in place, so there it's "at least".)
const inPlace = ['profiles', 'safety_settings'];
const tables = Object.entries(relabelled.tables as Record<string, unknown[]>);
const off = tables
	.map(([name, rows]) => ({ name, backup: rows.length, now: after[name]?.length ?? 0 }))
	.filter((t) => (inPlace.includes(t.name) ? t.now < t.backup : t.now !== t.backup));
if (off.length) {
	console.log('⚠ These tables differ from the backup:');
	for (const t of off) console.log(`  ${t.name}: ${t.backup} rows in the backup, ${t.now} now`);
	process.exitCode = 1;
} else {
	console.log(`✓ Every table matches the backup (${tables.length} tables).`);
}
