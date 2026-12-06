// "Couldn't load" is not "empty" (batch E-0, ADD-LATER 43; Dave, 1 Dec 2026).
// A failed database read used to look exactly like an empty list, which is how the
// 30 Nov "my Dump is empty" scare happened. Screens now note what failed and show
// a calm "Couldn't load your tasks. Nothing is lost." line with Try again.
import type { SupabaseClient } from '@supabase/supabase-js';
import { DB_VERSION, migrationName } from '#lib/db-version.ts';

type Read<T> = { data: T[] | null; error: unknown };

export type Tracker = ReturnType<typeof loadTracker>;

/** Collects which parts of a screen couldn't be read. */
export function loadTracker() {
	const failed = new Set<string>();
	return {
		/** The rows, or [] while remembering that `what` couldn't be loaded. */
		rows<T>(read: Read<T>, what: string): T[] {
			if (read.error || !read.data) failed.add(what);
			return read.data ?? [];
		},
		/** The single row (or null), remembering a failure. */
		one<T>(read: { data: T | null; error: unknown }, what: string): T | null {
			if (read.error) failed.add(what);
			return read.data ?? null;
		},
		/** For the page: e.g. ['tasks', 'habits'] (empty when everything loaded). */
		get list(): string[] {
			return [...failed];
		}
	};
}

export type DbCheck = { ok: true } | { ok: false; needed: string; message: string };

/**
 * Has the database had every update this version of the app needs? Each migration
 * from 0018 on replaces public.app_db_version() with its own number. A missing
 * function means an update before 0018 is the newest one run.
 */
export async function checkDbVersion(supabase: SupabaseClient): Promise<DbCheck> {
	const { data, error } = await supabase.rpc('app_db_version');
	// PGRST202 = "no such function": the database is from before 0018. Any other error
	// (e.g. the database is briefly unreachable) says nothing about updates, so no strip;
	// the screens' own "Couldn't load" lines cover that.
	if (error && error.code !== 'PGRST202') return { ok: true };
	const have = error ? 0 : Number(data);
	if (have >= DB_VERSION) return checkSkipped(supabase);
	const needed = migrationName(have >= 18 ? have + 1 : 18);
	const latest = migrationName(DB_VERSION);
	return {
		ok: false,
		needed,
		message:
			needed === latest
				? `Database update ${latest} hasn't been run on this project yet. Nothing is lost: run it in Supabase and reload.`
				: `Database updates ${needed} to ${latest} haven't been run on this project yet. Nothing is lost: run them in Supabase and reload.`
	};
}

/** The first update with the list (public.db_updates), and the first one the list can vouch for. */
export const FIRST_LISTED = 18;

/** Updates from 0018 up to `upTo` that aren't on the list, as "0022" style names (batch L-0). */
export function skippedUpdates(listed: number[], upTo = DB_VERSION): string[] {
	const have = new Set(listed);
	const out: string[] = [];
	for (let n = FIRST_LISTED; n <= upTo; n++) if (!have.has(n)) out.push(migrationName(n));
	return out;
}

/**
 * The newest number is right, but was an earlier update skipped? (Batch L-0: 0023 set the
 * number to 23 even where 0022 never ran, so the strip couldn't warn.) If the list can't be
 * read, that says nothing about updates: no strip.
 */
async function checkSkipped(supabase: SupabaseClient): Promise<DbCheck> {
	const { data, error } = await supabase.from('db_updates').select('n');
	if (error || !data) return { ok: true };
	const skipped = skippedUpdates(data.map((r) => Number(r.n)));
	if (!skipped.length) return { ok: true };
	const which = skipped.length === 1 ? `update ${skipped[0]} was` : `updates ${skipped.join(', ')} were`;
	return {
		ok: false,
		needed: skipped[0],
		message: `Database ${which} skipped on this project. Nothing is lost: run ${skipped.length === 1 ? 'it' : 'them'} in Supabase and reload.`
	};
}
