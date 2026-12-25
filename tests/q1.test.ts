// Batch Q-1 (Dave, 14 Dec 2026): the loose ends. Habits count in the week board's free hours,
// cards drag between columns on a PC (the buttons' own actions), the To-sort row keeps rank,
// category, date and time, the weekly review opens with the week so far, the workout log sits
// in the Workout tab, a category rule can be switched to "counts as a transfer" in the list
// and shows what it marked, each alert shows when it was last sent, and the cooking guide has
// one combined line per food. Made-up data only, as Test Alice and Test Bob on TEST.
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { existsSync, readFileSync } from 'node:fs';
import type { SupabaseClient } from '@supabase/supabase-js';
import { adminClient, ensureTestUsers, signInAs, type TestUser } from './test-supabase.ts';
import { form } from './form-data.ts';
import { habitsByDay } from '../src/lib/week-board.ts';
import { daySoFarText, weekSoFar } from '../src/lib/week-so-far.ts';
import { ALERT_KINDS, alertText, lastSentLine } from '../src/lib/alerts.ts';
import { COOK_TIMES, cookRangeKey, cookRanges, type CookTime } from '../src/lib/cooking-times.ts';
import { ACTIONS } from '../src/lib/server/safety/registry.ts';
import { loadAlerts } from '../src/lib/server/alerts/actions.ts';
import { actions as moneyActions } from '../src/routes/(app)/money/+page.server.ts';
import { loadMoney as moneyLoad } from '../src/lib/server/money/load.ts';
import { moneyScreens } from './money-screens.ts';
import { actions as workoutActions } from '../src/routes/(app)/life/workout/+page.server.ts';
import { actions as habitActions } from '../src/routes/(app)/habits/+page.server.ts';
import { actions as weekActions } from '../src/routes/(app)/week/+page.server.ts';
import { todayFor } from '../src/lib/server/tasks.ts';
import { addDays, weekStart } from '../src/lib/recurrence.ts';

const read = (p: string) => readFileSync(p, 'utf8');

describe('Honest free hours on the week board (logic)', () => {
	// 2031-03-19 is a Wednesday; that week is Mon 17 to Sun 23 March.
	const today = '2031-03-19';
	const end = '2031-03-23';
	const h = (id: string, more: object) => ({ id, repeat_kind: 'daily' as const, repeat_days: null, times_per_week: null, ...more });
	it('a daily habit counts every day left; a set-days habit only on its days', () => {
		const days = habitsByDay([h('d', {}), h('sun', { repeat_kind: 'days', repeat_days: [7] })], [], today, end);
		expect([...days.keys()]).toEqual(['2031-03-19', '2031-03-20', '2031-03-21', '2031-03-22', '2031-03-23']);
		expect([...days.values()].map((l) => l.map((x) => x.id))).toEqual([['d'], ['d'], ['d'], ['d'], ['d', 'sun']]);
	});
	it('a times-a-week habit counts only for the times still to go, not once a day', () => {
		const three = h('gym', { repeat_kind: 'times_per_week', times_per_week: 3 });
		const none = habitsByDay([three], [], today, end);
		expect([...none.values()].map((l) => l.length)).toEqual([1, 1, 1, 0, 0]);
		// Two already ticked earlier this week: one to go.
		const two = habitsByDay([three], [{ habit_id: 'gym', day: '2031-03-17' }, { habit_id: 'gym', day: '2031-03-18' }], today, end);
		expect([...two.values()].map((l) => l.length)).toEqual([1, 0, 0, 0, 0]);
		// Target met (the third was today): nothing on the days left.
		const met = habitsByDay([three], ['17', '18', '19'].map((d) => ({ habit_id: 'gym', day: `2031-03-${d}` })), today, end);
		expect([...met.values()].map((l) => l.length)).toEqual([1, 0, 0, 0, 0]); // done today: its time was part of today
	});
	it('a monthly habit counts only on its day', () => {
		const days = habitsByDay([h('rent', { repeat_kind: 'monthly', month_day: 21 })], [], today, end);
		expect([...days].filter(([, l]) => l.length).map(([d]) => d)).toEqual(['2031-03-21']);
	});
	it('the week board takes habits off free time and says how much', () => {
		const server = read('src/routes/(app)/week/+page.server.ts');
		expect(server).toContain('habitsByDay(');
		expect(server).toContain('habitBlocks(');
		expect(read('src/routes/(app)/week/+page.svelte')).toContain('of habits from today to Sunday');
		expect(read('src/routes/(app)/week/+page.svelte')).not.toContain("habits aren't counted");
	});
});

