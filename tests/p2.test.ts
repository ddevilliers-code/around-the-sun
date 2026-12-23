// Batch P-2 (Dave, 11 Dec 2026): money that adds up. Projections show what's in them, by
// payee, personal and business apart; "that's a transfer, don't count it" is a rule you can
// undo; currency moves inside one card are only ever asked about; each bill is checked against
// its real payments and the app never changes a bill itself. Made-up data only, as Test Alice
// and Test Bob on the TEST database.
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import type { SupabaseClient } from '@supabase/supabase-js';
import { adminClient, ensureTestUsers, signInAs, type TestUser } from './test-supabase.ts';
import { form } from './form-data.ts';
import { actions } from '../src/routes/(app)/money/+page.server.ts';
import { loadMoney as load } from '../src/lib/server/money/load.ts';
import { ACTIONS } from '../src/lib/server/safety/registry.ts';
import { todayFor } from '../src/lib/server/tasks.ts';
import { addDays, weekStart } from '../src/lib/recurrence.ts';
import { DB_VERSION } from '../src/lib/db-version.ts';
import { billCheck, findPocketMoves, partWordsFor, projectionParts, projections, ruleFor, sortingRules, transferByRule, type Tx } from '../src/lib/money.ts';

const tx = (id: string, account_id: string, posted_on: string, amount_cents: number, description = 'X', extra: Partial<Tx> = {}): Tx => ({ id, account_id, posted_on, amount_cents, description, category: '', kind: 'normal', ...extra });

describe('What’s in the projection (logic)', () => {
	const today = '2031-03-19'; // a Wednesday; the week starts Monday 17 March
	const rows = [
		tx('a', 'acc', '2031-03-04', -50000, 'TRANSFER TO CARDCO 1234'),
		tx('b', 'acc', '2031-03-11', -50000, 'TRANSFER TO CARDCO 5678'),
		tx('c', 'acc', '2031-03-05', -12000, 'GROCER MADEUP 0001 ADELAIDE'),
		tx('d', 'acc', '2031-03-12', -8000, 'GROCER MADEUP 0002 ADELAIDE'),
		tx('e', 'acc', '2031-03-06', 90000, 'MADE UP EMPLOYER'),
		tx('f', 'acc', '2031-03-07', -3000, 'ALREADY A TRANSFER', { kind: 'transfer' }),
		tx('g', 'acc', '2031-03-18', -99999, 'THIS WEEK IS NOT COUNTED')
	];

	it('the parts add up to the spend figure exactly, biggest first', () => {
		const p = projections(rows, today);
		const parts = projectionParts(rows, today);
		expect(p.weeks).toBe(2);
		expect(parts.map((x) => x.key)).toEqual(['transfer to cardco', 'grocer madeup']);
		expect(parts[0]).toMatchObject({ cents: 100000, perWeek: 50000, count: 2, biggest: 50000 });
		expect(parts.reduce((a, x) => a + x.cents, 0)).toBe(120000);
		expect(Math.round(parts.reduce((a, x) => a + x.cents, 0) / p.weeks)).toBe(p.spend!.week);
	});

	it('past the top few, the rest is one "Everything else" line with no button, and still adds up', () => {
		const many = Array.from({ length: 12 }, (_, i) => tx(`m${i}`, 'acc', '2031-03-05', -(1000 + i), `SHOP${'abcdefghijkl'[i]} MADEUP`));
		const parts = projectionParts(many, today, 8);
		expect(parts.length).toBe(9);
		expect(parts[8].key).toBe('');
		expect(parts[8].name).toMatch(/Everything else \(4 more\)/);
		expect(parts.reduce((a, x) => a + x.cents, 0)).toBe(many.reduce((a, t) => a - t.amount_cents, 0));
	});

	it('nothing to show without a full week of data', () => {
		expect(projectionParts([tx('a', 'acc', '2031-03-18', -100, 'X Y')], today)).toEqual([]);
	});

	it('the words for a part name who it went to, not just how', () => {
		expect(partWordsFor('TRANSFER TO CARDCO 1234')).toBe('transfer to cardco');
		expect(partWordsFor('WOOLWORTHS 1234 ADELAIDE')).toBe('woolworths adelaide');
		expect(partWordsFor('Osko payment Made Up Landlord')).toBe('osko payment made up');
	});

	it('a "counts as a transfer" rule matches by its words and never hides a sorting rule', () => {
		const rules = [
			{ match: 'transfer to cardco', category: '', as_transfer: true },
			{ match: 'transfer', category: 'Bank' }
		];
		expect(transferByRule('TRANSFER TO CARDCO 1234', rules)).toBe(true);
		expect(transferByRule('TRANSFER TO LANDLORD', rules)).toBe(false);
		expect(transferByRule('GROCER', [{ match: 'grocer', category: 'Food' }])).toBe(false);
		expect(ruleFor('TRANSFER TO CARDCO 1234', sortingRules(rules))?.category).toBe('Bank');
	});
});

