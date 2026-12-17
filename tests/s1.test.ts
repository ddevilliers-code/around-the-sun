// Batch S-1 (Dave, 17 Dec 2026): connect the real Google Calendar. Still a PRETEND Google here
// (no real calls, no cost), but this one behaves like the real one where it matters: it only
// returns events that END after timeMin and START before timeMax, and it sends them in pages.
// TEST project only, made-up events.
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import type { SupabaseClient } from '@supabase/supabase-js';
import { randomBytes } from 'node:crypto';
import { adminClient, ensureTestUsers, signInAs, type TestUser } from './test-supabase.ts';
import { API_OFF, missingScopes, SCOPES, setGoogleForTests, SIGN_IN_AGAIN, type GoogleConfig, type GoogleRequest, type GoogleResponse } from '../src/lib/server/google/client.ts';
import * as gsync from '../src/lib/server/google/sync.ts';
import { createGate } from '../src/lib/server/safety/gate.ts';
import { confirmProposal } from '../src/lib/server/safety/user-controls.ts';
import { todayIn } from '../src/lib/days.ts';
import { addDays } from '../src/lib/recurrence.ts';

const key = randomBytes(32);
const APP_CAL = 'ats-cal@group.calendar.google.com';
const TZ = 'Australia/Adelaide';
interface Ev { id: string; summary: string; start: { dateTime: string }; end: { dateTime: string } }

let ids: Record<TestUser, string>;
let alice: SupabaseClient;
let bob: SupabaseClient;
let today: string;
let calls: GoogleRequest[];
let events: Ev[];
let nextId: number;
let mode: 'ok' | 'expired' | 'down' | 'api-off';

/** The real time zone offset on a day ("+10:30" or "+09:30"), so the test holds all year. */
function offset(day: string): string {
	const name = new Intl.DateTimeFormat('en-US', { timeZone: TZ, timeZoneName: 'longOffset' }).formatToParts(new Date(`${day}T12:00:00Z`)).find((p) => p.type === 'timeZoneName')!.value;
	return name.replace('GMT', '');
}
const ev = (id: string, day: string, starts: string, ends: string): Ev => ({ id, summary: `Made-up ${id}`, start: { dateTime: `${day}T${starts}:00${offset(day)}` }, end: { dateTime: `${day}T${ends}:00${offset(day)}` } });

async function pretend(req: GoogleRequest): Promise<GoogleResponse> {
	calls.push(req);
	const u = new URL(req.url);
	if (u.pathname.endsWith('/token')) return mode === 'expired' ? { status: 400, json: { error: 'invalid_grant', error_description: 'Token has been expired or revoked.' } } : { status: 200, json: { access_token: 'AT', refresh_token: 'RT' } };
	if (mode === 'api-off') return { status: 403, json: { error: { message: 'Google Calendar API has not been used in project 1 before or it is disabled.' } } };
	if (u.pathname.endsWith('/calendarList')) return { status: 200, json: { items: [{ id: 'mine', summary: 'Mine', primary: true }] } };
	if (req.method === 'POST' && u.pathname.endsWith('/calendars')) return { status: 200, json: { id: APP_CAL } };
	if (mode === 'down') return { status: 503, json: { error: { message: 'Service unavailable' } } };
	if (req.method === 'GET') {
		const min = Date.parse(u.searchParams.get('timeMin')!);
		const max = Date.parse(u.searchParams.get('timeMax')!);
		const size = Number(u.searchParams.get('maxResults'));
		const at = Number(u.searchParams.get('pageToken') ?? 0);
		const all = events.filter((e) => Date.parse(e.end.dateTime) > min && Date.parse(e.start.dateTime) < max);
		return { status: 200, json: { items: all.slice(at, at + size), ...(at + size < all.length ? { nextPageToken: String(at + size) } : {}) } };
	}
	// A little slow, like the real thing, so two syncs at once really overlap.
	await new Promise((r) => setTimeout(r, 50));
	return { status: 200, json: { id: `g${nextId++}` } };
}
const config: GoogleConfig = { clientId: 'id', clientSecret: 'secret', key, send: pretend };
const eventWrites = () => calls.filter((c) => c.method !== 'GET' && /\/calendars\/[^/]+\/events/.test(c.url));
const conn = async () => (await gsync.getConnection(alice))!;
const sync = (force = false) => gsync.syncIfDue(alice, createGate(alice, 'calendar'), force);
const titles = async () => ((await alice.from('google_events').select('title, day, starts').order('day')).data ?? []) as { title: string; day: string; starts: string }[];