describe('Dragging on the week board', () => {
	const page = read('src/routes/(app)/week/+page.svelte');
	it('a drop only ever sends one of the four move actions the buttons already use', () => {
		const sent = [...page.matchAll(/'(week[A-Za-z]+)'/g)].map((m) => m[1]);
		expect(new Set(sent)).toEqual(new Set(['weekPick', 'weekDrop', 'weekToday', 'weekNotToday']));
		for (const a of new Set(sent)) expect(Object.keys(weekActions), a).toContain(a);
	});
	it('the buttons are still there, and Done is not a place to drop', () => {
		for (const label of ['This week →', '← Backlog', 'Today →', '← Not today', 'Keep this week']) expect(page, label).toContain(label);
		expect(page).not.toMatch(/class="col done"[^>]*ondrop/);
	});
});

describe('A tidier sort row', () => {
	// Batch Z-2 changed this on purpose (calm rows). At rest a To-sort row shows the two things
	// that sort it (the rank flag and the category) and "more". Date, time needed, Edit and
	// Delete are one step away: they show when the mouse is on the row, when the keyboard reaches
	// them, or after "more". They are always in the page (shown and hidden, never added and
	// removed), so the keyboard and a screen reader can always get to them.
	it('rank and category stay on the row; date, time, Edit and Delete are one step away, never removed', () => {
		const row = read('src/lib/components/SortRow.svelte');
		const rest = row.indexOf('<div class="rest"');
		const icons = row.indexOf('<div class="icons">');
		const more = row.indexOf('class="more"');
		expect(rest).toBeGreaterThan(0);
		expect(icons).toBeGreaterThan(rest);
		expect(more).toBeGreaterThan(icons);
		for (const kept of ['<RankFlag', "toggle('cat')"]) {
			expect(row.indexOf(kept), kept).toBeGreaterThan(icons);
			expect(row.indexOf(kept), kept).toBeLessThan(more);
		}
		for (const away of ["toggle('date')", "toggle('time')", 'title="Edit everything"', 'class="bin"']) {
			expect(row.indexOf(away), away).toBeGreaterThan(rest);
			expect(row.indexOf(away), away).toBeLessThan(icons);
		}
		expect(row).toContain("class:show={more || open === 'edit'}");
		expect(row).not.toContain("{#if more || open === 'edit'}");
	});
});

describe('The week so far (weekly review)', () => {
	it('counts each day from what was recorded, up to today only, and stores nothing', () => {
		const days = weekSoFar('2031-03-17', '2031-03-23', '2031-03-19', {
			doneDays: ['2031-03-17', '2031-03-17', '2031-03-19', '2031-03-22'],
			tickDays: ['2031-03-17'],
			mealDays: ['2031-03-19', '2031-03-19'],
			checkinDays: ['2031-03-17']
		});
		expect(days.map((d) => d.day)).toEqual(['2031-03-17', '2031-03-18', '2031-03-19']);
		expect(days.map(daySoFarText)).toEqual(['2 done · 1 habit · check-in ✓', 'nothing recorded', '1 done · 2 meals']);
		expect(read('src/lib/week-so-far.ts')).not.toMatch(/insert|update|upsert|delete/);
		expect(read('src/routes/(app)/review/+page.svelte')).toContain('The week so far');
	});
});