describe('Currency moves inside one card (logic)', () => {
	const accounts = [
		{ id: 'card', currency: 'AUD', parent_id: null },
		{ id: 'usd', currency: 'USD', parent_id: 'card' },
		{ id: 'eur', currency: 'EUR', parent_id: 'card' },
		{ id: 'bank', currency: 'AUD', parent_id: null },
		{ id: 'other-usd', currency: 'USD', parent_id: null }
	];
	it('out of one pocket and into another pocket of the same card within a day is suggested', () => {
		expect(findPocketMoves([tx('o', 'card', '2031-03-05', -15000), tx('i', 'usd', '2031-03-06', 9800)], accounts)).toEqual([['o', 'i']]);
	});
	it('not across cards, not in the same currency, not days apart, not when set by hand', () => {
		expect(findPocketMoves([tx('o', 'bank', '2031-03-05', -15000), tx('i', 'usd', '2031-03-05', 9800)], accounts)).toEqual([]);
		expect(findPocketMoves([tx('o', 'card', '2031-03-05', -15000), tx('i', 'other-usd', '2031-03-05', 9800)], accounts)).toEqual([]);
		expect(findPocketMoves([tx('o', 'card', '2031-03-05', -15000), tx('i', 'usd', '2031-03-08', 9800)], accounts)).toEqual([]);
		expect(findPocketMoves([tx('o', 'card', '2031-03-05', -15000, 'X', { kind_by_hand: true }), tx('i', 'usd', '2031-03-05', 9800)], accounts)).toEqual([]);
	});
	it('never guesses when there is more than one candidate', () => {
		expect(findPocketMoves([tx('o', 'card', '2031-03-05', -15000), tx('i1', 'usd', '2031-03-05', 9800), tx('i2', 'eur', '2031-03-05', 9000)], accounts)).toEqual([]);
		expect(findPocketMoves([tx('o1', 'card', '2031-03-05', -15000), tx('o2', 'card', '2031-03-05', -2000), tx('i', 'usd', '2031-03-05', 9800)], accounts)).toEqual([]);
	});
});

describe('A bill against its real payments (logic)', () => {
	const bill = { match: 'madeup power', frequency: 'monthly' as const, amount_cents: 8500, next_due: '2031-02-10', active: true };
	const today = '2031-03-19';
	it('same amount: nothing to say', () => {
		expect(billCheck(bill, [tx('a', 'acc', '2031-03-10', -8500, 'MADEUP POWER DD')], today)).toEqual({ last: { cents: 8500, on: '2031-03-10' }, differs: false, missing: null });
	});
	it('a different amount is pointed out, until you keep yours, and again when another amount arrives', () => {
		const paid = [tx('a', 'acc', '2031-03-10', -8999, 'MADEUP POWER DD')];
		expect(billCheck(bill, paid, today).differs).toBe(true);
		expect(billCheck({ ...bill, kept_amount_cents: 8999 }, paid, today).differs).toBe(false);
		expect(billCheck({ ...bill, kept_amount_cents: 8999 }, [...paid, tx('b', 'acc', '2031-03-12', -9100, 'MADEUP POWER DD')], today).differs).toBe(true);
	});
	it('a bill that changes each time is never called different', () => {
		expect(billCheck({ ...bill, variable: true }, [tx('a', 'acc', '2031-03-10', -8999, 'MADEUP POWER DD')], today).differs).toBe(false);
	});
	it('a due date gone by with no payment: "not seen yet", but only once its payments have been found before', () => {
		const feb = [tx('a', 'acc', '2031-02-10', -8500, 'MADEUP POWER DD')];
		expect(billCheck(bill, feb, today).missing).toBe('2031-03-10');
		expect(billCheck(bill, [], today)).toEqual({ last: null, differs: false, missing: null });
		// Paid a few days early still counts; a transfer never counts as a payment.
		expect(billCheck(bill, [...feb, tx('b', 'acc', '2031-03-06', -8500, 'MADEUP POWER DD')], today).missing).toBe(null);
		expect(billCheck(bill, [...feb, tx('b', 'acc', '2031-03-10', -8500, 'MADEUP POWER DD', { kind: 'transfer' })], today).missing).toBe('2031-03-10');
		// Not yet late enough to mention, and a stopped bill is never late.
		expect(billCheck(bill, feb, '2031-03-12').missing).toBe(null);
		expect(billCheck({ ...bill, active: false }, feb, today).missing).toBe(null);
	});
});

