// Batch Z-2 (25 Dec 2026), on the TEST database: the numbers and the strip that now sit in the
// app's frame, and the two quick ways to add.
//   - "done of total" beside Do in the menu is the very count on Today's own tile
//   - the small day strip in the PC's top bar is the day Today's own strip shows
//   - both go through the database's per-person rules: Test Bob sees none of Test Alice's
//   - when either can't be read, the frame shows nothing (never a wrong number)
//   - a quick add from Today lands on today and still waits in To sort; the search box's add
//     line is the same plain save without a day; the week board's To-sort number is Capture's list
//   - "Tomorrow is set" is said only once tomorrow's plan is confirmed
// Made-up data only (Test Alice and Test Bob). This batch has no database update.
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import type { SupabaseClient } from '@supabase/supabase-js';
import { adminClient, ensureTestUsers, signInAs, type TestUser } from './test-supabase.ts';
import { form } from './form-data.ts';
import * as tasks from '../src/lib/server/tasks.ts';
import { addEvent, confirmDay, todayAndTomorrow } from '../src/lib/server/plan.ts';
import { skipHabit } from '../src/lib/server/habits.ts';
import { dayCounts, dayStrip } from '../src/lib/server/day-strip.ts';
import * as todayPage from '../src/routes/(app)/today/+page.server.ts';
import * as capturePage from '../src/routes/(app)/capture/+page.server.ts';
import * as weekPage from '../src/routes/(app)/week/+page.server.ts';
import * as nightlyPage from '../src/routes/(app)/plan/review/+page.server.ts';

let ids: Record<TestUser, string>;
let alice: SupabaseClient;
let bob: SupabaseClient;
let today = '';
let tomorrow = '';
const admin = adminClient();
const PREFIX = 'ZZ2 made-up';

/** A screen being opened by the person named. */
const open = (db: SupabaseClient, who: TestUser | null) => ({ locals: { supabase: db, user: who ? { id: ids[who] } : null } }) as never;
/** A form being sent by the person named. */
const send = (db: SupabaseClient, who: TestUser | null, body: FormData) =>
	({ locals: { supabase: db, user: who ? { id: ids[who] } : null }, request: new Request('http://localhost/x', { method: 'POST', body }), cookies: { set() {} } }) as never;
const message = (r: unknown) => (r as { message?: string; data?: { message?: string } }).message ?? (r as { data?: { message?: string } }).data?.message;

interface TodayData {
	counts: { done: number; total: number };
	frog: unknown;
	todo: unknown[];
	done: unknown[];
	events: { title: string; starts: string; ends: string }[];
	wake: string;
	sleep: string;
	timeZone: string;
	dayEndsAt: string;
}
const todayOf = async (db: SupabaseClient, who: TestUser) => (await todayPage.load(open(db, who))) as unknown as TodayData;
const captureOf = async (db: SupabaseClient, who: TestUser) => (await capturePage.load(open(db, who))) as unknown as { unsorted: { title: string }[] };
/** The number beside Capture in the menu, asked the way the app's frame asks it. */
const menuToSort = async (db: SupabaseClient) => (await db.from('tasks').select('id', { count: 'exact', head: true }).is('deleted_at', null).is('done_at', null).or('category_id.is.null,rank.is.null')).count;
const mine = (titles: string[]) => titles.filter((t) => t.startsWith(PREFIX)).sort();

async function wipe() {
	const both = Object.values(ids);
	await admin.from('tasks').delete().in('user_id', both);
	await admin.from('events').delete().in('user_id', both).like('title', `${PREFIX}%`);
	await admin.from('habits').delete().in('user_id', both).like('name', `${PREFIX}%`); // its ticks and skips go with it
	if (today) await admin.from('day_plans').delete().in('user_id', both).in('day', [today, tomorrow]);
}

beforeAll(async () => {
	ids = await ensureTestUsers();
	alice = await signInAs('alice');
	bob = await signInAs('bob');
	({ today, tomorrow } = await todayAndTomorrow(alice));
	await wipe();
}, 120_000);

afterAll(async () => {
	await wipe();
}, 60_000);