describe('The workout log is in the Workout tab', () => {
	it('the tab shows the log; Habits links to it; the same three actions, now here', () => {
		const tab = read('src/routes/(app)/life/workout/+page.svelte');
		expect(tab).toContain('<WorkoutsFold');
		expect(tab).not.toContain('Coming later');
		expect(Object.keys(workoutActions).sort()).toEqual(['logWorkout', 'removeWorkout', 'saveTarget']);
		const habits = read('src/routes/(app)/habits/+page.svelte');
		expect(habits).not.toContain('<WorkoutsFold');
		expect(habits).toContain('href="/life/workout"');
		expect(Object.keys(habitActions)).not.toContain('logWorkout');
	});
	it('still no outside service: nothing is fetched or sent, and no agent gained a workout-app action', () => {
		for (const f of ['src/routes/(app)/life/workout/+page.svelte', 'src/routes/(app)/life/workout/+page.server.ts', 'src/lib/server/workouts.ts']) expect(read(f), f).not.toMatch(/fetch\(|https?:\/\//);
		expect(Object.keys(ACTIONS).filter((a) => /growstate/i.test(a))).toEqual([]);
	});
});

describe('Last sent, beside each alert (logic)', () => {
	const tz = 'Australia/Adelaide';
	it('says "Not sent yet" until something was really sent', () => {
		expect(lastSentLine([], 'morning', tz)).toBe('Not sent yet.');
		expect(lastSentLine([{ kind: 'due', day: '2031-03-19', claimed_at: '2031-03-18T20:30:00Z', result: 'sent' }], 'morning', tz)).toBe('Not sent yet.');
	});
	it('only "sent" is called sent; a failed, paused or unanswered one says so', () => {
		const sent = { kind: 'morning', day: '2031-03-18', claimed_at: '2031-03-17T20:30:00Z', result: 'sent' };
		expect(lastSentLine([sent], 'morning', tz)).toMatch(/^Last sent: Tue,? 18 Mar,? 7:00 am\.$/i);
		const failed = { kind: 'morning', day: '2031-03-19', claimed_at: '2031-03-18T20:30:00Z', result: 'failed' };
		expect(lastSentLine([sent, failed], 'morning', tz)).toMatch(/^Last sent: Tue.*the newest try failed\.$/i);
		expect(lastSentLine([failed], 'morning', tz)).toMatch(/^Not sent yet\. On .* the newest try failed\.$/);
		expect(lastSentLine([{ ...failed, result: 'paused' }], 'morning', tz)).toContain('held by Pause everything');
		expect(lastSentLine([{ ...failed, result: 'claimed' }], 'morning', tz)).toContain('no result yet');
	});
	it('the alert kinds are still the same fixed ones, and the morning alert opens Today', () => {
		expect([...ALERT_KINDS]).toEqual(['morning', 'due']);
		expect(alertText('morning').url).toBe('/today');
		expect(read('src/service-worker/index.ts')).toContain("event.notification.data?.url ?? '/today'");
	});
});

describe('One combined line per food (cooking guide)', () => {
	const row = (source: string, time: string, setting: string, food = 'Made-up food'): CookTime => ({ ...COOK_TIMES[0], key: `${food}-${source}`, food, appliance: 'airfryer', source: source as CookTime['source'], time, setting });
	it('is the lowest and highest of what the sources print, never a middle number', () => {
		const r = cookRanges([row('instantAirfryer', '8–10 min', '180°C'), row('cosoriAirfryer', '12–16 min', '200°C (390°F)')]);
		expect(r.get('airfryer|made-up food')).toEqual({ sources: 2, text: 'Makers say 8 to 16 min at 180 to 200°C' });
	});
	it('no combined line for one source, or when a row can’t be read as minutes and °C', () => {
		expect(cookRanges([row('instantAirfryer', '8–10 min', '180°C'), row('instantAirfryer', '9 min', '180°C')]).size).toBe(0);
		expect(cookRanges([row('instantAirfryer', '8–10 min', '180°C'), row('cosoriAirfryer', 'until golden', '200°C')]).size).toBe(0);
		expect(cookRanges([row('instantAirfryer', '8–10 min', 'High'), row('cosoriAirfryer', '9 min', '200°C')]).size).toBe(0);
	});
	it('the real guide has combined lines, and every one sits on rows that keep their own source', () => {
		const ranges = cookRanges(COOK_TIMES);
		expect(ranges.size).toBeGreaterThan(10);
		for (const key of ranges.keys()) expect(new Set(COOK_TIMES.filter((t) => cookRangeKey(t) === key).map((t) => t.source)).size, key).toBeGreaterThan(1);
		const guide = read('src/lib/components/CookingGuide.svelte');
		expect(guide).toContain('Source:');
		expect(guide).toContain('The lowest and highest of the');
	});
});

// ---- against the TEST database ------------------------------------------------------

let ids: Record<TestUser, string>;
let alice: SupabaseClient;
let bob: SupabaseClient;
const admin = adminClient();
const MONEY_TABLES = ['transaction_splits', 'transactions', 'bills', 'budget_lines', 'money_rules', 'tax_brackets', 'money_settings', 'bank_connections', 'money_accounts'];
async function wipe() {
	for (const t of MONEY_TABLES) await admin.from(t).delete().in('user_id', Object.values(ids));
	await admin.from('proposals').delete().in('user_id', Object.values(ids)).eq('agent', 'money');
	await admin.from('alert_sends').delete().in('user_id', Object.values(ids));
}
const ev = (db: SupabaseClient, who: TestUser, body?: FormData) =>
	({ locals: { supabase: db, user: { id: ids[who] } }, request: new Request('http://localhost/money', { method: 'POST', body }), cookies: { set() {} } }) as never;
type Loaded = Exclude<Awaited<ReturnType<typeof moneyLoad>>, void>;
const loadAs = async (db: SupabaseClient, who: TestUser) => (await moneyLoad(ev(db, who))) as Loaded;

beforeAll(async () => {
	ids = await ensureTestUsers();
	alice = await signInAs('alice');
	bob = await signInAs('bob');
	await wipe();
	await admin.from('safety_settings').upsert([{ user_id: ids.alice, ai_paused: false }, { user_id: ids.bob, ai_paused: false }]);
	await loadAs(alice, 'alice'); // the starter accounts
	await loadAs(bob, 'bob');
}, 60_000);
afterAll(async () => {
	await wipe();
});

describe('Category rules: the transfer switch and what it marked', () => {
	it('a rule in the list can be switched to "counts as a transfer"; the list shows exactly what it marked; Undo puts it back', async () => {
		const today = await todayFor(alice);
		const day = addDays(weekStart(today), -5);
		const account = (await alice.from('money_accounts').select('id').limit(1).single()).data!.id as string;
		await moneyActions.importRows(ev(alice, 'alice', form({ account_id: account, rows: JSON.stringify([
			{ posted_on: day, amount_cents: -5000, description: 'MOVE TO MADEUP SAVER 01' },
			{ posted_on: addDays(day, 1), amount_cents: -7000, description: 'MOVE TO MADEUP SAVER 02' },
			{ posted_on: addDays(day, 1), amount_cents: -900, description: 'MADEUP CAFE' }
		]) })));
		// An ordinary rule first, then the switch in the list (the same action as the breakdown's button).
		await moneyActions.addRule(ev(alice, 'alice', form({ match: 'madeup saver', category: 'Savings' })));
		let d = await loadAs(alice, 'alice');
		const rule = d.rules.find((r) => r.match === 'madeup saver')!;
		expect(rule.as_transfer).toBeFalsy();
		expect(d.ruleMarked[rule.id]).toBeUndefined();

		await moneyActions.transferRule(ev(alice, 'alice', form({ match: rule.match })));
		d = await loadAs(alice, 'alice');
		expect(d.rules.filter((r) => r.match === 'madeup saver')).toHaveLength(1); // changed, never a second rule
		expect(d.rules.find((r) => r.id === rule.id)!.as_transfer).toBe(true);
		expect(d.ruleMarked[rule.id].count).toBe(2);
		expect(d.ruleMarked[rule.id].rows.map((t) => t.description).sort()).toEqual(['MOVE TO MADEUP SAVER 01', 'MOVE TO MADEUP SAVER 02']);

		// Bob sees none of it, and can't undo Alice's rule.
		expect(Object.keys((await loadAs(bob, 'bob')).ruleMarked)).toEqual([]);
		expect(((await moneyActions.undoRule(ev(bob, 'bob', form({ id: rule.id })))) as { status?: number }).status).toBe(400);

		await moneyActions.undoRule(ev(alice, 'alice', form({ id: rule.id })));
		const kinds = ((await admin.from('transactions').select('kind').eq('user_id', ids.alice).like('description', 'MOVE TO MADEUP SAVER%')).data ?? []).map((t) => t.kind);
		expect(kinds).toEqual(['normal', 'normal']);
	});
	it('the money agent gained no action, and still has none that pays, sends or moves money', () => {
		const money = Object.keys(ACTIONS).filter((a) => a.startsWith('money.'));
		expect(money.filter((a) => /pay|send|move_money|transfer_money|withdraw/i.test(a))).toEqual([]);
		expect(moneyScreens()).toContain('Count as a transfer');
	});
});

describe('Last sent, from your own alert history', () => {
	it('you see your own last alert; someone else sees "Not sent yet"', async () => {
		const { error } = await admin.from('alert_sends').insert({ user_id: ids.alice, kind: 'morning', day: '2031-03-18', claimed_at: '2031-03-17T20:30:00Z', result: 'sent' });
		expect(error).toBeNull();
		const a = await loadAlerts(alice, null, '07:00', 'Australia/Adelaide');
		expect(a.lastSent.morning).toMatch(/^Last sent: Tue,? 18 Mar,? 7:00 am\.$/i);
		expect(a.lastSent.due).toBe('Not sent yet.');
		const b = await loadAlerts(bob, null, '07:00', 'Australia/Adelaide');
		expect(b.lastSent).toEqual({ morning: 'Not sent yet.', due: 'Not sent yet.' });
		// Still read-only for you: the list is written by the database's own alert job.
		expect((await alice.from('alert_sends').delete().eq('user_id', ids.alice).select('id')).data ?? []).toEqual([]);
	});
});

describe('Q-1 adds nothing to the database', () => {
	it('no new update file', () => {
		expect(existsSync('supabase/migrations/0042_q1.sql')).toBe(false);
	});
});
