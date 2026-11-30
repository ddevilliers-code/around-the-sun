// Guardrail test 6: a backup restores correctly. TEST project only.
// The nightly job runs here with the test project as its source and in-memory
// storage (the real job reads through the read-only login and stores in R2).
import { beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { randomBytes } from 'node:crypto';
import type { SupabaseClient } from '@supabase/supabase-js';
import { adminClient, ensureTestUsers, signInAs, type TestUser } from './test-supabase.ts';
import { decryptBackup, encryptBackup, prepareRestore, SCHEMA_VERSION, BACKUP_TABLES, type Backup } from '../src/lib/server/backup/format.ts';
import { memoryStorage, runNightlyBackup, backupKey, type BackupSource } from '../src/lib/server/backup/job.ts';
import { readAllRows, restoreBackup } from '../src/lib/server/backup/restore.ts';
import { backupStatus } from '../src/lib/server/backup/status.ts';

let ids: Record<TestUser, string>;
let alice: SupabaseClient;
const key = randomBytes(32);
let logs: { user_id: string; outcome: string; detail?: string; rows?: number }[];

/** The job's source, pointed at the TEST project. */
const testSource = (): BackupSource => ({
	listUsers: async () => [ids.alice, ids.bob],
	isPaused: async (userId) => {
		const { data } = await adminClient().from('safety_settings').select('ai_paused').eq('user_id', userId).maybeSingle();
		return !data || data.ai_paused !== false;
	},
	readRows: (userId) => readAllRows(adminClient(), userId),
	log: async (row) => {
		logs.push(row);
	}
});

/** Same rows, in a stable order, for comparing before and after. */
const normalise = (tables: Record<string, Record<string, unknown>[]>) =>
	Object.fromEntries(
		Object.entries(tables).map(([name, rows]) => [
			name,
			rows.map((r) => JSON.stringify(Object.fromEntries(Object.entries(r).sort(([a], [b]) => a.localeCompare(b))))).sort()
		])
	);

async function seedAlice() {
	const admin = adminClient();
	const uid = ids.alice;
	for (const t of ['time_logs', 'habit_ticks', 'tasks', 'events', 'goal_misses', 'habits', 'day_plans', 'checkins', 'balance_ratings', 'weekly_reviews']) {
		await admin.from(t).delete().eq('user_id', uid);
	}
	await admin.from('goals').delete().eq('user_id', uid).not('parent_id', 'is', null);
	await admin.from('goals').delete().eq('user_id', uid);
	await admin.from('safety_settings').upsert({ user_id: uid, ai_paused: false });
	const cats = Object.fromEntries(((await admin.from('categories').select('id, name').eq('user_id', uid)).data ?? []).map((c) => [c.name, c.id]));
	const year = (await admin.from('goals').insert({ user_id: uid, title: 'Get fit', level: 'year_1', category_id: cats.Health, target_date: '2027-11-30' }).select('id').single()).data!.id;
	const month = (await admin.from('goals').insert({ user_id: uid, title: 'Run 5k', level: 'month', category_id: cats.Health, target_date: '2026-12-31', parent_id: year }).select('id').single()).data!.id;
	const task = (await admin.from('tasks').insert({ user_id: uid, title: 'Morning run', category_id: cats.Health, rank: 'important', goal_id: month, due_date: '2026-12-01' }).select('id').single()).data!.id;
	await admin.from('tasks').insert({ user_id: uid, title: 'Pay rent', category_id: cats.Money, rank: 'time_sensitive', repeat_kind: 'monthly', repeat_anchor: '2026-12-01', due_date: '2026-12-01' });
	const habit = (await admin.from('habits').insert({ user_id: uid, name: 'Stretch', category_id: cats.Health, routine: 'morning' }).select('id').single()).data!.id;
	await admin.from('habit_ticks').insert({ user_id: uid, habit_id: habit, day: '2026-11-29', rating: 2 });
	await admin.from('events').insert({ user_id: uid, title: 'Dentist', category_id: cats.Health, day: '2026-12-02', starts: '15:00', ends: '16:00' });
	await admin.from('time_logs').insert({ user_id: uid, task_id: task, started_at: '2026-11-29T01:00:00Z', ended_at: '2026-11-29T01:25:00Z' });
	await admin.from('checkins').insert({ user_id: uid, day: '2026-11-29', mood: 4, energy: 3, sleep_hours: 7.5, sleep_quality: 4 });
}

beforeAll(async () => {
	ids = await ensureTestUsers();
	alice = await signInAs('alice');
}, 60_000);

beforeEach(async () => {
	logs = [];
	await adminClient().from('safety_settings').upsert([{ user_id: ids.alice, ai_paused: false }, { user_id: ids.bob, ai_paused: false }]);
	await adminClient().from('backup_runs').delete().in('user_id', [ids.alice, ids.bob]);
});

describe('Guardrail 6: a backup restores correctly', () => {
	it('back up, damage the data, restore: everything is exactly as it was', async () => {
		await seedAlice();
		const before = normalise(await readAllRows(adminClient(), ids.alice));
		const storage = memoryStorage();
		const now = new Date('2026-11-30T16:00:00Z');
		const summary = await runNightlyBackup(testSource(), storage, key, now);
		expect(summary.ok).toBe(2);

		// Damage: delete tasks and rename a goal.
		await adminClient().from('tasks').delete().eq('user_id', ids.alice);
		await adminClient().from('goals').update({ title: 'oops' }).eq('user_id', ids.alice);
		expect(normalise(await readAllRows(adminClient(), ids.alice))).not.toEqual(before);

		const file = storage.files.get(backupKey(ids.alice, now))!;
		const { backup } = decryptBackup(Buffer.from(file), key);
		await restoreBackup(adminClient(), backup, ids.alice);
		expect(normalise(await readAllRows(adminClient(), ids.alice))).toEqual(before);
	}, 120_000);

	it('the backup file is encrypted: none of the data can be read without the key', async () => {
		await seedAlice();
		const storage = memoryStorage();
		const now = new Date('2026-11-30T16:00:00Z');
		await runNightlyBackup(testSource(), storage, key, now);
		const file = Buffer.from(storage.files.get(backupKey(ids.alice, now))!);
		for (const secret of ['Morning run', 'Dentist', 'Pay rent', ids.alice]) expect(file.includes(secret)).toBe(false);
		expect(() => decryptBackup(file, randomBytes(32))).toThrow();
		const tampered = Buffer.from(file);
		tampered[tampered.length - 1] ^= 1;
		expect(() => decryptBackup(tampered, key)).toThrow();
	}, 60_000);

	it("one person's backup can't be restored into another person's account", async () => {
		const storage = memoryStorage();
		const now = new Date('2026-11-30T16:00:00Z');
		await runNightlyBackup(testSource(), storage, key, now);
		const { backup: bobs } = decryptBackup(Buffer.from(storage.files.get(backupKey(ids.bob, now))!), key);
		await expect(restoreBackup(adminClient(), bobs, ids.alice)).rejects.toThrow(/someone else/);
	}, 60_000);

	it('the version tag: a newer backup is refused, an older one is upgraded first', () => {
		const b: Backup = { format: 'around-the-sun-backup', schema_version: SCHEMA_VERSION, user_id: 'u1', created_at: '', tables: {} };
		expect(() => prepareRestore({ ...b, schema_version: SCHEMA_VERSION + 1 }, 'u1')).toThrow(/newer version/);
		expect(prepareRestore({ ...b, schema_version: SCHEMA_VERSION - 2 }, 'u1').schema_version).toBe(SCHEMA_VERSION);
	});

	it('every table with personal data is in the backup', async () => {
		const { data } = await adminClient().rpc('tables_without_rls'); // reuse: any table here would already be flagged
		expect(data).toEqual([]);
		const names = BACKUP_TABLES.map((t) => t.name);
		for (const t of ['tasks', 'habits', 'habit_ticks', 'goals', 'events', 'time_logs', 'checkins', 'activity_log', 'ai_usage']) expect(names).toContain(t);
	});
});

describe('The nightly job', () => {
	it('skips anyone who has paused everything (the kill switch stops scheduled jobs), and logs it', async () => {
		await adminClient().from('safety_settings').upsert({ user_id: ids.bob, ai_paused: true });
		const storage = memoryStorage();
		const summary = await runNightlyBackup(testSource(), storage, key, new Date('2026-11-30T16:00:00Z'));
		expect(summary).toMatchObject({ ok: 1, skipped: 1 });
		expect(logs.find((l) => l.user_id === ids.bob)?.outcome).toBe('skipped_paused');
		expect([...storage.files.keys()].some((k) => k.includes(ids.bob))).toBe(false);
	}, 60_000);

	it('only says "ok" after reading the upload back and checking it', async () => {
		const broken = memoryStorage();
		const corrupt = { put: broken.put, get: async (k: string) => { const f = await broken.get(k); if (f) f[f.length - 1] ^= 1; return f; } };
		const summary = await runNightlyBackup(testSource(), corrupt, key, new Date('2026-11-30T16:00:00Z'));
		expect(summary.ok).toBe(0);
		expect(logs.every((l) => l.outcome === 'failed')).toBe(true);
	}, 60_000);
});

describe('Quiet backup status', () => {
	it('none → ok → problem, and only from checked runs', async () => {
		expect((await backupStatus(alice)).state).toBe('none');
		await adminClient().from('backup_runs').insert({ user_id: ids.alice, schema_version: SCHEMA_VERSION, outcome: 'ok', at: new Date().toISOString() });
		expect((await backupStatus(alice)).state).toBe('ok');
		await adminClient().from('backup_runs').insert({ user_id: ids.alice, schema_version: SCHEMA_VERSION, outcome: 'failed', detail: 'Upload failed (500).', at: new Date(Date.now() + 1000).toISOString() });
		expect(await backupStatus(alice)).toMatchObject({ state: 'problem' });
	});

	it('an old backup (more than 36 hours) shows as a problem', async () => {
		await adminClient().from('backup_runs').insert({ user_id: ids.alice, schema_version: SCHEMA_VERSION, outcome: 'ok', at: new Date(Date.now() - 48 * 3600_000).toISOString() });
		expect((await backupStatus(alice)).state).toBe('problem');
	});

	it("Bob can't see Alice's backup log, and nobody can write to it through the app", async () => {
		await adminClient().from('backup_runs').insert({ user_id: ids.alice, schema_version: SCHEMA_VERSION, outcome: 'ok' });
		const bob = await signInAs('bob');
		expect((await bob.from('backup_runs').select('id').eq('user_id', ids.alice)).data).toEqual([]);
		expect((await alice.from('backup_runs').insert({ user_id: ids.alice, schema_version: 1, outcome: 'ok' })).error).not.toBeNull();
	});
});