describe('Z-2: done of total beside Do, and the top bar’s day strip (TEST database)', () => {
	it('the menu’s number is Today’s own tile: every task on today, done or not; never a deleted one or another day’s', async () => {
		// A made-up day, put in place directly (a person can't add a task that is already deleted).
		const stamp = new Date().toISOString();
		const row = (title: string, extra: object = {}) => ({ user_id: ids.alice, title: `${PREFIX} ${title}`, planned_for: null as string | null, done_at: null as string | null, deleted_at: null as string | null, is_frog: false, ...extra });
		const made = await admin.from('tasks').insert([
			row('one', { planned_for: today }),
			row('two (done)', { planned_for: today, done_at: stamp }),
			row('frog', { planned_for: today, is_frog: true }),
			row('deleted', { planned_for: today, deleted_at: stamp }),
			row('tomorrow', { planned_for: tomorrow }),
			row('loose')
		]);
		expect(made.error).toBeNull();
		const menu = await dayCounts(alice, today);
		expect(menu).toEqual({ done: 1, total: 3 });
		const screen = await todayOf(alice, 'alice');
		expect(screen.counts).toEqual(menu);
		// The screen's own lists add up to it: the frog, what's still to do, what's done.
		expect((screen.frog ? 1 : 0) + screen.todo.length + screen.done.length).toBe(3);
	}, 60_000);

	it('ticking one moves both', async () => {
		const one = (await alice.from('tasks').select('id').eq('title', `${PREFIX} one`).single()).data!;
		expect((await tasks.tick(alice, one.id)).ok).toBe(true);
		const menu = await dayCounts(alice, today);
		expect(menu).toEqual({ done: 2, total: 3 });
		expect((await todayOf(alice, 'alice')).counts).toEqual(menu);
	}, 60_000);

	it('is yours alone: Test Bob sees none of Test Alice’s', async () => {
		expect(await dayCounts(bob, today)).toEqual({ done: 0, total: 0 });
		expect((await todayOf(bob, 'bob')).counts).toEqual({ done: 0, total: 0 });
		// One of Bob's own shows for Bob only.
		expect((await tasks.capture(bob, `${PREFIX} Bob’s own`, undefined, true)).ok).toBe(true);
		expect(await dayCounts(bob, today)).toEqual({ done: 0, total: 1 });
		expect(await dayCounts(alice, today)).toEqual({ done: 2, total: 3 });
	}, 60_000);

	it('the strip in the top bar is the day Today’s own strip shows', async () => {
		const category = (await alice.from('categories').select('id').limit(1).single()).data!.id;
		expect((await addEvent(alice, { title: `${PREFIX} dentist`, category_id: category, day: today, starts: '09:30', ends: '10:15' })).ok).toBe(true);
		expect((await addEvent(alice, { title: `${PREFIX} tomorrow’s thing`, category_id: category, day: tomorrow, starts: '11:00', ends: '12:00' })).ok).toBe(true);
		// A habit with its own set time is a block in the day too.
		const habit = await alice.from('habits').insert({ name: `${PREFIX} stretch`, category_id: category, routine: 'midday', at_time: '15:00', allowance_minutes: 20 }).select('id').single();
		expect(habit.error).toBeNull();
		const screen = await todayOf(alice, 'alice');
		const strip = await dayStrip(alice, today);
		expect(strip).not.toBeNull();
		expect(strip!.day).toBe(today);
		expect(strip!.events).toEqual(screen.events);
		expect({ wake: strip!.wake, sleep: strip!.sleep, timeZone: strip!.timeZone, dayEndsAt: strip!.dayEndsAt }).toEqual({ wake: screen.wake, sleep: screen.sleep, timeZone: screen.timeZone, dayEndsAt: screen.dayEndsAt });
		// Today's things are on it at their times; tomorrow's is not.
		expect(mine(strip!.events.map((e) => e.title))).toEqual([`${PREFIX} dentist`, `${PREFIX} stretch`]);
		const at = (title: string) => {
			const e = strip!.events.find((x) => x.title === title)!;
			return [e.starts.slice(0, 5), e.ends.slice(0, 5)];
		};
		expect(at(`${PREFIX} dentist`)).toEqual(['09:30', '10:15']);
		expect(at(`${PREFIX} stretch`)).toEqual(['15:00', '15:20']);
		// Skip the habit for today: it takes no time, in both places.
		expect((await skipHabit(alice, habit.data!.id)).ok).toBe(true);
		const after = await dayStrip(alice, today);
		expect(mine(after!.events.map((e) => e.title))).toEqual([`${PREFIX} dentist`]);
		expect(after!.events).toEqual((await todayOf(alice, 'alice')).events);
		// Test Bob's strip has none of it.
		const bobs = await dayStrip(bob, today);
		expect(bobs).not.toBeNull();
		expect(mine(bobs!.events.map((e) => e.title))).toEqual([]);
	}, 60_000);

	it('shows nothing when it can’t be read (never a wrong number, never a strip with a piece missing)', async () => {
		// A database that answers every question with an error.
		const answer = { data: null, count: null, error: { message: 'the database is away' } };
		const chain: unknown = new Proxy(function () {}, { get: (_t, k) => (k === 'then' ? (done: (v: unknown) => void) => done(answer) : () => chain) });
		const away = { from: () => chain } as never;
		expect(await dayCounts(away, today)).toBeNull();
		// (The app's frame also turns a thrown error into "nothing".)
		expect(await dayStrip(away, today).catch(() => null)).toBeNull();
	}, 30_000);
});