beforeAll(async () => {
	ids = await ensureTestUsers();
	alice = await signInAs('alice');
	bob = await signInAs('bob');
	today = todayIn(TZ);
	setGoogleForTests(config);
}, 60_000);
afterAll(() => setGoogleForTests(null));

beforeEach(async () => {
	calls = [];
	events = [];
	nextId = 1;
	mode = 'ok';
	const admin = adminClient();
	for (const id of Object.values(ids)) {
		for (const t of ['sync_links', 'google_events', 'connections', 'work_blocks', 'work_series', 'events', 'proposals', 'activity_log']) await admin.from(t).delete().eq('user_id', id);
		await admin.from('safety_settings').upsert({ user_id: id, ai_paused: false });
	}
	await admin.from('profiles').update({ time_zone: TZ }).eq('id', ids.alice);
	await gsync.saveConnection(alice, config, 'RT', 'AT');
	const r = await createGate(alice, 'calendar').run('calendar.approve', { calendars: ['mine'] });
	if (r.status !== 'proposed') throw new Error(`expected a proposal, got ${r.status}`);
	const ok = await confirmProposal(alice, r.proposalId, 1);
	if (!ok.ok) throw new Error(ok.message);
	calls = [];
});

describe('Every event arrives', () => {
	it("this morning's early event is copied (it ended before midnight UTC)", async () => {
		events = [ev('early', today, '07:00', '08:00')];
		expect(await sync()).toBe('done');
		expect(await titles()).toEqual([{ title: 'Made-up early', day: today, starts: '07:00:00' }]);
	});

	it('more than one page of events all arrive', async () => {
		events = Array.from({ length: 620 }, (_, i) => ev(`e${i}`, addDays(today, 1 + (i % 60)), '09:00', '10:00'));
		expect(await sync()).toBe('done');
		const { count } = await alice.from('google_events').select('id', { count: 'exact', head: true });
		expect(count).toBe(620);
	});

	it('events 5 months ahead and last week show; far outside does not', async () => {
		events = [ev('last-week', addDays(today, -7), '09:00', '10:00'), ev('months', addDays(today, 150), '09:00', '10:00'), ev('too-old', addDays(today, -40), '09:00', '10:00'), ev('too-far', addDays(today, 200), '09:00', '10:00')];
		expect(await sync()).toBe('done');
		expect((await titles()).map((t) => t.title)).toEqual(['Made-up last-week', 'Made-up months']);
	});
});

describe('One sync at a time', () => {
	it('two at once write each event to Google once, and only into “Around the Sun”', async () => {
		const { data: cat } = await alice.from('categories').select('id').limit(1).single();
		for (const n of [1, 2, 3]) {
			const { error } = await alice.from('events').insert({ title: `Made-up app event ${n}`, category_id: cat!.id, day: addDays(today, n), starts: '10:00', ends: '11:00' });
			expect(error).toBeNull();
		}
		const both = await Promise.all([sync(), sync(true)]);
		expect(both.filter((o) => o === 'done').length).toBe(1);
		expect(eventWrites().length).toBe(3);
		expect(eventWrites().every((c) => c.url.includes(encodeURIComponent(APP_CAL)))).toBe(true);
	});

	it('not again within 15 minutes, unless you press Sync now', async () => {
		expect(await sync()).toBe('done');
		expect(await sync()).toBe('not-due');
		expect(await sync(true)).toBe('done');
	});

	it('a sync that was cut off does not block the next one for ever', async () => {
		await adminClient().from('connections').update({ sync_started_at: new Date(Date.now() - 2 * 60_000).toISOString() }).eq('user_id', ids.alice);
		expect(await sync(true)).toBe('busy');
		await adminClient().from('connections').update({ sync_started_at: new Date(Date.now() - 20 * 60_000).toISOString() }).eq('user_id', ids.alice);
		expect(await sync()).toBe('done');
	});
});

