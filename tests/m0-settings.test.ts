// Batch M-0 (Dave, 7 Dec 2026): the time zone setting and the section button favourites.
// Saves stick, made-up values are refused (by the app and by the database), Bob can't
// touch Alice's, and "today" follows the zone. TEST project only, made-up data.
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import type { SupabaseClient } from '@supabase/supabase-js';
import { adminClient, ensureTestUsers, signInAs, type TestUser } from './test-supabase.ts';
import { form } from './form-data.ts';
import { actions as settings } from '../src/routes/(app)/settings/+page.server.ts';
import { isTimeZoneChoice, TIME_ZONE_CHOICES, todayIn, timeNowIn, isValidTimeZone } from '../src/lib/days.ts';
import { SECTIONS } from '../src/lib/sections.ts';
import { todayFor } from '../src/lib/server/tasks.ts';
import { goneFrom, localDate } from '../src/lib/deleted.ts';

let ids: Record<TestUser, string>;
let alice: SupabaseClient;
let bob: SupabaseClient;
let before: Record<string, unknown> | null;
const COLS = 'time_zone, wheel_favourites';

const ev = (db: SupabaseClient, who: TestUser, body?: FormData) =>
	({ locals: { supabase: db, user: { id: ids[who] } }, request: new Request('http://localhost/x', { method: 'POST', body }), cookies: { set() {} } }) as never;
const message = (r: unknown) => (r as { message?: string; data?: { message?: string } }).message ?? (r as { data?: { message?: string } }).data?.message;
const status = (r: unknown) => (r as { status?: number }).status;
const mine = async (who: TestUser) => (await adminClient().from('profiles').select(COLS).eq('id', ids[who]).single()).data as { time_zone: string; wheel_favourites: string[] };

beforeAll(async () => {
	ids = await ensureTestUsers();
	alice = await signInAs('alice');
	bob = await signInAs('bob');
	before = (await adminClient().from('profiles').select(COLS).eq('id', ids.alice).single()).data;
	await adminClient().from('profiles').update({ time_zone: 'Australia/Adelaide', wheel_favourites: [] }).in('id', Object.values(ids));
}, 60_000);

afterAll(async () => {
	await adminClient().from('profiles').update({ time_zone: 'Australia/Adelaide', wheel_favourites: [] }).eq('id', ids.bob);
	if (before) await adminClient().from('profiles').update(before).eq('id', ids.alice);
});

describe('Time zone (logic)', () => {
	it('every choice is a real zone the device knows', () => {
		for (const z of TIME_ZONE_CHOICES) expect(isValidTimeZone(z.value), z.value).toBe(true);
		expect(TIME_ZONE_CHOICES[0].value).toBe('Australia/Adelaide');
	});
	it('only the listed zones are accepted', () => {
		expect(isTimeZoneChoice('Australia/Perth')).toBe(true);
		for (const bad of ['Mars/Olympus', '', 'Australia/perth', 'Europe/Kyiv', null, 42]) expect(isTimeZoneChoice(bad)).toBe(false);
	});
	it('"today" follows the zone (same moment, different days)', () => {
		const moment = new Date('2026-12-07T14:30:00Z'); // 1 am Tue in Adelaide, 10:30 pm Mon in Perth
		expect(todayIn('Australia/Adelaide', moment)).toBe('2026-12-08');
		expect(todayIn('Australia/Perth', moment)).toBe('2026-12-07');
		expect(todayIn('Pacific/Auckland', moment)).toBe('2026-12-08');
		expect(timeNowIn('Australia/Perth', moment).toLowerCase()).toMatch(/10:30\s?pm/);
	});
	it('Recently deleted dates follow the zone too', () => {
		expect(localDate('2026-12-07T14:30:00Z', 'Australia/Perth')).toBe('2026-12-07');
		expect(localDate('2026-12-07T14:30:00Z', 'Australia/Adelaide')).toBe('2026-12-08');
		expect(goneFrom('2026-12-07T14:30:00Z', 'Australia/Perth')).toBe('2027-03-07');
	});
});

describe('Time zone (Test Alice)', () => {
	it('saves, and "today" uses it', async () => {
		expect(message(await settings.timeZone(ev(alice, 'alice', form({ time_zone: 'Australia/Perth' }))))).toMatch(/Perth/);
		expect((await mine('alice')).time_zone).toBe('Australia/Perth');
		expect(await todayFor(alice)).toBe(todayIn('Australia/Perth', new Date(), String((await alice.from('profiles').select('day_ends_at').single()).data?.day_ends_at ?? '03:00')));
	});
	it('a made-up zone is refused and nothing changes', async () => {
		const r = await settings.timeZone(ev(alice, 'alice', form({ time_zone: 'Mars/Olympus' })));
		expect(status(r)).toBe(400);
		expect((await mine('alice')).time_zone).toBe('Australia/Perth');
	});
	it("Bob's save changes only Bob", async () => {
		await settings.timeZone(ev(bob, 'bob', form({ time_zone: 'Europe/London' })));
		expect((await mine('bob')).time_zone).toBe('Europe/London');
		expect((await mine('alice')).time_zone).toBe('Australia/Perth');
		await bob.from('profiles').update({ time_zone: 'UTC' }).eq('id', ids.alice);
		expect((await mine('alice')).time_zone).toBe('Australia/Perth');
	});
});

describe('Section button favourites (Test Alice)', () => {
	it('save up to 3, in section order', async () => {
		expect(message(await settings.wheelFavourites(ev(alice, 'alice', form({ fav: ['/food', '/habits'] }))))).toMatch(/Favourites saved/);
		expect((await mine('alice')).wheel_favourites).toEqual(['/food', '/habits']);
	});
	it('more than 3 is refused, and nothing changes', async () => {
		const r = await settings.wheelFavourites(ev(alice, 'alice', form({ fav: ['/today', '/plan', '/food', '/habits'] })));
		expect(status(r)).toBe(400);
		expect((await mine('alice')).wheel_favourites).toEqual(['/food', '/habits']);
	});
	it('addresses that are not sections are dropped; repeats count once', async () => {
		await settings.wheelFavourites(ev(alice, 'alice', form({ fav: ['/food', '/food', 'https://evil.example', '/settings'] })));
		expect((await mine('alice')).wheel_favourites).toEqual(['/food']);
	});
	it('none picked clears them', async () => {
		expect(message(await settings.wheelFavourites(ev(alice, 'alice', form({}))))).toMatch(/No favourites/);
		expect((await mine('alice')).wheel_favourites).toEqual([]);
	});
	it('the database refuses more than 3 or a non-section, even sent directly', async () => {
		for (const bad of [['/today', '/plan', '/food', '/habits'], ['https://evil.example'], ['/settings']])
			expect((await alice.from('profiles').update({ wheel_favourites: bad }).eq('id', ids.alice)).error, bad.join()).not.toBeNull();
	});
	it('the database list matches the app sections', () => {
		// 0030 allows exactly these: if a section is added, the migration needs a new list.
		expect(SECTIONS.map((s) => s.href)).toEqual(['/today', '/plan', '/calendar', '/habits', '/goals', '/food', '/invoices']);
	});
	it("Bob can't change Alice's", async () => {
		await bob.from('profiles').update({ wheel_favourites: ['/food'] }).eq('id', ids.alice);
		expect((await mine('alice')).wheel_favourites).toEqual([]);
	});
});
