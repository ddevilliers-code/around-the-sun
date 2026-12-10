// Batch N-1 (Dave, 10 Dec 2026): transactions and rules. A rule sorts what's there and what
// arrives later; changing a rule moves what it sorted (never a duplicate rule); Undo takes a
// rule back; sorting by hand always wins; the "Other" income type; new categories; every save
// says so. Made-up data only (Test Alice and Bob), in one made-up account that is removed after.
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { readFileSync, readdirSync, statSync } from 'node:fs';
import { join } from 'node:path';
import type { SupabaseClient } from '@supabase/supabase-js';
import { adminClient, ensureTestUsers, signInAs, type TestUser } from './test-supabase.ts';
import { form } from './form-data.ts';
import { actions } from '../src/routes/(app)/money/+page.server.ts';
import { ACTIONS } from '../src/lib/server/safety/registry.ts';
import { COMMON_CATEGORIES, INCOME_TYPES, financialYear, incomeWithSetAside, type Tx } from '../src/lib/money.ts';
import { BACKUP_TABLES } from '../src/lib/server/backup/format.ts';
import { saidAfter } from '../src/lib/forms.ts';

let ids: Record<TestUser, string>;
let alice: SupabaseClient;
let bob: SupabaseClient;
let acc: string;

const ev = (db: SupabaseClient, who: TestUser, body?: FormData) =>
	({ locals: { supabase: db, user: { id: ids[who] } }, request: new Request('http://localhost/money', { method: 'POST', body }), cookies: { set() {} } }) as never;
const msg = (r: unknown) => (r as { message?: string }).message ?? (r as { data?: { message?: string } }).data?.message ?? '';
const failed = (r: unknown) => (r as { status?: number }).status === 400;
const tidy = async () => {
	await adminClient().from('money_accounts').delete().in('user_id', Object.values(ids)).eq('name', 'N1 made-up account');
	await adminClient().from('money_rules').delete().in('user_id', Object.values(ids)).like('match', 'zzn%');
};
const bring = (rows: { amount_cents: number; description: string; posted_on?: string }[]) =>
	actions.importRows(ev(alice, 'alice', form({ account_id: acc, rows: JSON.stringify(rows.map((r) => ({ posted_on: '2026-12-01', ...r }))) })));
const tx = async (description: string) => (await alice.from('transactions').select('id, category, rule_id, income_type').eq('description', description).single()).data!;
const ruleId = async (match: string) => (await alice.from('money_rules').select('id').eq('match', match).maybeSingle()).data?.id as string | undefined;

beforeAll(async () => {
	ids = await ensureTestUsers();
	alice = await signInAs('alice');
	bob = await signInAs('bob');
	await adminClient().from('safety_settings').upsert([{ user_id: ids.alice, ai_paused: false }, { user_id: ids.bob, ai_paused: false }]);
	await tidy();
	acc = (await alice.from('money_accounts').insert({ name: 'N1 made-up account' }).select('id').single()).data!.id;
}, 60_000);
afterAll(tidy);

