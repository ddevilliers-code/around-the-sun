// Batch R-1 (Dave, 14 Dec 2026): tax and super to put aside on every invoice payment.
// The sum against hand-worked examples, then against the TEST database as Test Alice and
// Test Bob with made-up data only. The app shows figures; it never moves money.
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { readFileSync } from 'node:fs';
import type { SupabaseClient } from '@supabase/supabase-js';
import { adminClient, ensureTestUsers, signInAs, type TestUser } from './test-supabase.ts';
import { form } from './form-data.ts';
import { PRESET_BRACKETS } from '../src/lib/money.ts';
import { financialYear, formatMoney, type InvoiceStatus } from '../src/lib/invoices.ts';
import { SUPER_PCT_MAX, paymentsIn, setAsideLine, setAsides, taxAccountCheck, type InvoiceForTax } from '../src/lib/tax-set-aside.ts';
import { DB_VERSION } from '../src/lib/db-version.ts';
import { ACTIONS } from '../src/lib/server/safety/registry.ts';
import * as inv from '../src/lib/server/invoices.ts';
import * as m from '../src/lib/server/money/money.ts';
import { justPaidLine, loadSetAside } from '../src/lib/server/money/set-aside.ts';
import { loadMoney as moneyLoad } from '../src/lib/server/money/load.ts';
import { moneyScreens } from './money-screens.ts';
import { todayFor } from '../src/lib/server/tasks.ts';

const read = (p: string) => readFileSync(p, 'utf8');
const $ = (dollars: number) => Math.round(dollars * 100);
const rows = PRESET_BRACKETS.rows; // 2026–27: nil to $18,200, 15c to $45,000, 30c to $135,000…
const opts = { rows, medicare: true, bufferPct: 10, flatPct: 30, superPct: 12 };
const invoice = (number: string, total: number, extra: Partial<InvoiceForTax> = {}): InvoiceForTax => ({ number, client: 'Made-up Client', status: 'sent' as InvoiceStatus, paid_on: null, subtotal: total, total, payments: [], ...extra });

