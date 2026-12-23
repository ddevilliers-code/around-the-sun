// Batch N-3 (Dave, 10 Dec 2026), the catch-up batch: move one category into another (asks
// first, nothing deleted, your rows only), Safe to spend shown after super, Settings sub-parts
// fold. Made-up data only (Test Alice and Bob), in one made-up account that is removed after.
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { readFileSync } from 'node:fs';
import type { SupabaseClient } from '@supabase/supabase-js';
import { adminClient, ensureTestUsers, signInAs, type TestUser } from './test-supabase.ts';
import { form } from './form-data.ts';
import { actions } from '../src/routes/(app)/money/+page.server.ts';
import { moneyScreens } from './money-screens.ts';
import { ACTIONS } from '../src/lib/server/safety/registry.ts';

let ids: Record<TestUser, string>;
let alice: SupabaseClient;
let bob: SupabaseClient;
let acc: string;
let bobAcc: string;

const ev = (db: SupabaseClient, who: TestUser, body?: FormData) =>
	({ locals: { supabase: db, user: { id: ids[who] } }, request: new Request('http://localhost/money', { method: 'POST', body }), cookies: { set() {} } }) as never;
const msg = (r: unknown) => (r as { message?: string }).message ?? (r as { data?: { message?: string } }).data?.message ?? '';
const failed = (r: unknown) => (r as { status?: number }).status === 400;
const tidy = async () => {
	await adminClient().from('money_accounts').delete().in('user_id', Object.values(ids)).eq('name', 'N3 made-up account');
	await adminClient().from('money_rules').delete().in('user_id', Object.values(ids)).like('match', 'zzq%');
	await adminClient().from('budget_lines').delete().in('user_id', Object.values(ids)).like('item', 'ZZQ %');
};
const count = async (db: SupabaseClient, table: string, category: string) => (await db.from(table).select('id', { count: 'exact', head: true }).eq('category', category)).count ?? 0;

beforeAll(async () => {
	ids = await ensureTestUsers();
	alice = await signInAs('alice');
	bob = await signInAs('bob');
	await adminClient().from('safety_settings').upsert([{ user_id: ids.alice, ai_paused: false }, { user_id: ids.bob, ai_paused: false }]);
	await tidy();
	acc = (await alice.from('money_accounts').insert({ name: 'N3 made-up account' }).select('id').single()).data!.id;
	bobAcc = (await bob.from('money_accounts').insert({ name: 'N3 made-up account' }).select('id').single()).data!.id;
	await alice.from('transactions').insert([
		{ account_id: acc, posted_on: '2026-12-01', amount_cents: -1000, description: 'ZZQ GYM ONE', category: 'ZZQ Old', dedupe_key: 'zzq-1' },
		{ account_id: acc, posted_on: '2026-12-02', amount_cents: -2000, description: 'ZZQ GYM TWO', category: 'ZZQ Old', dedupe_key: 'zzq-2' },
		{ account_id: acc, posted_on: '2026-12-03', amount_cents: -3000, description: 'ZZQ FOOD', category: 'ZZQ Keep', dedupe_key: 'zzq-3' }
	]);
	await alice.from('money_rules').insert({ match: 'zzq gym', category: 'ZZQ Old' });
	await alice.from('budget_lines').insert({ item: 'ZZQ line', category: 'ZZQ Old', amount_cents: 5000 });
	await bob.from('transactions').insert({ account_id: bobAcc, posted_on: '2026-12-01', amount_cents: -1000, description: 'ZZQ BOB GYM', category: 'ZZQ Old', dedupe_key: 'zzq-b' });
}, 60_000);
afterAll(tidy);

describe('Move one category into another', () => {
	it('is a registered money action: your own records only, in the app', () => {
		expect(ACTIONS['money.merge_category']).toMatchObject({ agent: 'money', risk: 'in_app' });
	});
	it('refuses a missing or identical pair', async () => {
		expect(failed(await actions.moveCategory(ev(alice, 'alice', form({ from: '', category: 'ZZQ New' }))))).toBe(true);
		expect(failed(await actions.moveCategory(ev(alice, 'alice', form({ from: 'ZZQ Old', category: 'ZZQ Old' }))))).toBe(true);
		expect(await count(alice, 'transactions', 'ZZQ Old')).toBe(2);
	});
	it('moves transactions, budget lines and rules, deletes nothing, and leaves other categories alone', async () => {
		const before = (await alice.from('transactions').select('id', { count: 'exact', head: true }).eq('account_id', acc)).count;
		const r = await actions.moveCategory(ev(alice, 'alice', form({ from: 'ZZQ Old', category: 'ZZQ New' })));
		expect(msg(r)).toMatch(/Moved 2 transactions, 1 budget line, 1 rule from “ZZQ Old” to “ZZQ New”/);
		expect(await count(alice, 'transactions', 'ZZQ Old')).toBe(0);
		expect(await count(alice, 'transactions', 'ZZQ New')).toBe(2);
		expect(await count(alice, 'transactions', 'ZZQ Keep')).toBe(1);
		expect(await count(alice, 'budget_lines', 'ZZQ New')).toBe(1);
		expect(await count(alice, 'money_rules', 'ZZQ New')).toBe(1);
		expect((await alice.from('transactions').select('id', { count: 'exact', head: true }).eq('account_id', acc)).count).toBe(before);
	});
	it('never touches another person’s records', async () => {
		expect(await count(bob, 'transactions', 'ZZQ Old')).toBe(1);
	});
	it('says so when there is nothing to move', async () => {
		expect(msg(await actions.moveCategory(ev(alice, 'alice', form({ from: 'ZZQ Old', category: 'ZZQ New' }))))).toMatch(/Nothing is filed under “ZZQ Old”/);
	});
	it('the screen asks once before it moves anything', () => {
		const money = moneyScreens();
		expect(money).toMatch(/<button type="button" class="quiet" disabled=\{!mergeFrom \|\| !mergeTo \|\| mergeFrom === mergeTo\} onclick=\{\(\) => \(mergeAsk = true\)\}>Move…<\/button>/);
		expect(money).toMatch(/\{:else\}\s*<span class="small">Move everything from “\{mergeFrom\}” to “\{mergeTo\}”\?<\/span>\s*<button>Yes, move it<\/button>/);
	});
});

describe('Safe to spend after super, and Settings sub-parts', () => {
	it('shows the after-super figure beside Safe to spend, only when super is set, without changing Safe to spend', () => {
		const money = moneyScreens();
		// Batch X-1 (23 Dec 2026), changed on purpose: Safe to spend moved from the old Overview tab to
		// the dashboard's Personal accounts card. Same figures and the same rule: the after-super
		// figure sits beside it, and Safe to spend itself is shown as worked out.
		expect(money).toMatch(/\{#if data\.superMonthly > 0\}[\s\S]{0,200}After this month’s super/);
		expect(money).toMatch(/<span class="fig big">\{formatMoney\(safe\.cents\)\}<\/span>/);
		expect(readFileSync('src/lib/server/money/dashboard.ts', 'utf8')).toContain('safe: safeToSpend(spending, billRows as Bill[], payday, today, settings.set_aside_cents),');
	});
	it('Settings sub-parts fold, and the pause switch stays in plain sight', () => {
		const s = readFileSync('src/routes/(app)/settings/+page.svelte', 'utf8');
		for (const key of ['settings-download', 'settings-deleted', 'settings-google']) expect(s).toMatch(new RegExp(`<Fold key="${key}"[^>]*level="h3"`));
		expect(s).not.toMatch(/<h3>/);
		expect(s).toMatch(/<h2>Pause all AI and syncs<\/h2>/);
	});
});