describe('Rules sort what’s there and what comes later', () => {
	it('“Always for…” sorts every match now, and the ones that arrive afterwards', async () => {
		await bring([
			{ amount_cents: -1500, description: 'ZZNBOTTLO 0001 ADELAIDE' },
			{ amount_cents: -2500, description: 'ZZNBOTTLO 0002 ADELAIDE' },
			{ amount_cents: -900, description: 'ZZN SOMETHING ELSE' }
		]);
		const first = await tx('ZZNBOTTLO 0001 ADELAIDE');
		const r = await actions.categorise(ev(alice, 'alice', form({ id: first.id, category: 'Lifestyle', rule: 'on', match: 'zznbottlo adelaide' })));
		expect(msg(r)).toMatch(/Rule saved.*Sorted 1 waiting transaction/);
		expect((r as { ruleUndo?: { id: string } }).ruleUndo?.id).toBe(await ruleId('zznbottlo adelaide'));
		const rid = await ruleId('zznbottlo adelaide');
		expect(await tx('ZZNBOTTLO 0001 ADELAIDE')).toMatchObject({ category: 'Lifestyle', rule_id: rid });
		expect(await tx('ZZNBOTTLO 0002 ADELAIDE')).toMatchObject({ category: 'Lifestyle', rule_id: rid });
		expect(await tx('ZZN SOMETHING ELSE')).toMatchObject({ category: '', rule_id: null });
		// Later: a new one arrives (import or bank read) and is sorted on the way in.
		await bring([{ amount_cents: -3300, description: 'ZZNBOTTLO 0003 ADELAIDE', posted_on: '2026-12-05' }]);
		expect(await tx('ZZNBOTTLO 0003 ADELAIDE')).toMatchObject({ category: 'Lifestyle', rule_id: rid });
	});

	it('sorting by hand always wins: a rule never moves it again', async () => {
		const t = await tx('ZZNBOTTLO 0002 ADELAIDE');
		await actions.categorise(ev(alice, 'alice', form({ id: t.id, category: 'Events' })));
		expect(await tx('ZZNBOTTLO 0002 ADELAIDE')).toMatchObject({ category: 'Events', rule_id: null });
		expect(msg(await actions.tidyUp(ev(alice, 'alice', form({}))))).toMatch(/Nothing new to sort/);
		expect((await tx('ZZNBOTTLO 0002 ADELAIDE')).category).toBe('Events');
	});

	it('changing a rule moves what it sorted, and never makes a second rule', async () => {
		const rid = await ruleId('zznbottlo adelaide');
		expect(msg(await actions.editRule(ev(alice, 'alice', form({ id: rid!, category: 'Booze' }))))).toMatch(/Changed the rule.*Booze/);
		expect((await tx('ZZNBOTTLO 0001 ADELAIDE')).category).toBe('Booze');
		expect((await tx('ZZNBOTTLO 0003 ADELAIDE')).category).toBe('Booze');
		expect((await tx('ZZNBOTTLO 0002 ADELAIDE')).category).toBe('Events'); // sorted by hand: stays
		// Saving the same words again changes that rule (no duplicate).
		expect(msg(await actions.addRule(ev(alice, 'alice', form({ match: 'ZZNBOTTLO Adelaide', category: 'Restaurants & bars' }))))).toMatch(/Changed the rule/);
		expect((await alice.from('money_rules').select('id').eq('match', 'zznbottlo adelaide')).data).toHaveLength(1);
		expect((await tx('ZZNBOTTLO 0001 ADELAIDE')).category).toBe('Restaurants & bars');
	});

	it('Tidy up sorts what’s waiting; a more exact rule takes over what a broader one sorted', async () => {
		await adminClient().from('transactions').update({ category: '', rule_id: null }).eq('description', 'ZZNBOTTLO 0003 ADELAIDE');
		expect(msg(await actions.tidyUp(ev(alice, 'alice', form({}))))).toMatch(/sorted 1 transaction/);
		expect((await tx('ZZNBOTTLO 0003 ADELAIDE')).category).toBe('Restaurants & bars');
		await actions.addRule(ev(alice, 'alice', form({ match: 'zznbottlo 0003 adelaide', category: 'Booze' })));
		expect(await tx('ZZNBOTTLO 0003 ADELAIDE')).toMatchObject({ category: 'Booze', rule_id: await ruleId('zznbottlo 0003 adelaide') });
		expect((await tx('ZZNBOTTLO 0001 ADELAIDE')).category).toBe('Restaurants & bars');
	});

	it('Bob can’t change or undo Alice’s rules', async () => {
		const rid = await ruleId('zznbottlo adelaide');
		expect(failed(await actions.editRule(ev(bob, 'bob', form({ id: rid!, category: 'Food' }))))).toBe(true);
		expect(failed(await actions.undoRule(ev(bob, 'bob', form({ id: rid! }))))).toBe(true);
		expect((await tx('ZZNBOTTLO 0001 ADELAIDE')).category).toBe('Restaurants & bars');
	});

	it('Undo takes the rule back and puts exactly what it sorted back in To sort', async () => {
		const rid = await ruleId('zznbottlo adelaide');
		expect(msg(await actions.undoRule(ev(alice, 'alice', form({ id: rid! }))))).toMatch(/Took back the rule.*1 transaction back in To sort/);
		expect(await ruleId('zznbottlo adelaide')).toBeUndefined();
		expect(await tx('ZZNBOTTLO 0001 ADELAIDE')).toMatchObject({ category: '', rule_id: null });
		expect((await tx('ZZNBOTTLO 0002 ADELAIDE')).category).toBe('Events'); // by hand: untouched
		expect((await tx('ZZNBOTTLO 0003 ADELAIDE')).category).toBe('Booze'); // the other rule's: untouched
	});

	it('“Remove, keep sorted” deletes the rule and leaves the transactions sorted', async () => {
		const rid = await ruleId('zznbottlo 0003 adelaide');
		expect(msg(await actions.deleteRule(ev(alice, 'alice', form({ id: rid! }))))).toMatch(/stays sorted/);
		expect(await tx('ZZNBOTTLO 0003 ADELAIDE')).toMatchObject({ category: 'Booze', rule_id: null });
	});

	it('the new rule actions are the money agent’s, in-app only, and still nothing moves money', () => {
		for (const a of ['money.edit_rule', 'money.undo_rule', 'money.tidy_up'] as const) expect(ACTIONS[a]).toMatchObject({ agent: 'money', risk: 'in_app' });
		for (const [name, def] of Object.entries(ACTIONS).filter(([, d]) => d.agent === 'money')) expect(name, def.describe).not.toMatch(/pay|send|purchase|buy|withdraw|deposit/);
	});

	it('a backup puts rules back before the transactions that point at them', () => {
		const names = BACKUP_TABLES.map((t) => t.name);
		expect(names.indexOf('money_rules')).toBeLessThan(names.indexOf('transactions'));
	});
});