describe('R-1: the sum (logic, hand-worked)', () => {
	it('the first payment of the year: tax on $20,000 is $270 + $400 Medicare, plus the 10% buffer', () => {
		const pays = paymentsIn([invoice('INV-1', $(20000), { payments: [{ id: 'p1', paid_on: '2026-08-01', amount_cents: $(20000) }] })], 2026);
		const r = setAsides(pays, [], opts);
		expect(r.rows).toHaveLength(1);
		expect(r.rows[0].tax).toBe($(737)); // (20,000 − 18,200) × 15% = 270; + 2% of 20,000 = 400; × 1.1
		expect(r.rows[0].flat).toBe($(6000));
		expect(r.rows[0].super).toBe($(2400));
		expect(r.totals).toMatchObject({ income: $(20000), received: $(20000), wages: 0, tax: $(737), bracketIncome: $(20000) });
	});
	it('a later payment that crosses a bracket costs more: $30,000 on top of $20,000', () => {
		const pays = paymentsIn(
			[invoice('INV-1', $(20000), { payments: [{ id: 'p1', paid_on: '2026-08-01', amount_cents: $(20000) }] }), invoice('INV-2', $(30000), { payments: [{ id: 'p2', paid_on: '2026-09-01', amount_cents: $(30000) }] })],
			2026
		);
		const r = setAsides(pays, [], opts);
		// Tax on $50,000: 4,020 + 1,500 + 1,000 Medicare = 6,520. Less the 670 already counted = 5,850; × 1.1 = 6,435.
		expect(r.rows.map((x) => x.tax)).toEqual([$(737), $(6435)]);
		expect(r.rows[1].runningAfter).toBe($(50000));
		expect(r.totals.tax).toBe($(7172));
	});
	it('wages only move you up the brackets, and count first on the same day', () => {
		const pays = paymentsIn([invoice('INV-1', $(10000), { payments: [{ id: 'p1', paid_on: '2026-10-01', amount_cents: $(10000) }] })], 2026);
		const r = setAsides(pays, [{ on: '2026-10-01', cents: $(45000) }], opts);
		expect(r.rows[0].tax).toBe($(3520)); // all of it at 30c + 2% = 3,200; × 1.1
		expect(r.totals).toMatchObject({ wages: $(45000), income: $(10000), bracketIncome: $(55000) });
		expect(r.rows).toHaveLength(1); // wages get no set-aside of their own
	});
	it('an invoice marked paid with no part-payments counts once, on its paid date; part-payments keep their own dates', () => {
		const whole = paymentsIn([invoice('INV-3', $(500), { status: 'paid', paid_on: '2026-11-05' })], 2026);
		expect(whole).toMatchObject([{ key: 'rest:INV-3', paid_on: '2026-11-05', cents: $(500) }]);
		const parts = paymentsIn([invoice('INV-4', $(500), { status: 'paid', paid_on: '2026-11-20', payments: [{ id: 'a', paid_on: '2026-11-10', amount_cents: $(200) }] })], 2026);
		expect(parts.map((p) => [p.key, p.cents])).toEqual([
			['a', $(200)],
			['rest:INV-4', $(300)]
		]);
	});
	it('only this financial year counts; drafts and cancelled invoices never do', () => {
		const list = [
			invoice('OLD', $(900), { status: 'paid', paid_on: '2026-06-30' }),
			invoice('NEW', $(900), { status: 'paid', paid_on: '2026-07-01' }),
			invoice('DRAFT', $(900), { status: 'draft', payments: [{ id: 'd', paid_on: '2026-08-01', amount_cents: $(900) }] }),
			invoice('GONE', $(900), { status: 'cancelled', paid_on: '2026-08-01' })
		];
		expect(paymentsIn(list, 2026).map((p) => p.number)).toEqual(['NEW']);
		expect(paymentsIn(list, 2025).map((p) => p.number)).toEqual(['OLD']);
	});
	it('GST on an invoice is not income', () => {
		const pays = paymentsIn([invoice('GST-1', $(1100), { subtotal: $(1000), payments: [{ id: 'g', paid_on: '2026-08-01', amount_cents: $(550) }] })], 2026);
		expect(pays[0]).toMatchObject({ cents: $(550), incomeCents: $(500) });
	});
	it('super and the flat percent are off at 0, and super can never pass the limit', () => {
		const pays = paymentsIn([invoice('INV-1', $(1000), { payments: [{ id: 'p1', paid_on: '2026-08-01', amount_cents: $(1000) }] })], 2026);
		expect(setAsides(pays, [], { ...opts, flatPct: 0, superPct: 0 }).rows[0]).toMatchObject({ flat: 0, super: 0 });
		expect(setAsides(pays, [], { ...opts, superPct: 99 }).rows[0].super).toBe($(1000 * (SUPER_PCT_MAX / 100)));
	});
	it('the line under a payment names the ATO estimate first, then the flat % and super if set', () => {
		const r = { tax: $(737), flat: $(6000), super: $(2400) };
		expect(setAsideLine(r, { flatPct: 30, superPct: 12 }, formatMoney)).toBe(`Put aside ${formatMoney($(737))} for tax (ATO estimate) · flat 30%: ${formatMoney($(6000))} · super 12%: ${formatMoney($(2400))}`);
		expect(setAsideLine(r, { flatPct: 0, superPct: 0 }, formatMoney)).toBe(`Put aside ${formatMoney($(737))} for tax (ATO estimate)`);
	});
});

