// Batch U-1 (Dave, 22 Dec 2026): Centrelink counts toward your tax.
// Social security income lands after a set percent was taken out for tax. It counts for the
// brackets at its before-tax amount, and gets a top-up when that percent wasn't enough.
// The sum against hand-worked examples, then against the TEST database as Test Alice and
// Test Bob with made-up data only. The app shows figures; it never moves money.
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { readFileSync } from 'node:fs';
import type { SupabaseClient } from '@supabase/supabase-js';
import { adminClient, ensureTestUsers, signInAs, type TestUser } from './test-supabase.ts';
import { form } from './form-data.ts';
import { INCOME_TYPES, PRESET_BRACKETS, SOCIAL_SECURITY_PCT_MAX, grossFromNet, isIncomeType } from '../src/lib/money.ts';
import { paymentsIn, setAsides, taxAccountCheck, type InvoiceForTax } from '../src/lib/tax-set-aside.ts';
import type { InvoiceStatus } from '../src/lib/invoices.ts';
import { DB_VERSION } from '../src/lib/db-version.ts';
import { ACTIONS } from '../src/lib/server/safety/registry.ts';
import * as m from '../src/lib/server/money/money.ts';
import { loadSetAside } from '../src/lib/server/money/set-aside.ts';
import { loadMoney as moneyLoad } from '../src/lib/server/money/load.ts';
import { moneyScreens } from './money-screens.ts';
import { todayFor } from '../src/lib/server/tasks.ts';

const read = (p: string) => readFileSync(p, 'utf8');
const $ = (dollars: number) => Math.round(dollars * 100);
const rows = PRESET_BRACKETS.rows; // 2026–27: nil to $18,200, 15c to $45,000, 30c to $135,000…
const opts = { rows, medicare: true, bufferPct: 10, flatPct: 0, superPct: 0, socialSecurityPct: 10 };
const invoice = (number: string, total: number, paid_on: string): InvoiceForTax => ({ number, client: 'Made-up Client', status: 'paid' as InvoiceStatus, paid_on, subtotal: total, total, payments: [] });