// ---- against the TEST database ------------------------------------------------------

let ids: Record<TestUser, string>;
let alice: SupabaseClient;
let bob: SupabaseClient;
let today: string;
let lastWeek: string;

const MONEY_TABLES = ['transaction_splits', 'transactions', 'bills', 'budget_lines', 'money_rules', 'tax_brackets', 'money_settings', 'bank_connections', 'money_accounts'];
async function wipe() {
	for (const t of MONEY_TABLES) await adminClient().from(t).delete().in('user_id', Object.values(ids));
	await adminClient().from('proposals').delete().in('user_id', Object.values(ids)).eq('agent', 'money');
}
const ev = (db: SupabaseClient, who: TestUser, body?: FormData) =>
	({ locals: { supabase: db, user: { id: ids[who] } }, request: new Request('http://localhost/money', { method: 'POST', body }), cookies: { set() {} } }) as never;
const msg = (r: unknown) => (r as { message?: string }).message ?? (r as { data?: { message?: string } }).data?.message ?? '';
const failed = (r: unknown) => (r as { status?: number }).status === 400;
type Loaded = Exclude<Awaited<ReturnType<typeof load>>, void>;
const loadAs = async (db: SupabaseClient, who: TestUser) => (await load(ev(db, who))) as Loaded;
const accountId = async (db: SupabaseClient, name: string) => (await db.from('money_accounts').select('id').eq('name', name).single()).data!.id as string;
const bring = (db: SupabaseClient, who: TestUser, account_id: string, rows: { posted_on: string; amount_cents: number; description: string }[]) =>
	actions.importRows(ev(db, who, form({ account_id, rows: JSON.stringify(rows) })));
const kinds = async (description: string) =>
	((await adminClient().from('transactions').select('kind').eq('user_id', ids.alice).like('description', `${description}%`)).data ?? []).map((t) => t.kind).sort();

beforeAll(async () => {
	ids = await ensureTestUsers();
	alice = await signInAs('alice');
	bob = await signInAs('bob');
	await wipe();
	await adminClient().from('safety_settings').upsert([{ user_id: ids.alice, ai_paused: false }, { user_id: ids.bob, ai_paused: false }]);
	today = await todayFor(alice);
	lastWeek = addDays(weekStart(today), -5);
	await loadAs(alice, 'alice'); // the starter accounts
	await loadAs(bob, 'bob');
}, 60_000);

afterAll(async () => {
	await wipe();
});

