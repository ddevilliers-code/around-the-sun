// Backups: what's in one, how it's encrypted, and how a restore is checked.
// One backup = one person's rows from every table, as JSON, encrypted with
// AES-256-GCM (Node's built-in crypto) using a key kept in Vercel's secrets.
import { createCipheriv, createDecipheriv, createHash, randomBytes } from 'node:crypto';
import { DB_VERSION } from '../../db-version.ts';

/** The database version (latest migration number). Comes from db-version.ts (bump it there). */
export const SCHEMA_VERSION = DB_VERSION;

/**
 * Every table holding a person's data, in the order a restore must insert them.
 * `key` is the table's unique key when it isn't "id" (used to read big tables in pages
 * without skipping or repeating a row).
 */
export const BACKUP_TABLES: readonly { name: string; owner: 'user_id' | 'id'; skip?: string[]; key?: string[] }[] = Object.freeze([
	{ name: 'profiles', owner: 'id' },
	{ name: 'safety_settings', owner: 'user_id', key: ['user_id'] },
	{ name: 'categories', owner: 'user_id' },
	{ name: 'goals', owner: 'user_id' },
	{ name: 'goal_misses', owner: 'user_id' },
	{ name: 'habits', owner: 'user_id' },
	{ name: 'habit_ticks', owner: 'user_id' },
	{ name: 'habit_skips', owner: 'user_id' }, // batch T-1
	// Batch E-0: the roster. A block points at its series, and a task can be tucked
	// into a block (tasks.block_id), so both come before tasks.
	{ name: 'work_series', owner: 'user_id' },
	{ name: 'work_blocks', owner: 'user_id' },
	{ name: 'tasks', owner: 'user_id' },
	{ name: 'events', owner: 'user_id' },
	{ name: 'day_plans', owner: 'user_id', key: ['user_id', 'day'] },
	{ name: 'time_logs', owner: 'user_id', skip: ['minutes'] }, // worked out by the database
	{ name: 'proposals', owner: 'user_id' },
	{ name: 'activity_log', owner: 'user_id' },
	{ name: 'ai_usage', owner: 'user_id' },
	{ name: 'ai_cap_boosts', owner: 'user_id' },
	{ name: 'checkins', owner: 'user_id', key: ['user_id', 'day'] },
	{ name: 'weekly_reviews', owner: 'user_id', key: ['user_id', 'week_start'] },
	{ name: 'balance_ratings', owner: 'user_id', key: ['user_id', 'week_start', 'category_id'] },
	{ name: 'suggestion_dismissals', owner: 'user_id', key: ['user_id', 'kind', 'key'] },
	// Batch F-0: invoicing. A client comes before its invoices, an invoice before its lines.
	{ name: 'business_profiles', owner: 'user_id', key: ['user_id'] },
	{ name: 'clients', owner: 'user_id' },
	{ name: 'invoices', owner: 'user_id' },
	{ name: 'invoice_lines', owner: 'user_id' },
	// Batch F-1: saved services and rates.
	{ name: 'services', owner: 'user_id' },
	// Batch H-0: food and workouts. A pantry item comes before the list item that points at
	// it, a recipe before its ingredients; workout targets point at habits (restored earlier).
	{ name: 'meals', owner: 'user_id' },
	{ name: 'pantry_items', owner: 'user_id' },
	{ name: 'shopping_items', owner: 'user_id' },
	{ name: 'recipes', owner: 'user_id' },
	{ name: 'recipe_ingredients', owner: 'user_id' },
	{ name: 'workout_targets', owner: 'user_id', key: ['user_id', 'type'] },
	{ name: 'workouts', owner: 'user_id' },
	// Batch J-0: app ideas saved from the Ask panel (the Dev board from batch K-0).
	{ name: 'app_ideas', owner: 'user_id' },
	// Batch L-1: water per day, the meal plan (after recipes), part-payments (after invoices).
	{ name: 'water_days', owner: 'user_id', key: ['user_id', 'day'] },
	{ name: 'meal_plan', owner: 'user_id' },
	{ name: 'invoice_payments', owner: 'user_id' },
	// Batch D-1: money. Accounts before the lines, bills and transactions that point at them;
	// a budget line before the bill that points at it; a transaction before its splits.
	{ name: 'money_accounts', owner: 'user_id' },
	{ name: 'budget_lines', owner: 'user_id' },
	{ name: 'bills', owner: 'user_id' },
	// Batch N-1: a rule before the transactions it sorted (transactions.rule_id points at it).
	{ name: 'money_rules', owner: 'user_id' },
	{ name: 'transactions', owner: 'user_id' },
	{ name: 'transaction_splits', owner: 'user_id' },
	{ name: 'money_settings', owner: 'user_id', key: ['user_id'] },
	{ name: 'tax_brackets', owner: 'user_id' },
	{ name: 'bank_connections', owner: 'user_id', key: ['user_id'] },
	// Batch X-2: sub-categories. A sub-category points at the category above it in the same
	// table; the restore puts every row in before the database checks those pointers.
	{ name: 'money_categories', owner: 'user_id' }
]);