describe('U-1: the sum (logic, hand-worked)', () => {
	it('$900 in the bank at 10% was $1,000 before tax; at 0% it is the bank amount', () => {
		expect(grossFromNet($(900), 10)).toBe($(1000));
		expect(grossFromNet($(900), 0)).toBe($(900));
		expect(grossFromNet($(500), 50)).toBe($(1000));
		expect(grossFromNet($(500), 99)).toBe($(1000)); // never more than the top percent
		expect(grossFromNet(0, 10)).toBe(0);
		expect(grossFromNet(-100, 10)).toBe(0);
	});
	it('early in the year, 10% already covers it: no top-up', () => {
		// $1,000 before tax, nothing else yet: no income tax (under $18,200), Medicare 2% = $20, +10% buffer = $22.
		const r = setAsides([], [], opts, [{ id: 'b1', on: '2026-08-01', cents: $(900) }]);
		expect(r.benefits).toHaveLength(1);
		expect(r.benefits[0]).toMatchObject({ gross: $(1000), withheld: $(100), tax: $(22), topUp: 0, runningAfter: $(1000) });
		expect(r.totals).toMatchObject({ socialSecurity: $(1000), socialSecurityLanded: $(900), withheld: $(100), topUp: 0, tax: 0, bracketIncome: $(1000) });
	});
	it('after $50,000 of wages, the tax on $1,000 is $320 + 10% = $352; $100 was taken; top-up $252', () => {
		const r = setAsides([], [{ on: '2026-07-15', cents: $(50000) }], opts, [{ id: 'b1', on: '2026-08-01', cents: $(900) }]);
		expect(r.benefits[0]).toMatchObject({ gross: $(1000), withheld: $(100), tax: $(352), topUp: $(252) });
		expect(r.totals).toMatchObject({ wages: $(50000), topUp: $(252), tax: $(252), invoiceTax: 0, bracketIncome: $(51000) });
	});
	it('Centrelink before an invoice payment raises that invoice’s set-aside; after it, it doesn’t', () => {
		const pays = paymentsIn([invoice('INV-1', $(20000), '2026-09-01')], 2026);
		// Alone: tax on $20,000 = $270 + $400 Medicare = $670, +10% = $737.
		expect(setAsides(pays, [], opts).rows[0].tax).toBe($(737));
		// $9,000 landed (= $10,000 before tax) a month earlier: tax on $30,000 − tax on $10,000 = $2,370 − $200 = $2,170, +10% = $2,387.
		const before = setAsides(pays, [], opts, [{ id: 'b1', on: '2026-08-01', cents: $(9000) }]);
		expect(before.rows[0]).toMatchObject({ tax: $(2387), runningAfter: $(30000) });
		// The same payment a month later doesn't touch the invoice's figure.
		const after = setAsides(pays, [], opts, [{ id: 'b1', on: '2026-10-01', cents: $(9000) }]);
		expect(after.rows[0].tax).toBe($(737));
		expect(after.benefits[0].runningAfter).toBe($(30000));
	});
	it('on the same day, wages count first, then social security, then invoices (the estimate leans high)', () => {
		const pays = paymentsIn([invoice('INV-1', $(1000), '2026-08-01')], 2026);
		const r = setAsides(pays, [{ on: '2026-08-01', cents: $(50000) }], opts, [{ id: 'b1', on: '2026-08-01', cents: $(900) }]);
		expect(r.benefits[0].runningAfter).toBe($(51000));
		expect(r.rows[0].runningAfter).toBe($(52000));
	});
	it('the year’s tax to set aside is invoice set-asides plus top-ups, and the tax account check uses it', () => {
		const pays = paymentsIn([invoice('INV-1', $(20000), '2026-09-01')], 2026);
		const r = setAsides(pays, [{ on: '2026-07-15', cents: $(50000) }], opts, [{ id: 'b1', on: '2026-08-01', cents: $(900) }]);
		expect(r.totals.topUp).toBe($(252));
		expect(r.totals.tax).toBe(r.totals.invoiceTax + r.totals.topUp);
		const check = taxAccountCheck({ account: { balance_cents: 0 }, taxCents: r.totals.tax, superCents: 0, superInAccount: false, openingCents: 0, paidOutCents: 0 });
		expect(check).toMatchObject({ state: 'short', should: r.totals.invoiceTax + $(252) });
	});
	it('with no social security the sum is exactly as before (R-1)', () => {
		const pays = paymentsIn([invoice('INV-1', $(20000), '2026-09-01')], 2026);
		const r = setAsides(pays, [], opts);
		expect(r.benefits).toEqual([]);
		expect(r.totals).toMatchObject({ tax: $(737), invoiceTax: $(737), topUp: 0, socialSecurity: 0, withheld: 0 });
	});
	it('a payment of $0 or less is ignored, and with the percent left out nothing is added back', () => {
		expect(setAsides([], [], opts, [{ on: '2026-08-01', cents: 0 }]).benefits).toEqual([]);
		const { socialSecurityPct: _left, ...noPct } = opts;
		expect(setAsides([], [], noPct, [{ on: '2026-08-01', cents: $(900) }]).benefits[0]).toMatchObject({ gross: $(900), withheld: 0 });
	});
});

describe('U-1: built as planned (the code itself)', () => {
	it('there is a fourth income type, and the tag is a known one', () => {
		expect(INCOME_TYPES.map((i) => i.value)).toEqual(['employee', 'sole_trader', 'other', 'social_security']);
		expect(isIncomeType('social_security')).toBe(true);
		expect(isIncomeType('centrelink')).toBe(false);
	});
	it('the money agent gained no new action: tagging income is the same one, records only', () => {
		const money = Object.entries(ACTIONS).filter(([, a]) => a.agent === 'money');
		expect(money.some(([k]) => /pay|send|move_money|transfer_money|buy/.test(k))).toBe(false);
		expect(ACTIONS['money.set_income_type']).toMatchObject({ agent: 'money', risk: 'in_app' });
		expect(ACTIONS['money.set_income_type'].describe).toMatch(/social security/);
		expect(ACTIONS['money.set_income_type'].describe).toMatch(/records only/);
	});
	it('the Money screen says it is an estimate, shows the ATO source date, the percent, and that the app never moves money', () => {
		const money = moneyScreens();
		expect(money).toMatch(/Centrelink this year/);
		expect(money).toMatch(/Estimates, not tax advice \(tax rates: ATO, \{data\.brackets\.active\.source_date\}\)/);
		expect(money).toMatch(/your setting, in <a href="\/money\/setup">Setup<\/a>/); // batch X-1: Accounts became the Setup screen
		expect(money).toMatch(/tag it “Other \(not taxed\)”/);
		expect(money).toMatch(/You move the money yourself: the app never does/);
		expect(money).toMatch(/name="social_security_pct"/);
	});
	it('the database update removes no data: one new field, two wider checks, version 45', () => {
		const sql = read('supabase/migrations/0045_social_security_income.sql');
		const body = sql.split('\n').filter((l) => !l.trim().startsWith('--')).join('\n');
		expect(body).not.toMatch(/\bdelete\b|\btruncate\b|drop\s+(table|column|function|policy)/i);
		// The only "drop" is each allowed-values check, put straight back wider.
		expect(body.match(/\bdrop\b/gi)).toHaveLength(2);
		for (const t of ['transactions', 'money_rules']) {
			expect(body).toMatch(new RegExp(`drop constraint if exists ${t}_income_type_check;\\s+alter table public\\.${t} add constraint ${t}_income_type_check\\s+check \\(income_type in \\('employee', 'sole_trader', 'other', 'social_security'\\)\\)`));
		}
		expect(body).toMatch(/add column if not exists social_security_withheld_pct smallint not null default 10\s+check \(social_security_withheld_pct between 0 and 50\)/);
		expect(body).toMatch(/select 45;/);
		expect(DB_VERSION).toBeGreaterThanOrEqual(45);
		expect(SOCIAL_SECURITY_PCT_MAX).toBe(50);
	});
});