describe('Projections on the Money screen', () => {
	it('the database is on update 40', async () => {
		expect(DB_VERSION).toBeGreaterThanOrEqual(40);
		expect((await alice.rpc('app_db_version')).data).toBe(DB_VERSION);
	});

	it('personal and business are shown apart, each with what’s in it', async () => {
		const personal = await accountId(alice, 'Westpac Personal');
		const biz = await accountId(alice, 'Westpac Business');
		await bring(alice, 'alice', personal, [
			{ posted_on: lastWeek, amount_cents: -40000, description: 'TRANSFER TO CARDCO 1234' },
			{ posted_on: addDays(lastWeek, 1), amount_cents: -6000, description: 'GROCER MADEUP 0001' }
		]);
		await bring(alice, 'alice', biz, [{ posted_on: lastWeek, amount_cents: -2500, description: 'MADEUP SOFTWARE CO' }]);
		const d = await loadAs(alice, 'alice');
		expect(d.projections.personal.spend!.week).toBe(46000);
		expect(d.projections.business.spend!.week).toBe(2500);
		expect(d.projections.personal.parts.map((p) => p.key)).toEqual(['transfer to cardco', 'grocer madeup']);
		expect(d.projections.business.parts.map((p) => p.key)).toEqual(['madeup software']);
	}, 60_000);

	it('"that’s a transfer, don’t count it" takes it out of spending, now and for what arrives later; a hand-set one is left alone', async () => {
		const personal = await accountId(alice, 'Westpac Personal');
		// One you already said is NOT a transfer stays yours.
		await bring(alice, 'alice', personal, [{ posted_on: addDays(lastWeek, 2), amount_cents: -700, description: 'TRANSFER TO CARDCO BY HAND' }]);
		const hand = (await alice.from('transactions').select('id').eq('description', 'TRANSFER TO CARDCO BY HAND').single()).data!.id;
		await actions.transfer(ev(alice, 'alice', form({ id: hand, on: 'no' })));

		const r = await actions.transferRule(ev(alice, 'alice', form({ match: 'transfer to cardco' })));
		expect(msg(r)).toMatch(/“transfer to cardco” now counts as a transfer, not spending\. 1 transaction changed\./);
		const ruleId = (r as { ruleUndo: { id: string } }).ruleUndo.id;
		expect(await kinds('TRANSFER TO CARDCO')).toEqual(['normal', 'transfer']);
		let d = await loadAs(alice, 'alice');
		expect(d.projections.personal.spend!.week).toBe(6700);
		expect(d.rules.find((x) => x.id === ruleId)).toMatchObject({ match: 'transfer to cardco', as_transfer: true, category: '' });

		// A later statement: marked on the way in.
		await bring(alice, 'alice', personal, [{ posted_on: addDays(lastWeek, 3), amount_cents: -30000, description: 'TRANSFER TO CARDCO 5678' }]);
		expect(await kinds('TRANSFER TO CARDCO 5678')).toEqual(['transfer']);

		// Bob can't undo Alice's rule; Alice can, and the spending comes back.
		expect(failed(await actions.undoRule(ev(bob, 'bob', form({ id: ruleId }))))).toBe(true);
		expect(msg(await actions.undoRule(ev(alice, 'alice', form({ id: ruleId }))))).toMatch(/2 transactions counted as spending again/);
		d = await loadAs(alice, 'alice');
		expect(d.projections.personal.spend!.week).toBe(76700);
		expect(d.rules.some((x) => x.id === ruleId)).toBe(false);
	}, 90_000);

	it('the rule is the existing add-rule action: the money agent gained no new action, and still can’t move money', () => {
		const money = Object.keys(ACTIONS).filter((k) => k.startsWith('money.'));
		expect(money.some((k) => /pay|send|move_money|withdraw/.test(k))).toBe(false);
		expect(money).not.toContain('money.transfer_rule');
		expect(ACTIONS['money.add_rule'].risk).toBe('in_app');
	});

	it('a currency move inside one card is asked about, never assumed; yes marks both sides, no is remembered', async () => {
		const card = (await adminClient().from('money_accounts').insert({ user_id: ids.alice, name: 'Wize', job: 'other', area: 'personal', currency: 'AUD' }).select('id').single()).data!.id;
		const usd = (await adminClient().from('money_accounts').insert({ user_id: ids.alice, name: 'Wize USD', job: 'other', area: 'personal', currency: 'USD', parent_id: card }).select('id').single()).data!.id;
		await bring(alice, 'alice', card, [
			{ posted_on: lastWeek, amount_cents: -15000, description: 'MADEUP CONVERSION A' },
			{ posted_on: addDays(lastWeek, 3), amount_cents: -5000, description: 'MADEUP CONVERSION B' }
		]);
		await bring(alice, 'alice', usd, [
			{ posted_on: lastWeek, amount_cents: 9800, description: 'MADEUP CONVERSION A IN' },
			{ posted_on: addDays(lastWeek, 3), amount_cents: 3200, description: 'MADEUP CONVERSION B IN' }
		]);
		let d = await loadAs(alice, 'alice');
		expect(d.pocketMoves.length).toBe(2);
		// Nothing was marked on its own.
		expect(await kinds('MADEUP CONVERSION')).toEqual(['normal', 'normal', 'normal', 'normal']);
		const a = d.pocketMoves.find((m) => m.out.description === 'MADEUP CONVERSION A')!;
		const b = d.pocketMoves.find((m) => m.out.description === 'MADEUP CONVERSION B')!;
		expect(failed(await actions.pocketMove(ev(bob, 'bob', form({ out: a.out.id, into: a.into.id, on: 'yes' }))))).toBe(true);
		expect(msg(await actions.pocketMove(ev(alice, 'alice', form({ out: a.out.id, into: a.into.id, on: 'yes' }))))).toMatch(/Counted as a transfer/);
		expect(msg(await actions.pocketMove(ev(alice, 'alice', form({ out: b.out.id, into: b.into.id, on: 'no' }))))).toMatch(/won’t be asked again/);
		expect(await kinds('MADEUP CONVERSION A')).toEqual(['transfer', 'transfer']);
		expect(await kinds('MADEUP CONVERSION B')).toEqual(['normal', 'normal']);
		d = await loadAs(alice, 'alice');
		expect(d.pocketMoves).toEqual([]);
	}, 90_000);
});

