// Batch L-0 (ADD-LATER 80 e): every Save on Settings, the nightly review and the weekly
// review, pressed as Test Alice, really sticks; and Bob's presses never touch Alice's rows.
// Also the small rules behind "Saved ✓", the skipped-update check and the wheels. TEST project only.
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import type { SupabaseClient } from '@supabase/supabase-js';
import { adminClient, ensureTestUsers, signInAs, type TestUser } from './test-supabase.ts';
import { form } from './form-data.ts';
import { actions as settings } from '../src/routes/(app)/settings/+page.server.ts';
import { actions as weekly } from '../src/routes/(app)/review/+page.server.ts';
import { actions as nightly } from '../src/routes/(app)/plan/review/+page.server.ts';
import { reviewWeek } from '../src/lib/review.ts';
import { todayFor } from '../src/lib/server/tasks.ts';
import { saidAfter } from '../src/lib/forms.ts';
import { skippedUpdates } from '../src/lib/server/load.ts';
import { ARMED_MS, KEEP_MS, wheelIntent } from '../src/lib/wheel-guard.ts';
import { DB_VERSION } from '../src/lib/db-version.ts';

let ids: Record<TestUser, string>;
let alice: SupabaseClient;
let bob: SupabaseClient;
let before: Record<string, unknown> | null;
const PROFILE = 'usual_wake, usual_sleep, day_ends_at, work_mode, pay_cycle, pay_anchor, food_likes, food_dislikes, ai_monthly_cap_usd';

const ev = (db: SupabaseClient, who: TestUser, body?: FormData) =>
	({ locals: { supabase: db, user: { id: ids[who] } }, request: new Request('http://localhost/x', { method: 'POST', body }), cookies: { set() {} } }) as never;
const message = (r: unknown) => (r as { message?: string; data?: { message?: string } }).message ?? (r as { data?: { message?: string } }).data?.message;
const profile = async () => (await adminClient().from('profiles').select(PROFILE).eq('id', ids.alice).single()).data as Record<string, unknown>;

beforeAll(async () => {
	ids = await ensureTestUsers();
	alice = await signInAs('alice');
	bob = await signInAs('bob');
	before = (await adminClient().from('profiles').select(PROFILE).eq('id', ids.alice).single()).data;
}, 60_000);

afterAll(async () => {
	if (before) await adminClient().from('profiles').update(before).eq('id', ids.alice);
});

describe('Every Save sticks (Test Alice)', () => {
	it('Settings: awake hours, day end, work and pay, food likes, AI cap', async () => {
		expect(message(await settings.awake(ev(alice, 'alice', form({ wake: '06:30', sleep: '22:45' }))))).toMatch(/06:30/);
		expect(message(await settings.dayEnd(ev(alice, 'alice', form({ day_ends_at: '02:00' }))))).toMatch(/ends at/);
		expect(message(await settings.work(ev(alice, 'alice', form({ work_mode: 'hybrid', pay_cycle: 'weekly', pay_anchor: '2026-12-04' }))))).toBe('Work and pay saved.');
		expect(message(await settings.food(ev(alice, 'alice', form({ food_likes: 'salmon', food_dislikes: 'coriander' }))))).toBe('Food likes and dislikes saved.');
		expect(message(await settings.aiCap(ev(alice, 'alice', form({ cap: '12.5' }))))).toMatch(/12\.50/);
		const p = await profile();
		expect(String(p.usual_wake).slice(0, 5)).toBe('06:30');
		expect(String(p.usual_sleep).slice(0, 5)).toBe('22:45');
		expect(String(p.day_ends_at).slice(0, 5)).toBe('02:00');
		expect(p).toMatchObject({ work_mode: 'hybrid', pay_cycle: 'weekly', pay_anchor: '2026-12-04', food_likes: 'salmon', food_dislikes: 'coriander' });
		expect(Number(p.ai_monthly_cap_usd)).toBe(12.5);
	});

	it('a wrong value says what is wrong and saves nothing', async () => {
		const r = await settings.work(ev(alice, 'alice', form({ work_mode: 'astronaut', pay_cycle: 'weekly' })));
		expect(message(r)).toBe('Pick a work mode.');
		expect((await profile()).work_mode).toBe('hybrid');
	});

	it('the nightly check-in', async () => {
		const day = await todayFor(alice);
		await adminClient().from('checkins').delete().eq('user_id', ids.alice).eq('day', day);
		await nightly.checkin(ev(alice, 'alice', form({ mood: '4', energy: '3', sleep_quality: '5', sleep_hours: '7.5' })));
		const c = (await adminClient().from('checkins').select('mood, energy, sleep_quality, sleep_hours').eq('user_id', ids.alice).eq('day', day).single()).data;
		expect(c).toMatchObject({ mood: 4, energy: 3, sleep_quality: 5 });
		expect(Number(c?.sleep_hours)).toBe(7.5);
	});

	it('the weekly review: balance and Finish', async () => {
		const week = reviewWeek(await todayFor(alice));
		const cat = (await alice.from('categories').select('id').order('position').limit(1).single()).data!.id as string;
		await weekly.balance(ev(alice, 'alice', form({ week: week.start, [`r_${cat}`]: '4' })));
		const rated = (await adminClient().from('balance_ratings').select('rating').eq('user_id', ids.alice).eq('week_start', week.start).eq('category_id', cat).single()).data;
		expect(rated?.rating).toBe(4);
		await weekly.finish(ev(alice, 'alice', form({ week: week.start, weight_kg: '', note: 'Good week' })));
		const done = (await adminClient().from('weekly_reviews').select('note, done_at').eq('user_id', ids.alice).eq('week_start', week.start).single()).data;
		expect(done?.note).toBe('Good week');
		expect(done?.done_at).toBeTruthy();
	});

	it("Bob's Saves change only Bob's own rows", async () => {
		const aliceBefore = await profile();
		await settings.food(ev(bob, 'bob', form({ food_likes: 'hacked', food_dislikes: 'hacked' })));
		await settings.aiCap(ev(bob, 'bob', form({ cap: '999' })));
		expect(await profile()).toEqual(aliceBefore);
	});
});