describe('R-1: the tax account check (logic)', () => {
	const base = { taxCents: $(5000), superCents: $(1200), superInAccount: true, openingCents: $(1000), paidOutCents: $(700) };
	it('should be there = earlier years + tax + super kept there − paid out', () => {
		const c = taxAccountCheck({ ...base, account: { balance_cents: $(6000) } });
		expect(c.should).toBe($(6500));
		expect(c).toMatchObject({ state: 'short', actual: $(6000), diff: -$(500) });
	});
	it('ahead, spot on, and super kept elsewhere', () => {
		expect(taxAccountCheck({ ...base, account: { balance_cents: $(7000) } })).toMatchObject({ state: 'ahead', diff: $(500) });
		expect(taxAccountCheck({ ...base, account: { balance_cents: $(6500) } }).state).toBe('even');
		const elsewhere = taxAccountCheck({ ...base, superInAccount: false, account: { balance_cents: $(5300) } });
		expect(elsewhere).toMatchObject({ should: $(5300), state: 'even' });
		expect(elsewhere.counted.super).toBe(0);
	});
	it('says so when there is no tax account or no balance, and never goes below zero', () => {
		expect(taxAccountCheck({ ...base, account: null })).toMatchObject({ state: 'no_account', actual: null });
		expect(taxAccountCheck({ ...base, account: { balance_cents: null } })).toMatchObject({ state: 'no_balance', actual: null });
		expect(taxAccountCheck({ ...base, paidOutCents: $(99999), account: { balance_cents: 0 } })).toMatchObject({ should: 0, state: 'even' });
	});
});