describe('Honest about failures', () => {
	it('a failed sync leaves “Last synced” alone, keeps the copied events, and says why', async () => {
		events = [ev('kept', addDays(today, 1), '09:00', '10:00')];
		await sync();
		const before = (await conn()).last_sync_at;
		expect(before).not.toBeNull();
		mode = 'down';
		expect(await sync(true)).toBe('failed');
		const after = await conn();
		expect(after.last_sync_at).toBe(before);
		expect(after.last_error).toContain('Service unavailable');
		expect((await titles()).length).toBe(1);
		mode = 'ok';
		expect(await sync(true)).toBe('done'); // straight away, no waiting
		expect((await conn()).last_error).toBeNull();
	});

	it('an expired sign-in asks you to sign in again', async () => {
		mode = 'expired';
		expect(await sync()).toBe('failed');
		expect((await conn()).last_error).toBe(SIGN_IN_AGAIN);
		expect(await gsync.googleState(alice)).toMatchObject({ problem: true, line: 'Google stopped syncing. Sign in again in Settings.' });
	});

	it('signing in again starts from not approved', async () => {
		await gsync.saveConnection(alice, config, 'RT2', 'AT');
		expect((await conn()).approved_at).toBeNull();
		expect(await sync(true)).toBe('not-due');
		expect(calls.filter((c) => c.url.includes('/events'))).toEqual([]);
	});

	it('says plainly when the Calendar API is off, or a permission was not given', async () => {
		mode = 'api-off';
		await expect(gsync.saveConnection(alice, config, 'RT', 'AT')).rejects.toThrow(API_OFF);
		expect(missingScopes(SCOPES.join(' '))).toEqual([]);
		expect(missingScopes(`openid ${SCOPES[0]}`)).toEqual([SCOPES[1], SCOPES[2]]);
	});

	it('the quiet line', () => {
		const now = Date.parse('2027-01-05T10:00:00Z');
		const line = (last_sync_at: string | null, last_error: string | null = null, approved_at: string | null = 'x') => gsync.googleLine({ approved_at, last_sync_at, last_error }, now).line;
		expect(line(null)).toBe('Google: not synced yet.');
		expect(line('2027-01-05T09:55:00Z')).toBe('Google: synced 5 min ago.');
		expect(line('2027-01-05T07:00:00Z')).toBe('Google: synced 3 h ago.');
		expect(line('2027-01-01T10:00:00Z', 'x')).toBe('Google didn’t sync last time (synced 4 days ago). Details in Settings.');
		expect(line(null, null, null)).toContain('Approve it');
	});
});

describe('Guardrails', () => {
	it('opening a screen never calls Google', async () => {
		await gsync.googleEventsFor(alice, today, today);
		expect((await gsync.googleState(alice))!.due).toBe(true);
		expect(calls).toEqual([]);
	});

	it('the access asked for is still the same three permissions, none that can edit your own calendars', () => {
		expect(SCOPES.map((s) => s.split('/auth/')[1])).toEqual(['calendar.calendarlist.readonly', 'calendar.events.readonly', 'calendar.app.created']);
	});

	it('the pause switch stops it', async () => {
		await adminClient().from('safety_settings').upsert({ user_id: ids.alice, ai_paused: true });
		expect(await sync(true)).toBe('not-due');
		expect(calls).toEqual([]);
	});

	it("Bob can't see Alice's sync, or mark it as running", async () => {
		events = [ev('private', addDays(today, 1), '09:00', '10:00')];
		await sync();
		expect(await gsync.googleState(bob)).toBeNull();
		expect(await gsync.googleEventsFor(bob, today, addDays(today, 7))).toEqual([]);
		await bob.from('connections').update({ sync_started_at: new Date().toISOString() }).eq('user_id', ids.alice);
		expect((await conn()).sync_started_at).toBeNull();
	});
});