// ---- against the TEST database ------------------------------------------------------

let ids: Record<TestUser, string>;
let alice: SupabaseClient;
let bob: SupabaseClient;
let today: string;
let spending = '';
const admin = adminClient();
const ev = (db: SupabaseClient, who: TestUser) => ({ locals: { supabase: db, user: { id: ids[who] } }, request: new Request('http://localhost/money'), cookies: { set() {} } }) as never;
type Loaded = Exclude<Awaited<ReturnType<typeof moneyLoad>>, void>;
const settings = (extra: Record<string, string> = {}) => form({ allowance: '0', set_aside: '0', super_monthly: '0', tax_buffer_pct: '10', medicare: 'on', super_pct: '0', tax_opening: '0', ...extra });
const row = (amount_cents: number, description: string, extra = {}) => ({ account_id: spending, posted_on: today, amount_cents, description, category: '', kind: 'normal', kind_by_hand: false, source: 'typed', dedupe_key: `u1:${description}`, ...extra });
const tagOf = async (description: string) => (await alice.from('transactions').select('income_type').eq('description', description).single()).data!.income_type;

async function wipe() {
	const mine = Object.values(ids);
	for (const t of ['transactions', 'money_rules', 'money_settings', 'money_accounts']) await admin.from(t).delete().in('user_id', mine);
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

describe('U-1: the setting (TEST database)', () => {
	it('starts at 10%, saves a new percent, and a form without the field leaves it alone', async () => {
		expect((await m.loadSettings(alice)).social_security_withheld_pct).toBe(10);
		const r = await m.saveSettings(alice, settings({ social_security_pct: '15' }));
		expect(r.ok, r.message).toBe(true);
		expect((await m.loadSettings(alice)).social_security_withheld_pct).toBe(15);
		expect((await m.saveSettings(alice, settings())).ok).toBe(true);
		expect((await m.loadSettings(alice)).social_security_withheld_pct).toBe(15);
	});
	it('refuses a percent outside 0 to 50, in the app and in the database itself', async () => {
		for (const bad of ['51', '-1', '2.5', 'lots']) {
			const r = await m.saveSettings(alice, settings({ social_security_pct: bad }));
			expect(r.ok, bad).toBe(false);
		}
		const direct = await alice.from('money_settings').update({ social_security_withheld_pct: 51 }).eq('user_id', ids.alice).select('social_security_withheld_pct');
		expect(direct.error).not.toBeNull();
		expect((await m.loadSettings(alice)).social_security_withheld_pct).toBe(15);
		expect((await m.saveSettings(alice, settings({ social_security_pct: '10' }))).ok).toBe(true);
	});
});

describe('U-1: a Centrelink payment arrives (TEST database)', () => {
	it('tagged Social security, it counts at its before-tax amount on Money and on invoices; other income and transfers don’t', async () => {
		const ins = await alice.from('transactions').insert([
			row(90000, 'ZZU MADE UP CTRLINK PAYMENT'),
			row(45000, 'ZZU MADE UP GIFT'),
			row(30000, 'ZZU MADE UP OWN TRANSFER', { kind: 'transfer', kind_by_hand: true, income_type: 'social_security' })
		]);
		expect(ins.error).toBeNull();
		const id = (await alice.from('transactions').select('id').eq('description', 'ZZU MADE UP CTRLINK PAYMENT').single()).data!.id;
		const gift = (await alice.from('transactions').select('id').eq('description', 'ZZU MADE UP GIFT').single()).data!.id;
		expect(await m.setIncomeType(alice, { id, type: 'social_security' })).toMatch(/social security/);
		await m.setIncomeType(alice, { id: gift, type: 'other' });

		const d = (await moneyLoad(ev(alice, 'alice'))) as Loaded;
		expect(d.taxAside.benefits).toHaveLength(1);
		expect(d.taxAside.benefits[0]).toMatchObject({ id, cents: 90000, gross: 100000, withheld: 10000, description: 'ZZU MADE UP CTRLINK PAYMENT' });
		expect(d.taxAside.socialSecurityPct).toBe(10);
		expect(d.taxAside.totals).toMatchObject({ socialSecurity: 100000, socialSecurityLanded: 90000, withheld: 10000, bracketIncome: 100000 });
		expect(d.taxAside.totals.tax).toBe(d.taxAside.totals.invoiceTax + d.taxAside.totals.topUp);
		expect(d.taxAside.check.counted.tax).toBe(d.taxAside.totals.tax);
		// Still waiting to be tagged? No: all three are dealt with (tagged, or a transfer).
		expect(d.untagged.some((u) => u.description.startsWith('ZZU'))).toBe(false);

		const view = await loadSetAside(alice, today);
		expect(view.benefits.map((b) => b.gross)).toEqual([100000]);
		expect(view.totals.bracketIncome).toBe(100000);
	});
	it('changing the percent changes the before-tax amount', async () => {
		await m.saveSettings(alice, settings({ social_security_pct: '0' }));
		expect(((await moneyLoad(ev(alice, 'alice'))) as Loaded).taxAside.benefits[0]).toMatchObject({ gross: 90000, withheld: 0 });
		await m.saveSettings(alice, settings({ social_security_pct: '10' }));
		expect(((await moneyLoad(ev(alice, 'alice'))) as Loaded).taxAside.benefits[0]).toMatchObject({ gross: 100000, withheld: 10000 });
	});
	it('a rule tags Centrelink payments by their words, and undoing the rule untags them', async () => {
		await alice.from('transactions').insert([row(80000, 'ZZURULE CTRLINK FORTNIGHT ONE'), row(80000, 'ZZURULE CTRLINK FORTNIGHT TWO', { dedupe_key: 'u1:two' })]);
		const made = await m.addRule(alice, { match: 'zzurule ctrlink', category: '', income_type: 'social_security' });
		expect(made.note).toMatch(/Rule saved.*social security income/);
		expect(await tagOf('ZZURULE CTRLINK FORTNIGHT ONE')).toBe('social_security');
		expect(await tagOf('ZZURULE CTRLINK FORTNIGHT TWO')).toBe('social_security');
		expect(((await moneyLoad(ev(alice, 'alice'))) as Loaded).taxAside.benefits).toHaveLength(3);
		expect(await m.undoRule(alice, { id: made.id })).toMatch(/2 income tags taken off/);
		expect(await tagOf('ZZURULE CTRLINK FORTNIGHT ONE')).toBeNull();
		expect(((await moneyLoad(ev(alice, 'alice'))) as Loaded).taxAside.benefits).toHaveLength(1);
	});
	it('the database refuses an income type it doesn’t know', async () => {
		const bad = await alice.from('transactions').insert(row(1000, 'ZZU MADE UP BAD TAG', { income_type: 'centrelink' }));
		expect(bad.error).not.toBeNull();
	});
});

describe('U-1: yours only (TEST database)', () => {
	it('Test Bob sees none of Test Alice’s Centrelink payments, and can’t see or change her percent', async () => {
		const d = (await moneyLoad(ev(bob, 'bob'))) as Loaded;
		expect(d.taxAside.benefits).toEqual([]);
		expect(d.taxAside.totals.socialSecurity).toBe(0);
		expect((await loadSetAside(bob, today)).benefits).toEqual([]);
		const peek = await bob.from('money_settings').select('social_security_withheld_pct').eq('user_id', ids.alice);
		expect(peek.data ?? []).toEqual([]);
		await bob.from('money_settings').update({ social_security_withheld_pct: 40 }).eq('user_id', ids.alice);
		expect((await m.loadSettings(alice)).social_security_withheld_pct).toBe(10);
		const id = (await alice.from('transactions').select('id').eq('description', 'ZZU MADE UP CTRLINK PAYMENT').single()).data!.id;
		await expect(m.setIncomeType(bob, { id, type: 'other' })).rejects.toThrow();
		expect(await tagOf('ZZU MADE UP CTRLINK PAYMENT')).toBe('social_security');
	});
});