describe('R-1: what it can and can’t do', () => {
	it('the money agent still has no action that pays, sends or moves money', () => {
		for (const name of Object.keys(ACTIONS).filter((a) => a.startsWith('money.'))) expect(name).not.toMatch(/pay|send|move|purchase|buy|withdraw|deposit/);
	});
	it('the sum and its loader only read: no writes, no web call, no AI', () => {
		for (const f of ['src/lib/tax-set-aside.ts', 'src/lib/server/money/set-aside.ts']) {
			const code = read(f);
			expect(code, f).not.toMatch(/\.(insert|update|upsert|delete|rpc)\(/);
			expect(code, f).not.toMatch(/fetch\(|https?:\/\/|\/ai\/|anthropic/i);
		}
	});
	it('the screens say it is an estimate, show the ATO source date, and that the app never moves money', () => {
		const one = read('src/routes/(app)/invoices/[id]/+page.svelte');
		expect(one).toMatch(/Estimates, not tax advice/);
		expect(one).toMatch(/setAside\.source\.date/);
		expect(one).toMatch(/the app never does/);
		const list = read('src/routes/(app)/invoices/+page.svelte');
		expect(list).toMatch(/Estimates, not tax advice/);
		const money = moneyScreens();
		expect(money).toMatch(/Tax account check/);
		expect(money).toMatch(/The app only compares: you move the money/);
	});
	it('the database update only adds things, and the version is 42', () => {
		const sql = read('supabase/migrations/0042_tax_set_aside.sql');
		const body = sql.split('\n').filter((l) => !l.trim().startsWith('--')).join('\n');
		expect(body).not.toMatch(/\bdrop\b|\bdelete\b|\btruncate\b/i);
		expect(body).toMatch(/add column if not exists super_pct smallint not null default 0\s+check \(super_pct between 0 and 30\)/);
		expect(body).toMatch(/select 42;/);
		expect(DB_VERSION).toBeGreaterThanOrEqual(42);
	});
});

// ---- against the TEST database ------------------------------------------------------

let ids: Record<TestUser, string>;
let alice: SupabaseClient;
let bob: SupabaseClient;
let today: string;
let invoiceId = '';
let clientId = '';
const admin = adminClient();
const CLIENT = 'Zebraquokka Set-Aside Pty Ltd'; // a made-up name nothing else uses
const ev = (db: SupabaseClient, who: TestUser) => ({ locals: { supabase: db, user: { id: ids[who] } }, request: new Request('http://localhost/money'), cookies: { set() {} } }) as never;
type Loaded = Exclude<Awaited<ReturnType<typeof moneyLoad>>, void>;

async function wipe() {
	const mine = Object.values(ids);
	for (const t of ['invoice_payments', 'invoice_lines', 'invoices', 'clients', 'business_profiles', 'transactions', 'money_settings', 'money_accounts']) await admin.from(t).delete().in('user_id', mine);
}

beforeAll(async () => {
	ids = await ensureTestUsers();
	alice = await signInAs('alice');
	bob = await signInAs('bob');
	today = await todayFor(alice);
	await wipe();
	await m.ensureStarter(alice);
	await m.ensureStarter(bob);
	const p = await inv.saveProfile(alice, form({ name: 'Alice Test Consulting', accent: '#1e6fd9', prefix: 'INV-', next_number: '1', terms_days: '14', logo: 'keep', set_aside_pct: '30' }));
	expect(p.ok, p.message).toBe(true);
	const c = await inv.addClient(alice, form({ company: CLIENT }));
	clientId = (c as { id?: string }).id ?? (await alice.from('clients').select('id').eq('company', CLIENT).single()).data!.id;
	const made = await inv.createInvoice(alice, form({ client_id: clientId }));
	invoiceId = (made as { id: string }).id;
	await inv.saveDraft(alice, form({ id: invoiceId, client_id: clientId, issue_date: today, due_date: today, description: 'Made-up support work', quantity: '10', rate: '100' }));
	await inv.setStatus(alice, form({ id: invoiceId, status: 'sent' }));
}, 120_000);

afterAll(async () => {
	await wipe();
}, 60_000);

describe('R-1: settings (TEST database)', () => {
	it('saves the super percent, where super is kept and the earlier-years amount', async () => {
		const r = await m.saveSettings(alice, form({ allowance: '0', set_aside: '0', super_monthly: '0', tax_buffer_pct: '10', medicare: 'on', super_pct: '12', tax_opening: '250.50' }));
		expect(r.ok, r.message).toBe(true);
		expect(await m.loadSettings(alice)).toMatchObject({ super_pct: 12, super_in_tax_account: false, tax_opening_cents: 25050, medicare: true });
		await m.saveSettings(alice, form({ allowance: '0', set_aside: '0', super_monthly: '0', tax_buffer_pct: '10', medicare: 'on', super_pct: '12', super_in_tax_account: 'on', tax_opening: '250.50' }));
		expect((await m.loadSettings(alice)).super_in_tax_account).toBe(true);
	});
	it('refuses a super percent that isn’t a whole number from 0 to 30, in the app and in the database', async () => {
		for (const bad of ['31', '-1', '12.5', 'lots']) {
			const r = await m.saveSettings(alice, form({ allowance: '0', set_aside: '0', super_monthly: '0', tax_buffer_pct: '10', super_pct: bad }));
			expect(r.ok, bad).toBe(false);
		}
		const direct = await alice.from('money_settings').update({ super_pct: 31 }).eq('user_id', ids.alice).select('super_pct');
		expect(direct.error).not.toBeNull();
		expect((await m.loadSettings(alice)).super_pct).toBe(12);
	});
});

describe('R-1: a payment arrives (TEST database)', () => {
	it('recording a payment gives the three amounts for it, and they add up for the year', async () => {
		const paid = await inv.addPayment(alice, form({ id: invoiceId, amount: '400', paid_on: today }));
		expect(paid.ok, paid.message).toBe(true);
		const line = await justPaidLine(alice, invoiceId, form({ id: invoiceId, amount: '400', paid_on: today }));
		expect(line).toMatch(/^Put aside \$[\d,.]+ for tax \(ATO estimate\)/);
		expect(line).toContain(`flat 30%: ${formatMoney(12000)}`);
		expect(line).toContain(`super 12%: ${formatMoney(4800)}`);
		expect(line).toMatch(/you move it, the app never does/);

		const view = await loadSetAside(alice, today);
		const mine = view.rows.filter((r) => r.invoice_id === invoiceId);
		expect(mine).toHaveLength(1);
		expect(mine[0]).toMatchObject({ cents: 40000, super: 4800 });
		expect(view.superPct).toBe(12);
		expect(view.source.date.length).toBeGreaterThan(3);
	});
	it('marking the invoice paid counts the rest once, on the paid date', async () => {
		const r = await inv.setStatus(alice, form({ id: invoiceId, status: 'paid', paid_on: today }));
		expect(r.ok, r.message).toBe(true);
		const mine = (await loadSetAside(alice, today)).rows.filter((x) => x.invoice_id === invoiceId);
		expect(mine.map((x) => x.cents).sort((a, b) => a - b)).toEqual([40000, 60000]);
		expect(mine.some((x) => x.key.startsWith('rest:'))).toBe(true);
		const line = await justPaidLine(alice, invoiceId, form({ id: invoiceId, status: 'paid' }));
		expect(line).toMatch(/Put aside/);
	});
	it('Money → Income & tax uses the invoice payments, and checks the tax account', async () => {
		const tax = (await alice.from('money_accounts').select('id').eq('job', 'tax').limit(1).single()).data!.id;
		await alice.from('money_accounts').update({ balance_cents: 100, balance_at: new Date().toISOString(), balance_from: 'typed' }).eq('id', tax);
		const d = (await moneyLoad(ev(alice, 'alice'))) as Loaded;
		const mine = d.taxAside.rows.filter((r) => r.invoice_id === invoiceId);
		expect(mine).toHaveLength(2);
		expect(d.taxAside.totals.received).toBeGreaterThanOrEqual(100000);
		expect(d.taxAside.totals.super).toBeGreaterThanOrEqual(12000);
		// Should be there: $250.50 from earlier years + this year's tax + super (kept in the account); only $1 is.
		expect(d.taxAside.check.counted.opening).toBe(25050);
		expect(d.taxAside.check.should).toBe(25050 + d.taxAside.totals.tax + d.taxAside.totals.super);
		expect(d.taxAside.check).toMatchObject({ state: 'short', actual: 100 });
	});
	it('money paid out of the tax account this year comes off what should be there; transfers, other accounts and last year don’t', async () => {
		const accounts = (await alice.from('money_accounts').select('id, job')).data!;
		const tax = accounts.find((a) => a.job === 'tax')!.id;
		const spending = accounts.find((a) => a.job === 'spending')!.id;
		const before = ((await moneyLoad(ev(alice, 'alice'))) as Loaded).taxAside.check.should;
		const fy = financialYear(today);
		const row = (account_id: string, amount_cents: number, description: string, extra = {}) => ({ account_id, posted_on: today, amount_cents, description, category: '', kind: 'normal', kind_by_hand: false, source: 'typed', dedupe_key: `r1:${description}`, ...extra });
		const ins = await alice.from('transactions').insert([
			row(tax, -5000, 'MADE UP ATO PAYMENT'),
			row(tax, -7000, 'MADE UP TRANSFER OUT', { kind: 'transfer', kind_by_hand: true }),
			row(spending, -9000, 'MADE UP GROCERIES'),
			row(tax, -3000, 'MADE UP LAST YEAR', { posted_on: `${fy}-06-30` })
		]);
		expect(ins.error).toBeNull();
		const d = (await moneyLoad(ev(alice, 'alice'))) as Loaded;
		expect(d.taxAside.paidOut.map((t) => t.description)).toEqual(['MADE UP ATO PAYMENT']);
		expect(d.taxAside.check.counted.paidOut).toBe(5000);
		expect(d.taxAside.check.should).toBe(before - 5000);
	});
});

describe('R-1: yours only (TEST database)', () => {
	it('Test Bob sees none of Test Alice’s payments, amounts or settings', async () => {
		const view = await loadSetAside(bob, today);
		expect(view.rows.filter((r) => r.invoice_id === invoiceId)).toEqual([]);
		expect(view.rows.some((r) => r.client.includes('Zebraquokka'))).toBe(false);
		expect(view.superPct).toBe(0);
		expect(await justPaidLine(bob, invoiceId, form({ id: invoiceId, amount: '400' }))).toBe('');
		const d = (await moneyLoad(ev(bob, 'bob'))) as Loaded;
		expect(d.taxAside.rows.some((r) => r.invoice_id === invoiceId)).toBe(false);
		expect(d.taxAside.check.counted.opening).toBe(0);
		const peek = await bob.from('money_settings').select('super_pct').eq('user_id', ids.alice);
		expect(peek.data ?? []).toEqual([]);
	});
});
