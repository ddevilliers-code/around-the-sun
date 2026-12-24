// Guardrail test 6: a backup restores correctly. TEST project only.
// The nightly job runs here with the test project as its source and in-memory
// storage (the real job reads through the read-only login and stores in R2).
import { beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { randomBytes } from 'node:crypto';
import type { SupabaseClient } from '@supabase/supabase-js';
import { adminClient, ensureTestUsers, signInAs, testEnv, type TestUser } from './test-supabase.ts';
import { decryptBackup, prepareRestore, SCHEMA_VERSION, BACKUP_TABLES, BACKUP_LEFT_OUT, type Backup } from '../src/lib/server/backup/format.ts';
import { DB_VERSION } from '../src/lib/db-version.ts';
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
	for (const t of ['money_categories', 'workouts', 'workout_targets', 'recipe_ingredients', 'recipes', 'shopping_items', 'pantry_items', 'meals', 'services', 'invoice_lines', 'invoices', 'clients', 'business_profiles', 'time_logs', 'habit_ticks', 'habit_skips', 'tasks', 'events', 'goal_misses', 'habits', 'day_plans', 'checkins', 'balance_ratings', 'weekly_reviews', 'work_blocks', 'work_series']) {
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
	// Batch T-1: a skipped day.
	await admin.from('habit_skips').insert({ user_id: uid, habit_id: habit, day: '2026-11-28' });
	await admin.from('events').insert({ user_id: uid, title: 'Dentist', category_id: cats.Health, day: '2026-12-02', starts: '15:00', ends: '16:00' });
	await admin.from('time_logs').insert({ user_id: uid, task_id: task, started_at: '2026-11-29T01:00:00Z', ended_at: '2026-11-29T01:25:00Z' });
	await admin.from('checkins').insert({ user_id: uid, day: '2026-11-29', mood: 4, energy: 3, sleep_hours: 7.5, sleep_quality: 4 });
	// Batch E-0: a roster, one of its days, and a task tucked into that block (the case
	// that used to make a restore fail, because the blocks weren't backed up).
	const series = (await admin.from('work_series').insert({ user_id: uid, kind: 'shift', title: 'Support work', category_id: cats.Work, starts: '09:00', ends: '17:00', every: 'weekly', weekdays: [2, 3], start_day: '2026-12-01' }).select('id').single()).data!.id;
	const block = (await admin.from('work_blocks').insert({ user_id: uid, kind: 'shift', title: 'Support work', category_id: cats.Work, day: '2026-12-02', starts: '09:00', ends: '17:00', series_id: series }).select('id').single()).data!.id;
	await admin.from('work_blocks').insert({ user_id: uid, kind: 'own', title: 'Website', category_id: cats.Work, day: '2026-12-03', minutes: 120 });
	await admin.from('tasks').insert({ user_id: uid, title: 'Ask about leave', category_id: cats.Work, rank: 'important', block_id: block, planned_for: '2026-12-02' });
	// Batch F-0: business details, a client, and a sent invoice with lines (made-up data).
	await admin.from('business_profiles').insert({ user_id: uid, name: 'Alice Test Consulting', abn: '00 000 000 000', gst_registered: true, next_number: 2 });
	// Batch F-1: first/last/company names, a line that bills the shift (block), a saved service.
	const client = (await admin.from('clients').insert({ user_id: uid, name: 'x', company: 'Example Pty Ltd', first_name: 'Jo', last_name: 'Example', email: 'accounts@example.com' }).select('id').single()).data!.id;
	await admin.from('services').insert({ user_id: uid, name: 'Support work', unit: 'hour', unit_cents: 4500 });
	const invoice = (await admin.from('invoices').insert({ user_id: uid, number: 'INV-0001', client_id: client, issue_date: '2026-12-02', due_date: '2026-12-16', status: 'sent', gst: true, snapshot: { business: { name: 'Alice Test Consulting' } } }).select('id').single()).data!.id;
	await admin.from('invoice_lines').insert([
		{ user_id: uid, invoice_id: invoice, position: 0, description: 'Support work', quantity: 7.5, unit_cents: 4500, day: '2026-12-02', unit: 'hour', block_id: block },
		{ user_id: uid, invoice_id: invoice, position: 1, description: 'Travel', quantity: 1, unit_cents: 2000 }
	]);
	// Batch H-0: food and workouts (a pantry item on the shopping list, a recipe with an
	// ingredient, a workout target that ticks the habit above).
	await admin.from('meals').insert({ user_id: uid, day: '2026-12-02', slot: 'dinner', score: 70, note: 'Salmon' });
	const rice = (await admin.from('pantry_items').insert({ user_id: uid, name: 'Rice', aisle: 'pantry', level: 'low' }).select('id').single()).data!.id;
	await admin.from('shopping_items').insert({ user_id: uid, name: 'Rice', aisle: 'pantry', pantry_item_id: rice });
	const recipe = (await admin.from('recipes').insert({ user_id: uid, title: 'Air fryer salmon', serves: 2, minutes: 15, tags: ['air fryer'], kcal: 420, nutrition_source: 'Test label', nutrition_date: '2026-12-02', nutrition_estimate: true }).select('id').single()).data!.id;
	await admin.from('recipe_ingredients').insert({ user_id: uid, recipe_id: recipe, position: 0, name: 'Salmon fillets', amount: '2', aisle: 'meat_seafood' });
	await admin.from('workout_targets').insert({ user_id: uid, type: 'strength', per_week: 3, habit_id: habit });
	await admin.from('workouts').insert({ user_id: uid, day: '2026-12-02', type: 'strength', minutes: 60, note: 'Legs' });
	// Batch X-2: sub-categories. A sub-category points at the category above it in the same table,
	// and a backup holds rows in id order, so one pair has the parent first and the other the
	// child first: the restore must bring both back, still linked, whichever comes first.
	// (Names no other test uses, so the grouping left behind can't fold anyone else's made-up rows.)
	const made = await admin.from('money_categories').insert([
		{ user_id: uid, id: '00000000-0000-4000-8000-0000000000a1', name: 'ZZB Top one' },
		{ user_id: uid, id: '00000000-0000-4000-8000-0000000000a2', name: 'ZZB Under one', parent_id: '00000000-0000-4000-8000-0000000000a1' },
		{ user_id: uid, id: '00000000-0000-4000-8000-0000000000b1', name: 'ZZB Under two', parent_id: '00000000-0000-4000-8000-0000000000b2' },
		{ user_id: uid, id: '00000000-0000-4000-8000-0000000000b2', name: 'ZZB Top two' }
	]);
	if (made.error) throw new Error(`Could not seed sub-categories: ${made.error.message}`);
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
		// Batch X-2: the sub-categories came back under the categories they were under.
		const cats = (await adminClient().from('money_categories').select('name, parent_id').eq('user_id', ids.alice).order('name')).data ?? [];
		expect(cats.map((c) => [c.name, c.parent_id])).toEqual([['ZZB Top one', null], ['ZZB Top two', null], ['ZZB Under one', '00000000-0000-4000-8000-0000000000a1'], ['ZZB Under two', '00000000-0000-4000-8000-0000000000b2']]);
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

	it('the roster survives: work blocks, their repeats and tucked-in tasks are backed up and restored', async () => {
		await seedAlice();
		const storage = memoryStorage();
		const now = new Date('2026-11-30T16:00:00Z');
		await runNightlyBackup(testSource(), storage, key, now);
		const { backup } = decryptBackup(Buffer.from(storage.files.get(backupKey(ids.alice, now))!), key);
		expect(backup.tables.work_series).toHaveLength(1);
		expect(backup.tables.work_blocks).toHaveLength(2);
		expect(backup.tables.tasks.filter((t) => t.block_id)).toHaveLength(1);

		const before = normalise(await readAllRows(adminClient(), ids.alice));
		await adminClient().from('tasks').delete().eq('user_id', ids.alice);
		await adminClient().from('work_blocks').delete().eq('user_id', ids.alice);
		await adminClient().from('work_series').delete().eq('user_id', ids.alice);
		await restoreBackup(adminClient(), backup, ids.alice);
		expect(normalise(await readAllRows(adminClient(), ids.alice))).toEqual(before);
	}, 120_000);

	it('a table with more than 1,000 rows is read, backed up and restored in full (no 1,000-row cut-off)', async () => {
		// Approved by Dave, 2 Dec 2026: the database hands back at most 1,000 rows per read,
		// so the reader works in pages. The activity log is the table most likely to get this big.
		await seedAlice();
		const admin = adminClient();
		await admin.from('activity_log').delete().eq('user_id', ids.alice);
		const many = Array.from({ length: 1205 }, (_, i) => ({ user_id: ids.alice, agent: 'you', action: 'test.bulk', result: 'done', detail: `Row ${i + 1}` }));
		expect((await admin.from('activity_log').insert(many)).error).toBeNull();

		const read = await readAllRows(admin, ids.alice);
		expect(read.activity_log).toHaveLength(1205);
		expect(new Set(read.activity_log.map((r) => r.id)).size).toBe(1205); // none repeated, none skipped

		const storage = memoryStorage();
		const now = new Date('2026-12-02T16:00:00Z');
		await runNightlyBackup(testSource(), storage, key, now);
		const { backup } = decryptBackup(Buffer.from(storage.files.get(backupKey(ids.alice, now))!), key);
		expect(backup.tables.activity_log).toHaveLength(1205);

		await admin.from('activity_log').delete().eq('user_id', ids.alice);
		await restoreBackup(admin, backup, ids.alice);
		expect(normalise(await readAllRows(admin, ids.alice))).toEqual(normalise(read));
		await admin.from('activity_log').delete().eq('user_id', ids.alice);
	}, 180_000);

	it("every table in the database that holds a person's rows is backed up, or left out on purpose with a reason", async () => {
		// The database's own list of tables (from its API description), not a list typed
		// into this test, so a new table can never be forgotten again (batch E-0).
		const { url, secret } = testEnv();
		const res = await fetch(`${url}/rest/v1/`, { headers: { apikey: secret, Authorization: `Bearer ${secret}`, Accept: 'application/openapi+json' } });
		expect(res.status).toBe(200);
		const defs = ((await res.json()) as { definitions: Record<string, { properties?: Record<string, unknown> }> }).definitions;
		const personal = Object.entries(defs)
			.filter(([name, d]) => name === 'profiles' || 'user_id' in (d.properties ?? {}))
			.map(([name]) => name);
		expect(personal.length).toBeGreaterThanOrEqual(25);
		const backedUp = BACKUP_TABLES.map((t) => t.name);
		const missing = personal.filter((t) => !backedUp.includes(t) && !(t in BACKUP_LEFT_OUT));
		expect(missing).toEqual([]);
		// And nothing is in both lists, and every reason is written down.
		expect(backedUp.filter((t) => t in BACKUP_LEFT_OUT)).toEqual([]);
		for (const reason of Object.values(BACKUP_LEFT_OUT)) expect(reason.length).toBeGreaterThan(10);
	});

	it('the backup version tag matches the database update the app needs', () => {
		expect(SCHEMA_VERSION).toBe(DB_VERSION);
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
