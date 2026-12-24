// Batch Z-1 (24 Dec 2026), on the TEST database: the quiet number beside Money in the side menu
// ("8 to sort"). It must be the very number Money's own Sort door shows, it must go through the
// database's per-person rules, and when it can't be counted the menu shows nothing rather than a
// wrong number. Made-up data only (Test Alice and Test Bob). This batch has no database update.
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import type { SupabaseClient } from '@supabase/supabase-js';
import { adminClient, ensureTestUsers, signInAs, type TestUser } from './test-supabase.ts';
import * as m from '../src/lib/server/money/money.ts';
import { loadDashboard } from '../src/lib/server/money/dashboard.ts';
import { loadMoney } from '../src/lib/server/money/load.ts';
import { todayFor } from '../src/lib/server/tasks.ts';
import { addDays } from '../src/lib/recurrence.ts';
import { SHOWN_MAX } from '../src/lib/money.ts';

let ids: Record<TestUser, string>;
let alice: SupabaseClient;
let bob: SupabaseClient;
let today = '';
let spending = ''; // Test Alice's everyday account
const admin = adminClient();

const as = (db: SupabaseClient, who: TestUser) => ({ supabase: db, user: { id: ids[who] } });
/** The number on the Sort door of Money's working pages, as the person named sees it. */
const sortDoor = async (db: SupabaseClient, who: TestUser) => (await loadMoney({ locals: as(db, who), url: new URL('http://localhost/money/sort') } as never)).toSortAll;
/** The same number on Money's dashboard. */
const dashDoor = async (db: SupabaseClient, who: TestUser) => (await loadDashboard({ locals: as(db, who), url: new URL('http://localhost/money') } as never)).toSortAll;
let n = 0;
const row = (posted_on: string, category: string, kind = 'normal') => ({ account_id: spending, posted_on, amount_cents: -1000, description: `ZZZ1 made-up ${++n}`, category, kind, kind_by_hand: false, source: 'typed', dedupe_key: `z1db:${n}` });

async function wipe() {
	const mine = Object.values(ids);
	for (const t of ['transaction_splits', 'transactions', 'bills', 'budget_lines', 'money_rules', 'money_settings', 'money_accounts']) await admin.from(t).delete().in('user_id', mine);
}

beforeAll(async () => {
	ids = await ensureTestUsers();
	alice = await signInAs('alice');
	bob = await signInAs('bob');
	today = await todayFor(alice);
	await wipe();
	await m.ensureStarter(alice);
	await m.ensureStarter(bob);
	spending = (await alice.from('money_accounts').select('id').eq('job', 'spending').limit(1).single()).data!.id;
}, 120_000);

afterAll(async () => {
	await wipe();
}, 60_000);

describe('Z-1: the menu’s Money number (TEST database)', () => {
	it('is the Sort door’s own number: no category yet, not a transfer, and inside the time Money’s screens show', async () => {
		const made = await alice.from('transactions').insert([
			row(today, ''),
			row(today, ''),
			row(addDays(today, -3), ''),
			row(addDays(today, -m.HISTORY_DAYS + 1), ''), // old, but still on Money's screens
			row(addDays(today, -m.HISTORY_DAYS - 1), ''), // too old for Money's screens: not counted
			row(today, '', 'transfer'), // a move between your own accounts never needs sorting
			row(today, 'Groceries'),
			row(addDays(today, -1), 'Eating out')
		]);
		expect(made.error).toBeNull();
		const menu = await m.countToSort(alice, today);
		expect(menu).toBe(4);
		expect(await sortDoor(alice, 'alice')).toBe(menu);
		expect(await dashDoor(alice, 'alice')).toBe(menu);
	}, 60_000);

	it('goes down as you sort, and a transfer never counts', async () => {
		const one = (await alice.from('transactions').select('id').eq('category', '').eq('kind', 'normal').eq('posted_on', today).limit(1).single()).data!;
		expect((await alice.from('transactions').update({ category: 'Groceries' }).eq('id', one.id)).error).toBeNull();
		expect(await m.countToSort(alice, today)).toBe(3);
		const two = (await alice.from('transactions').select('id').eq('category', '').eq('kind', 'normal').eq('posted_on', today).limit(1).single()).data!;
		expect((await alice.from('transactions').update({ kind: 'transfer', kind_by_hand: true }).eq('id', two.id)).error).toBeNull();
		const menu = await m.countToSort(alice, today);
		expect(menu).toBe(2);
		expect(await sortDoor(alice, 'alice')).toBe(menu);
	}, 60_000);

	it('is yours alone: Test Bob sees none of Test Alice’s', async () => {
		// Test Alice has things to sort; Test Bob has no transactions at all.
		expect(await m.countToSort(alice, today)).toBe(2);
		expect(await m.countToSort(bob, today)).toBe(0);
		expect(await sortDoor(bob, 'bob')).toBe(0);
		// And one of Bob's own shows for Bob only.
		const bobs = (await bob.from('money_accounts').select('id').eq('job', 'spending').limit(1).single()).data!.id;
		expect((await bob.from('transactions').insert({ ...row(today, ''), account_id: bobs })).error).toBeNull();
		expect(await m.countToSort(bob, today)).toBe(1);
		expect(await m.countToSort(alice, today)).toBe(2);
	}, 60_000);

	it('shows nothing when it can’t be counted (never a wrong number)', async () => {
		// A database that answers every question with an error.
		const answer = { data: null, count: null, error: { message: 'the database is away' } };
		const chain: unknown = new Proxy(function () {}, { get: (_t, k) => (k === 'then' ? (done: (v: unknown) => void) => done(answer) : () => chain) });
		expect(await m.countToSort({ from: () => chain } as never, today)).toBeNull();
		// A date that isn't a date gives nothing either.
		expect(await m.countToSort(alice, 'not-a-date').catch(() => null)).toBeNull();
	}, 30_000);

	it(`with more than Money’s screens list (${SHOWN_MAX}), it counts only the ones they list, so the two never disagree`, async () => {
		await admin.from('transactions').delete().in('user_id', Object.values(ids));
		// Newest first, the screens list 1,500. Here: 1,496 sorted and 3 still to sort from today,
		// then one to sort from yesterday (number 1,500, the last one listed), then seven older ones
		// to sort that the screens do not list.
		const sorted = Array.from({ length: SHOWN_MAX - 4 }, () => row(today, 'Groceries'));
		const rows = [...sorted, row(today, ''), row(today, ''), row(today, ''), row(addDays(today, -1), ''), row(addDays(today, -2), ''), ...Array.from({ length: 6 }, () => row(addDays(today, -10), ''))];
		for (let i = 0; i < rows.length; i += 500) expect((await alice.from('transactions').insert(rows.slice(i, i + 500))).error).toBeNull();
		expect((await alice.from('transactions').select('id', { count: 'exact', head: true })).count).toBe(SHOWN_MAX + 7);
		const menu = await m.countToSort(alice, today);
		expect(menu).toBe(4);
		expect(await sortDoor(alice, 'alice')).toBe(menu);
		expect(await dashDoor(alice, 'alice')).toBe(menu);
		// When the last one listed shares its day with others, the same ones are counted as listed.
		expect((await alice.from('transactions').insert(Array.from({ length: 5 }, () => row(addDays(today, -1), '')))).error).toBeNull();
		const tied = await m.countToSort(alice, today);
		expect(tied).toBe(await sortDoor(alice, 'alice'));
		expect(tied).toBe(4);
	}, 180_000);
});