describe('Bills matched to real payments', () => {
	it('a payment that isn’t what you entered is pointed out; the bill only changes when you press the button', async () => {
		const personal = await accountId(alice, 'Westpac Personal');
		await actions.saveBill(ev(alice, 'alice', form({ name: 'Made-up power', match: 'MADEUP POWER', amount: '85', frequency: 'monthly', account_id: personal, next_due: addDays(today, 20) })));
		await bring(alice, 'alice', personal, [{ posted_on: addDays(today, -3), amount_cents: -8999, description: 'MADEUP POWER DIRECT DEBIT' }]);
		let bill = (await loadAs(alice, 'alice')).bills.find((b) => b.name === 'Made-up power')!;
		expect(bill.amount_cents).toBe(8500);
		expect(bill.check).toMatchObject({ differs: true, last: { cents: 8999, on: addDays(today, -3) } });

		// Bob can't touch it.
		expect(failed(await actions.billAmount(ev(bob, 'bob', form({ id: bill.id, cents: '1' }))))).toBe(true);
		expect(failed(await actions.billKeep(ev(bob, 'bob', form({ id: bill.id, cents: '8999' }))))).toBe(true);

		// "Keep mine": quiet until a different amount arrives.
		expect(msg(await actions.billKeep(ev(alice, 'alice', form({ id: bill.id, cents: '8999' }))))).toBe('Kept your amount for Made-up power.');
		bill = (await loadAs(alice, 'alice')).bills.find((b) => b.id === bill.id)!;
		expect(bill.amount_cents).toBe(8500);
		expect(bill.check.differs).toBe(false);
		await bring(alice, 'alice', personal, [{ posted_on: addDays(today, -1), amount_cents: -9100, description: 'MADEUP POWER DIRECT DEBIT' }]);
		bill = (await loadAs(alice, 'alice')).bills.find((b) => b.id === bill.id)!;
		expect(bill.check).toMatchObject({ differs: true, last: { cents: 9100 } });

		// "Update the bill".
		expect(msg(await actions.billAmount(ev(alice, 'alice', form({ id: bill.id, cents: '9100' }))))).toBe('Updated Made-up power to $91.00.');
		bill = (await loadAs(alice, 'alice')).bills.find((b) => b.id === bill.id)!;
		expect(bill.amount_cents).toBe(9100);
		expect(bill.check.differs).toBe(false);
		// Nonsense amounts are refused.
		expect(failed(await actions.billAmount(ev(alice, 'alice', form({ id: bill.id, cents: '-5' }))))).toBe(true);
		expect(failed(await actions.billAmount(ev(alice, 'alice', form({ id: bill.id, cents: '12.5' }))))).toBe(true);
	}, 90_000);
});