describe('"Saved ✓" beside the button', () => {
	it('shows the action’s own words, "Saved ✓" when there are none, and problems as problems', () => {
		expect(saidAfter({ type: 'success', status: 200, data: { message: 'Work and pay saved.' }, location: '/settings' })).toEqual({ text: 'Work and pay saved. ✓', bad: false });
		expect(saidAfter({ type: 'success', status: 200, data: { message: 'Saved ✓' }, location: '/settings' })).toEqual({ text: 'Saved ✓', bad: false });
		expect(saidAfter({ type: 'success', status: 200, location: '/settings' })).toEqual({ text: 'Saved ✓', bad: false });
		expect(saidAfter({ type: 'failure', status: 400, data: { message: 'Pick a work mode.' }, location: '/settings' })).toEqual({ text: 'Pick a work mode.', bad: true });
		expect(saidAfter({ type: 'redirect', status: 303, location: '/login' })).toBeNull();
	});
});

describe('A skipped database update is noticed', () => {
	it('lists any update from 0018 on that isn’t on the list', () => {
		const all = Array.from({ length: DB_VERSION - 17 }, (_, i) => 18 + i);
		expect(skippedUpdates(all)).toEqual([]);
		expect(skippedUpdates(all.filter((n) => n !== 22))).toEqual(['0022']);
		expect(skippedUpdates([18, 19, 23, 24, 25, 26], 26)).toEqual(['0020', '0021', '0022']);
	});

	it('the test database has every update on its list, and the list can’t be changed from the app', async () => {
		const { data, error } = await alice.from('db_updates').select('n');
		expect(error).toBeNull();
		expect(skippedUpdates((data ?? []).map((r) => Number(r.n)))).toEqual([]);
		expect((await alice.from('db_updates').insert({ n: 9000 })).error).not.toBeNull();
		await alice.from('db_updates').delete().eq('n', 22);
		expect((await adminClient().from('db_updates').select('n').eq('n', 22)).data).toHaveLength(1);
	});
});

describe('Wheels only move when you mean to', () => {
	it('a scroll with no touch, click or key first never changes the value', () => {
		let t = 0;
		const w = wheelIntent(() => t);
		expect(w.meant()).toBe(false);
		t = 5000;
		expect(w.meant()).toBe(false);
	});

	it('after a touch it counts, momentum keeps it counting, then it stops', () => {
		let t = 0;
		const w = wheelIntent(() => t);
		w.arm();
		t = ARMED_MS - 1;
		expect(w.meant()).toBe(true);
		t += KEEP_MS - 1;
		expect(w.meant()).toBe(true);
		t += KEEP_MS + 1;
		expect(w.meant()).toBe(false);
	});

	it('the mouse wheel moves it only after it was clicked, until you click elsewhere', () => {
		const w = wheelIntent(() => 0);
		expect(w.engaged).toBe(false);
		w.arm();
		expect(w.engaged).toBe(true);
		w.release();
		expect(w.engaged).toBe(false);
	});
});