/**
 * Tables that hold a person's rows but are left out of the backup ON PURPOSE
 * (Dave approved, batch E-0 plan, 1 Dec 2026). The backup test fails if any table
 * in the database is in neither list, so a new table can't be forgotten again.
 */
export const BACKUP_LEFT_OUT: Readonly<Record<string, string>> = Object.freeze({
	connections: 'Holds the encrypted Google key: safer to reconnect than to restore.',
	google_events: "A copy of Google's own data: the next sync rebuilds it.",
	sync_links: 'Which items were written to Google: cleared on every disconnect, rebuilt after reconnecting.',
	backup_runs: "The backup job's own log: restoring it would rewrite history.",
	// Batch K-0 (Dave, 4 Dec 2026).
	developers: 'Who sees the Dev tab: set by hand in Supabase, never restored from a file.',
	// Batch L-3 (Dave, 7 Dec 2026).
	pin_locks: 'Counts wrong PIN tries by email fingerprint: a restore must never undo a lock.',
	// Batch O-4 (Dave, 11 Dec 2026). Your alert choices are on your profile, so they ARE backed up.
	push_devices: 'The devices alerts go to: a restored address is useless; switch alerts on again on each device.',
	alert_sends: "The alerts job's own list of what went out each day: restoring it would rewrite history.",
	alert_config: "The app's own address for the schedule: set by hand in Supabase, never restored from a file."
});

export interface Backup {
	format: 'around-the-sun-backup';
	schema_version: number;
	user_id: string;
	created_at: string;
	tables: Record<string, Record<string, unknown>[]>;
}

export function buildBackup(userId: string, tables: Record<string, Record<string, unknown>[]>, now = new Date()): Backup {
	return { format: 'around-the-sun-backup', schema_version: SCHEMA_VERSION, user_id: userId, created_at: now.toISOString(), tables };
}

export const rowCount = (b: Backup) => Object.values(b.tables).reduce((a, rows) => a + rows.length, 0);

// ---- encryption -----------------------------------------------------------------

const MAGIC = Buffer.from('ATSB1'); // "Around The Sun Backup, v1"

export function keyFrom(base64: string | undefined): Buffer {
	const key = Buffer.from(base64 ?? '', 'base64');
	if (key.length !== 32) throw new Error('BACKUP_ENCRYPTION_KEY must be 32 random bytes, base64-encoded.');
	return key;
}

/** Encrypts a backup. Layout: "ATSB1" · 12-byte nonce · 16-byte tag · ciphertext. */
export function encryptBackup(backup: Backup, key: Buffer): { bytes: Buffer; sha256: string } {
	const plain = Buffer.from(JSON.stringify(backup), 'utf8');
	const iv = randomBytes(12);
	const cipher = createCipheriv('aes-256-gcm', key, iv);
	const body = Buffer.concat([cipher.update(plain), cipher.final()]);
	return { bytes: Buffer.concat([MAGIC, iv, cipher.getAuthTag(), body]), sha256: createHash('sha256').update(plain).digest('hex') };
}

/** Decrypts and checks a backup. Throws if the key is wrong or the file was changed. */
export function decryptBackup(bytes: Buffer, key: Buffer): { backup: Backup; sha256: string } {
	if (!bytes.subarray(0, MAGIC.length).equals(MAGIC)) throw new Error('Not an Around the Sun backup.');
	const iv = bytes.subarray(5, 17);
	const tag = bytes.subarray(17, 33);
	const decipher = createDecipheriv('aes-256-gcm', key, iv);
	decipher.setAuthTag(tag);
	const plain = Buffer.concat([decipher.update(bytes.subarray(33)), decipher.final()]);
	const backup = JSON.parse(plain.toString('utf8')) as Backup;
	if (backup.format !== 'around-the-sun-backup') throw new Error('Not an Around the Sun backup.');
	return { backup, sha256: createHash('sha256').update(plain).digest('hex') };
}

// ---- restore checks ---------------------------------------------------------------

/** Upgrades an older backup to the current database version (one step per version that changed tables). */
const UPGRADES: Record<number, (b: Backup) => Backup> = {
	// Example for the future: 12: (b) => ({ ...b, tables: { ...b.tables, new_table: [] }, schema_version: 13 })
};

/**
 * Checks a backup can be restored for this person, upgrading it first if it's older.
 * Refuses: someone else's backup, or a backup from a NEWER database version.
 */
export function prepareRestore(backup: Backup, targetUserId: string, current = SCHEMA_VERSION): Backup {
	if (backup.user_id !== targetUserId) throw new Error('This backup belongs to someone else: refusing to restore it into this account.');
	if (backup.schema_version > current) {
		throw new Error(`This backup is from a newer version (${backup.schema_version}) than the database (${current}): refusing.`);
	}
	let b = backup;
	while (b.schema_version < current) {
		const step = UPGRADES[b.schema_version];
		b = step ? step(b) : { ...b, schema_version: b.schema_version + 1 };
	}
	for (const rows of Object.values(b.tables)) {
		for (const r of rows) {
			const owner = (r.user_id ?? r.id) as string | undefined;
			if (owner && owner !== targetUserId && 'user_id' in r) throw new Error('A row in this backup belongs to someone else: refusing.');
		}
	}
	return b;
}