describe('Z-2: quick add (TEST database)', () => {
	it('from Today’s one line: it lands on today, still needs sorting, and waits in To sort', async () => {
		const before = await menuToSort(alice);
		const said = await todayPage.actions.capture(send(alice, 'alice', form({ title: `${PREFIX} quick add`, day: 'today' })));
		expect(message(said)).toBe(`Added “${PREFIX} quick add” to today. It still needs sorting.`);
		const row = (await alice.from('tasks').select('planned_for, rank, category_id, done_at').eq('title', `${PREFIX} quick add`).single()).data;
		expect(row).toEqual({ planned_for: today, rank: null, category_id: null, done_at: null });
		// On today: the menu's "done of total" has it.
		expect(await dayCounts(alice, today)).toEqual({ done: 2, total: 4 });
		// And it waits to be sorted: Capture lists it, and the menu's To-sort number went up by one.
		expect((await captureOf(alice, 'alice')).unsorted.map((t) => t.title)).toContain(`${PREFIX} quick add`);
		expect(await menuToSort(alice)).toBe((before ?? 0) + 1);
	}, 60_000);

	it('from the search box’s add line: the same save with no day, so it waits in To sort and is not on today', async () => {
		const before = await menuToSort(alice);
		const said = await capturePage.actions.capture(send(alice, 'alice', form({ title: `${PREFIX} from search` })));
		expect(message(said)).toBe(`Added “${PREFIX} from search” to To sort.`);
		const row = (await alice.from('tasks').select('planned_for, rank, category_id').eq('title', `${PREFIX} from search`).single()).data;
		expect(row).toEqual({ planned_for: null, rank: null, category_id: null });
		expect(await dayCounts(alice, today)).toEqual({ done: 2, total: 4 });
		expect((await captureOf(alice, 'alice')).unsorted.map((t) => t.title)).toContain(`${PREFIX} from search`);
		expect(await menuToSort(alice)).toBe((before ?? 0) + 1);
	}, 60_000);

	it('nothing typed adds nothing; signed out is sent to sign in; and Test Bob’s add is Bob’s alone', async () => {
		const before = (await alice.from('tasks').select('id', { count: 'exact', head: true })).count;
		const empty = await todayPage.actions.capture(send(alice, 'alice', form({ title: '   ', day: 'today' })));
		expect(message(empty)).toBe('Type something first (up to 200 characters).');
		await expect(Promise.resolve().then(() => capturePage.actions.capture(send(alice, null, form({ title: `${PREFIX} nobody` }))))).rejects.toMatchObject({ status: 303, location: '/login' });
		expect((await alice.from('tasks').select('id', { count: 'exact', head: true })).count).toBe(before);
		// Bob's own (added in the test above) never shows for Alice, on any of her lists.
		expect((await alice.from('tasks').select('id').eq('title', `${PREFIX} Bob’s own`)).data).toEqual([]);
		expect((await captureOf(alice, 'alice')).unsorted.map((t) => t.title)).not.toContain(`${PREFIX} Bob’s own`);
	}, 60_000);

	it('the week board’s To-sort number is Capture’s own list', async () => {
		// Open and unsorted: the frog, the loose one and the two quick adds. Tomorrow's is planned
		// for a later day, so it isn't listed here; the done and deleted ones are not open.
		const list = mine((await captureOf(alice, 'alice')).unsorted.map((t) => t.title));
		expect(list).toEqual([`${PREFIX} frog`, `${PREFIX} from search`, `${PREFIX} loose`, `${PREFIX} quick add`]);
		const board = (await weekPage.load(open(alice, 'alice'))) as unknown as { toSortAll: number };
		expect(board.toSortAll).toBe(list.length);
	}, 60_000);
});

describe('Z-2: “Tomorrow is set” (TEST database)', () => {
	it('is said only once tomorrow’s plan is confirmed, and only to the person who confirmed it', async () => {
		const nightly = async (db: SupabaseClient, who: TestUser) => ((await nightlyPage.load(open(db, who))) as unknown as { tomorrowSet: boolean }).tomorrowSet;
		expect(await nightly(alice, 'alice')).toBe(false);
		// Today's plan being confirmed doesn't stand in for tomorrow's.
		expect((await confirmDay(alice, today)).ok).toBe(true);
		expect(await nightly(alice, 'alice')).toBe(false);
		expect((await confirmDay(alice, tomorrow)).ok).toBe(true);
		expect(await nightly(alice, 'alice')).toBe(true);
		expect(await nightly(bob, 'bob')).toBe(false);
	}, 60_000);
});
