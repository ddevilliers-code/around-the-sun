// Batch O-3 (Dave, 11 Dec 2026): the workflow loop. Capture → Plan → Do → Review in the
// menu, the week board (Backlog · This week · Today · Done), the morning check-in.
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { existsSync, readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import type { SupabaseClient } from '@supabase/supabase-js';
import { adminClient, ensureTestUsers, signInAs, type TestUser } from './test-supabase.ts';
import { AREAS, PHONE_BAR, STAGES, areaLabel } from '../src/lib/sections.ts';
import { boardColumns, hoursText, weekHours } from '../src/lib/week-board.ts';
import { checkinDue, clockIn, LIGHT_UP_MAX } from '../src/lib/checkin.ts';
import { captureSummary } from '../src/lib/capture.ts';
import { DB_VERSION } from '../src/lib/db-version.ts';
import { ACTIONS } from '../src/lib/server/safety/registry.ts';
import { weekStart } from '../src/lib/recurrence.ts';
import * as tasks from '../src/lib/server/tasks.ts';

const read = (f: string) => readFileSync(f, 'utf8');

describe('the four stages', () => {
	it('are Capture, Plan, Do, Review, in that order, each with a screen', () => {
		expect(STAGES.map((s) => s.label)).toEqual(['Capture', 'Plan', 'Do', 'Review']);
		for (const s of STAGES) expect(existsSync(resolve('src/routes/(app)', `.${s.href}`, '+page.svelte')), s.href).toBe(true);
	});
	it("are the phone's bottom bar; the areas open from More", () => {
		expect([...PHONE_BAR]).toEqual([...STAGES.map((s) => s.href), '/money']); // batch W-1: Money has its own spot
		expect(AREAS.map((a) => a.label)).toEqual(['Body & Mind', 'Money']);
	});
	it('the top bar names the stage you are in', () => {
		expect(areaLabel('/capture')).toBe('Capture');
		expect(areaLabel('/week')).toBe('Plan');
		expect(areaLabel('/today')).toBe('Do');
		expect(areaLabel('/review')).toBe('Review');
		expect(areaLabel('/plan')).toBe('Plan');
	});
	it('old addresses still work: the Plan screen is still at /plan', () => {
		expect(existsSync('src/routes/(app)/plan/+page.svelte')).toBe(true);
		expect(existsSync('src/routes/(app)/review/+page.svelte')).toBe(true);
	});
});

describe('week board columns (logic)', () => {
	const today = '2026-12-10'; // a Thursday; the week is Mon 7 to Sun 13
	const t = (id: string, o: Partial<{ planned_for: string | null; done_at: string | null; sprint_week: string | null }> = {}) => ({ id, planned_for: null, done_at: null, sprint_week: null, ...o });
	it('the week starts on Monday', () => expect(weekStart(today)).toBe('2026-12-07'));
	it('sorts open tasks into the right columns', () => {
		const c = boardColumns(
			[
				t('backlog'),
				t('old-day', { planned_for: '2026-12-08' }), // was on Tuesday, never done, never picked
				t('picked', { sprint_week: '2026-12-07' }),
				t('tomorrow', { planned_for: '2026-12-11' }),
				t('today', { planned_for: today }),
				t('today-picked', { planned_for: today, sprint_week: '2026-12-07' }),
				t('leftover', { sprint_week: '2026-11-30' }),
				t('next-week', { planned_for: '2026-12-15' })
			],
			[],
			today
		);
		expect(c.backlog.map((x) => x.id)).toEqual(['backlog', 'old-day']);
		expect(c.week.map((x) => x.id)).toEqual(['picked', 'tomorrow']);
		expect(c.today.map((x) => x.id)).toEqual(['today', 'today-picked']);
		expect(c.leftover.map((x) => x.id)).toEqual(['leftover']);
		expect(Object.values(c).flat().some((x) => x.id === 'next-week')).toBe(false);
	});
	it("last week's unfinished picks never roll over by themselves", () => {
		const c = boardColumns([t('a', { sprint_week: '2026-11-30' })], [], today);
		expect(c.week).toHaveLength(0);
		expect(c.leftover).toHaveLength(1);
	});
	it('Done shows what was finished from this week only', () => {
		const c = boardColumns(
			[],
			[
				t('picked-done', { done_at: '2026-12-09T03:00:00Z', sprint_week: '2026-12-07' }),
				t('day-done', { done_at: '2026-12-08T03:00:00Z', planned_for: '2026-12-08' }),
				t('stray-done', { done_at: '2026-12-09T03:00:00Z' }),
				t('last-week', { done_at: '2026-12-06T23:00:00Z', sprint_week: '2026-11-30' })
			],
			today
		);
		expect(c.done.map((x) => x.id)).toEqual(['picked-done', 'day-done']);
	});
	it('hours picked against free hours: room, tight from 80%, over', () => {
		const mk = (n: number) => [{ minutes: n, guessed: false }];
		expect(weekHours(mk(60), 600).level).toBe('room');
		expect(weekHours(mk(500), 600).level).toBe('tight');
		expect(weekHours(mk(700), 600).level).toBe('over');
		expect(weekHours([{ minutes: 30, guessed: true }, { minutes: 45, guessed: false }], 600)).toMatchObject({ pickedMinutes: 75, guessed: 1 });
		expect(hoursText(210)).toBe('3 h 30');
		expect(hoursText(120)).toBe('2 h');
		expect(hoursText(45)).toBe('45 min');
	});
	it('the free-hours figure is labelled as an estimate and says what it takes off (habits too, since batch Q-1)', () => {
		expect(read('src/routes/(app)/week/+page.svelte')).toMatch(/Estimate: awake hours minus .*fixed events, work and habits/);
	});
});

describe('morning check-in (logic)', () => {
	it('shows from your wake time, once a day', () => {
		expect(checkinDue({ lastDone: null, today: '2026-12-10', now: '06:59', wake: '07:00' })).toBe(false);
		expect(checkinDue({ lastDone: null, today: '2026-12-10', now: '07:00', wake: '07:00:00' })).toBe(true);
		expect(checkinDue({ lastDone: '2026-12-09', today: '2026-12-10', now: '09:30', wake: '07:00' })).toBe(true);
		expect(checkinDue({ lastDone: '2026-12-10', today: '2026-12-10', now: '09:30', wake: '07:00' })).toBe(false);
	});
	it('reads the clock in your time zone, 24-hour', () => {
		const at = new Date('2026-12-10T22:05:00Z');
		expect(clockIn('Australia/Adelaide', at)).toBe('08:35');
		expect(clockIn('UTC', at)).toBe('22:05');
	});
	it('at most three can be lit', () => expect(LIGHT_UP_MAX).toBe(3));
	it('sends no alert: it is a panel on Today (alerts wait for batch O-4)', () => {
		const src = read('src/lib/components/MorningCheckin.svelte');
		expect(src).not.toMatch(/Notification|pushManager|showNotification/);
		expect(read('src/routes/(app)/today/+page.svelte')).toMatch(/\{#if data\.checkin\}\s*<MorningCheckin/);
	});
});

describe('Capture', () => {
	it('says what still needs you, and never claims something was sorted for you', () => {
		const s = (c: string | null, r: string | null) => ({ ai_suggestion: { category_id: c, rank: r } });
		expect(captureSummary([]).text).toBe('Nothing to sort. All clear.');
		expect(captureSummary([s('c', 'A'), s('c', 'B'), s(null, 'A'), {}])).toMatchObject({ total: 4, suggested: 2, needYou: 2, text: '2 ready to accept, 2 need you.' });
		expect(captureSummary([{}]).text).toBe('1 needs you.');
		expect(captureSummary([s('c', 'A')]).text).toBe('1 ready to accept in one tap.');
	});
	it('can do nothing the Plan screen could not: it uses the same actions', () => {
		expect(read('src/routes/(app)/capture/+page.server.ts')).toMatch(/export \{ actions \} from '\.\.\/plan\/\+page\.server\.ts';/);
	});
});

describe('safety', () => {
	it('no agent has an action that moves a task on the week board or does the check-in', () => {
		for (const name of Object.keys(ACTIONS)) expect(name).not.toMatch(/week|sprint|checkin|light/i);
	});
	it('the database update only adds things', () => {
		const sql = read('supabase/migrations/0038_week_board.sql');
		const live = sql.split('\n').filter((l) => !l.trim().startsWith('--')).join('\n');
		expect(live).not.toMatch(/\bdrop\b|\bdelete\b|\btruncate\b|alter column/i);
		expect(live).toMatch(/add column if not exists sprint_week date/);
		expect(live).toMatch(/add column if not exists morning_checkin_on date/);
		// the tasks table only lets the app change named fields: the new ones are named
		expect(live).toMatch(/grant update \(sprint_week, sprint_state\) on public\.tasks to authenticated;/);
		expect(live).toMatch(/select 38;/);
		expect(DB_VERSION).toBeGreaterThanOrEqual(38);
	});
});

describe('week board and check-in (Test Alice, real test database)', () => {
	let ids: Record<TestUser, string>;
	let alice: SupabaseClient;
	let bob: SupabaseClient;
	let before: string | null = null;
	const made: string[] = [];
	const add = async (title: string) => {
		const { data } = await adminClient().from('tasks').insert({ user_id: ids.alice, title }).select('id').single();
		made.push(data!.id);
		return data!.id as string;
	};
	const row = async (id: string) => (await adminClient().from('tasks').select('sprint_week, sprint_state, planned_for').eq('id', id).single()).data!;
	let today: string;

	beforeAll(async () => {
		ids = await ensureTestUsers();
		alice = await signInAs('alice');
		bob = await signInAs('bob');
		today = await tasks.todayFor(alice);
		before = (await adminClient().from('profiles').select('morning_checkin_on').eq('id', ids.alice).single()).data?.morning_checkin_on ?? null;
	}, 60_000);
	afterAll(async () => {
		if (made.length) await adminClient().from('tasks').delete().in('id', made);
		await adminClient().from('profiles').update({ morning_checkin_on: before }).eq('id', ids.alice);
	});

	it('the database is on update 38', async () => {
		expect((await alice.rpc('app_db_version')).data).toBe(DB_VERSION);
	});
	it('Backlog → This week → Today → not today → Backlog', async () => {
		const id = await add('O-3 board test');
		expect((await tasks.weekPick(alice, id)).ok).toBe(true);
		expect(await row(id)).toEqual({ sprint_week: weekStart(today), sprint_state: 'committed', planned_for: null });
		expect((await tasks.weekToday(alice, id)).ok).toBe(true);
		expect(await row(id)).toEqual({ sprint_week: weekStart(today), sprint_state: 'doing', planned_for: today });
		expect((await tasks.weekNotToday(alice, id)).ok).toBe(true);
		expect(await row(id)).toEqual({ sprint_week: weekStart(today), sprint_state: 'committed', planned_for: null });
		expect((await tasks.weekDrop(alice, id)).ok).toBe(true);
		expect(await row(id)).toEqual({ sprint_week: null, sprint_state: null, planned_for: null });
	});
	it("Bob can't move Alice's task", async () => {
		const id = await add('O-3 not Bob’s');
		expect((await tasks.weekPick(bob, id)).ok).toBe(false);
		expect((await tasks.weekToday(bob, id)).ok).toBe(false);
		expect(await row(id)).toEqual({ sprint_week: null, sprint_state: null, planned_for: null });
	});
	it('the database refuses a week that is not a Monday, or half a pair', async () => {
		const id = await add('O-3 bad week');
		const tuesday = (await alice.from('tasks').update({ sprint_week: '2026-12-08', sprint_state: 'committed' }).eq('id', id)).error;
		expect(tuesday).not.toBeNull();
		expect((await alice.from('tasks').update({ sprint_week: '2026-12-07' }).eq('id', id)).error).not.toBeNull();
		expect((await alice.from('tasks').update({ sprint_week: '2026-12-07', sprint_state: 'someday' }).eq('id', id)).error).not.toBeNull();
	});
	it('light up your three: up to three go on today; four is refused and nothing moves', async () => {
		const four = [await add('O-3 lit 1'), await add('O-3 lit 2'), await add('O-3 lit 3'), await add('O-3 lit 4')];
		expect((await tasks.lightUp(alice, four)).ok).toBe(false);
		for (const id of four) expect((await row(id)).planned_for).toBeNull();
		const r = await tasks.lightUp(alice, four.slice(0, 3));
		expect(r).toMatchObject({ ok: true, message: '3 on today.' });
		for (const id of four.slice(0, 3)) expect(await row(id)).toEqual({ sprint_week: weekStart(today), sprint_state: 'doing', planned_for: today });
		expect((await row(four[3])).planned_for).toBeNull();
	});
	it('"Start my day" or Skip marks today, for you only', async () => {
		await adminClient().from('profiles').update({ morning_checkin_on: null }).in('id', [ids.alice, ids.bob]);
		expect((await tasks.checkinDone(alice, ids.alice)).ok).toBe(true);
		expect((await adminClient().from('profiles').select('morning_checkin_on').eq('id', ids.alice).single()).data?.morning_checkin_on).toBe(today);
		// Alice can't mark Bob's
		expect((await tasks.checkinDone(alice, ids.bob)).ok).toBe(false);
		expect((await adminClient().from('profiles').select('morning_checkin_on').eq('id', ids.bob).single()).data?.morning_checkin_on).toBeNull();
	});
});