describe('Income type “Other”', () => {
	it('can be tagged by hand or by a rule; undoing the rule takes the tag off', async () => {
		await bring([
			{ amount_cents: 20000, description: 'ZZNMATE REPAYMENT ONE' },
			{ amount_cents: 5000, description: 'ZZN REFUND' }
		]);
		const refund = await tx('ZZN REFUND');
		expect(msg(await actions.incomeType(ev(alice, 'alice', form({ id: refund.id, type: 'other' }))))).toMatch(/other \(not taxed/);
		expect((await tx('ZZN REFUND')).income_type).toBe('other');
		expect(msg(await actions.addRule(ev(alice, 'alice', form({ match: 'zznmate repayment', category: 'Loan in', income_type: 'other' }))))).toMatch(/Rule saved/);
		expect(await tx('ZZNMATE REPAYMENT ONE')).toMatchObject({ category: 'Loan in', income_type: 'other' });
		const rid = await ruleId('zznmate repayment');
		expect(msg(await actions.undoRule(ev(alice, 'alice', form({ id: rid! }))))).toMatch(/1 transaction back in To sort, 1 income tag taken off/);
		expect(await tx('ZZNMATE REPAYMENT ONE')).toMatchObject({ category: '', income_type: null });
		expect((await tx('ZZN REFUND')).income_type).toBe('other'); // tagged by hand, different words: stays
	});
	it('is never taxed: no set-aside and not in the total for the brackets', () => {
		const t = (id: string, amount_cents: number, income_type: Tx['income_type']): Tx => ({ id, account_id: 'a', posted_on: '2026-08-01', amount_cents, description: id, category: '', kind: 'normal', income_type });
		const rows = [{ over: 0, rate: 0.5 }];
		const out = incomeWithSetAside([t('wage', 100000, 'employee'), t('gift', 500000, 'other'), t('job', 100000, 'sole_trader')], financialYear('2026-08-01'), rows, false, 0);
		expect(out.map((o) => o.tx.id)).toEqual(['wage', 'job']);
		expect(out[1].runningAfter).toBe(200000);
		expect(INCOME_TYPES.map((i) => i.value)).toEqual(['employee', 'sole_trader', 'other']);
	});
});

describe('Categories', () => {
	it('offers the new ones, each short enough to save', () => {
		for (const c of ['Friends & family', 'Loan out', 'Loan in', 'Booze', 'Events', 'Restaurants & bars', 'Clothes & grooming', 'Lifestyle']) expect(COMMON_CATEGORIES).toContain(c);
		expect(COMMON_CATEGORIES.every((c) => c.length <= 40)).toBe(true);
		expect(new Set(COMMON_CATEGORIES).size).toBe(COMMON_CATEGORIES.length);
	});
});

describe('Every save says so', () => {
	const files: string[] = [];
	const walk = (d: string) => {
		for (const n of readdirSync(d)) {
			const p = join(d, n);
			if (statSync(p).isDirectory()) walk(p);
			else if (p.endsWith('.svelte')) files.push(p);
		}
	};
	walk('src/routes/(app)');
	walk('src/lib/components');
	it('no form in the app uses the silent `use:enhance` any more', () => {
		const silent = files.filter((f) => /use:enhance(?=[\s>])/.test(readFileSync(f, 'utf8')));
		expect(silent).toEqual([]);
	});
	it('keeping what’s typed and confirming are the same thing now; the note covers forms that close', () => {
		const forms = readFileSync('src/lib/forms.ts', 'utf8');
		expect(forms).toMatch(/export const keepForm: SubmitFunction = saveForm;/);
		expect(readFileSync('src/routes/(app)/+layout.svelte', 'utf8')).toMatch(/<SavedNote \/>/);
		expect(saidAfter({ type: 'success', status: 200, data: {} } as never)).toEqual({ text: 'Saved ✓', bad: false });
		expect(saidAfter({ type: 'failure', status: 400, data: { message: 'No.' } } as never)).toEqual({ text: 'No.', bad: true });
	});
	it('“Read now” always answers', () => {
		const server = readFileSync('src/routes/(app)/money/+page.server.ts', 'utf8');
		expect(server).toMatch(/Finished reading\. \$\{r\}/);
		expect(readFileSync('src/routes/(app)/money/+page.svelte', 'utf8')).toMatch(/reading \? 'Reading…' : 'Read now'/);
	});
});

describe('The 🎤 and the drop-down arrow', () => {
	it('a box with a list keeps room for both', () => {
		expect(readFileSync('src/lib/theme.css', 'utf8')).toMatch(/input\[data-mic\]\[list\]\s*\{\s*padding-right: 68px/);
		expect(readFileSync('src/lib/components/VoiceAnywhere.svelte', 'utf8')).toMatch(/hasAttribute\('list'\) \? ARROW_PX : 0/);
	});
});
