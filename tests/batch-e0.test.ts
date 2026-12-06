// Batch E-0 (Dave, 1 Dec 2026): "couldn't load" is not "empty", the database update
// check, the live site's security settings, and the "update ready" line.
// ADD-LATER 43–45. (The backup fix is in backup.test.ts, the AI cap in ai-budget.test.ts.)
import { describe, expect, it } from 'vitest';
import { readdirSync, readFileSync } from 'node:fs';
import type { SupabaseClient } from '@supabase/supabase-js';
import { checkDbVersion, loadTracker } from '../src/lib/server/load.ts';
import { DB_VERSION, migrationName } from '../src/lib/db-version.ts';
import { SECURITY_HEADERS } from '../src/lib/server/security.ts';
import { signInAs } from './test-supabase.ts';

const src = (path: string) => readFileSync(new URL(`../${path}`, import.meta.url), 'utf8');

/** A pretend database that only answers app_db_version(). */
// Batch L-0: `listed` is the list of updates run (public.db_updates); null = it can't be read.
const ALL_LISTED = Array.from({ length: DB_VERSION - 17 }, (_, i) => 18 + i);
const fakeDb = (answer: { data?: unknown; error?: { code: string; message: string } | null }, listed: number[] | null = ALL_LISTED) =>
	({
		rpc: async () => ({ data: answer.data ?? null, error: answer.error ?? null }),
		from: () => ({ select: async () => (listed ? { data: listed.map((n) => ({ n })), error: null } : { data: null, error: { code: '42P01', message: 'no such table' } }) })
	}) as unknown as SupabaseClient;

describe("Couldn't load is not empty (ADD-LATER 43)", () => {
	it('a failed read is remembered by name; a good read (even an empty one) is not', () => {
		const t = loadTracker();
		expect(t.rows({ data: [], error: null }, 'habits')).toEqual([]);
		expect(t.rows({ data: [{ id: 1 }], error: null }, 'events')).toEqual([{ id: 1 }]);
		expect(t.rows({ data: null, error: { message: 'column tasks.block_id does not exist' } }, 'tasks')).toEqual([]);
		expect(t.list).toEqual(['tasks']);
	});

	it('the same thing failing twice is listed once', () => {
		const t = loadTracker();
		t.rows({ data: null, error: { message: 'x' } }, 'tasks');
		t.rows({ data: null, error: { message: 'x' } }, 'tasks');
		expect(t.list).toEqual(['tasks']);
	});

	it('every main screen shows the line, and its load reports what failed', () => {
		for (const screen of ['today', 'plan', 'calendar', 'habits', 'goals', 'plan/review']) {
			expect(src(`src/routes/(app)/${screen}/+page.svelte`)).toContain('<LoadProblem items={data.couldNotLoad} />');
			expect(src(`src/routes/(app)/${screen}/+page.server.ts`)).toContain('couldNotLoad: track.list');
		}
		expect(src('src/lib/components/LoadProblem.svelte')).toContain('Nothing is lost.');
	});
});

describe('Database update check (ADD-LATER 43)', () => {
	it('up to date: no strip', async () => {
		expect(await checkDbVersion(fakeDb({ data: DB_VERSION }))).toEqual({ ok: true });
	});

	it('newest number right but an earlier update skipped: the strip names it (batch L-0)', async () => {
		const r = await checkDbVersion(fakeDb({ data: DB_VERSION }, ALL_LISTED.filter((n) => n !== 22)));
		expect(r).toMatchObject({ ok: false, needed: '0022' });
		if (!r.ok) expect(r.message).toMatch(/0022 was skipped.*Nothing is lost/);
	});

	it("the list can't be read: no strip (that says nothing about updates)", async () => {
		expect(await checkDbVersion(fakeDb({ data: DB_VERSION }, null))).toEqual({ ok: true });
	});

	it('a database from before 0018 (no version function yet) names the update to run', async () => {
		const r = await checkDbVersion(fakeDb({ error: { code: 'PGRST202', message: 'Could not find the function' } }));
		expect(r).toMatchObject({ ok: false, needed: '0018' });
		if (!r.ok) expect(r.message).toMatch(/0018.*been run.*Nothing is lost/);
	});

	it('several updates behind: names the range', async () => {
		const r = await checkDbVersion(fakeDb({ data: DB_VERSION - 2 }));
		if (DB_VERSION - 2 >= 18) {
			expect(r).toMatchObject({ ok: false, needed: migrationName(DB_VERSION - 1) });
			if (!r.ok) expect(r.message).toContain(`to ${migrationName(DB_VERSION)}`);
		} else expect(r.ok).toBe(false);
	});

	it("the database being briefly unreachable is NOT reported as a missing update", async () => {
		expect(await checkDbVersion(fakeDb({ error: { code: 'PGRST301', message: 'timeout' } }))).toEqual({ ok: true });
	});

	it('the newest migration file sets the same number the app needs', () => {
		const file = readdirSync(new URL('../supabase/migrations/', import.meta.url)).find((f) => f.startsWith(`${migrationName(DB_VERSION)}_`));
		expect(file, `a migration file numbered ${migrationName(DB_VERSION)}`).toBeTruthy();
		const sql = src(`supabase/migrations/${file}`);
		expect(sql).toMatch(new RegExp(`select ${DB_VERSION};`));
	});

	it('the TEST project has had every update run (fails until 0018 is run there)', async () => {
		const alice = await signInAs('alice');
		expect(await checkDbVersion(alice)).toEqual({ ok: true });
	});
});

describe('Security settings on the live site (ADD-LATER 44)', () => {
	it('the standard safety headers, with the microphone allowed for the voice dump', () => {
		expect(SECURITY_HEADERS['X-Frame-Options']).toBe('DENY');
		expect(SECURITY_HEADERS['X-Content-Type-Options']).toBe('nosniff');
		expect(SECURITY_HEADERS['Referrer-Policy']).toBe('strict-origin-when-cross-origin');
		expect(SECURITY_HEADERS['Permissions-Policy']).toContain('microphone=(self)');
		expect(SECURITY_HEADERS['Permissions-Policy']).toContain('camera=()');
		expect(src('src/hooks.server.ts')).toMatch(/response\.headers\.set\(name, value\)/);
	});

	it('a content security policy: scripts only from the app, never shown inside another site', () => {
		const config = src('vite.config.ts');
		expect(config).toMatch(/'script-src': \['self'\]/);
		expect(config).toMatch(/'frame-ancestors': \['none'\]/);
		expect(config).toMatch(/'object-src': \['none'\]/);
		expect(config).not.toMatch(/'script-src': \[[^\]]*unsafe/);
	});

	it('the login cookie is locked away from page scripts', () => {
		expect(src('src/hooks.server.ts')).toMatch(/httpOnly: true/);
	});
});

describe('"Update ready: tap to refresh" (ADD-LATER 45)', () => {
	it('the app checks for new versions and shows one quiet line', () => {
		expect(src('vite.config.ts')).toMatch(/pollInterval/);
		const layout = src('src/routes/(app)/+layout.svelte');
		expect(layout).toContain('updated.current');
		expect(layout).toContain('Update ready: tap to refresh');
	});
});
