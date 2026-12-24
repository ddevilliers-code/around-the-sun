// Batch X-1 (Dave, 23 Dec 2026): Money's dashboard and cash. This file starts with the month
// sums (src/lib/money-month.ts): every rule is checked against a made-up month whose totals were
// added up by hand first. No real figures: the people here are made up.
import { describe, expect, it } from 'vitest';
import {
	allowanceWeek,
	amountAt,
	bestSpelling,
	billFor,
	boxFlag,
	boxWords,
	buildLedger,
	CASH_OUT_DAYS,
	CASH_OUT_MAX,
	cashExpected,
	cashOutOffers,
	cashRef,
	clockFor,
	comingUp,
	doubleKey,
	firstTimeChecks,
	lineRemainder,
	looksLikeCashOut,
	notCashKey,
	matchPayments,
	moneyIn,
	moneyInBetween,
	monthBounds,
	monthLabel,
	monthlyInOut,
	nearDoubles,
	noPayKey,
	occurrencesIn,
	overUnderRows,
	paceSeries,
	rowWords,
	sameKey,
	shareRows,
	shiftMonth,
	sideMonth,
	sideWords,
	spentIn,
	statusOf,
	statusWord,
	usualMonthIn,
	weeklyInOutSide,
	type MonthAccount,
	type MonthBill,
	type MonthLine,
	type MonthTx
} from '../src/lib/money-month.ts';
import { axisStep, boxNote, dayMonth, exactMoney, inWords, leftLine, monthShort, paceNote, perDayLeft, planCounted, planLine, usualMonths, wholeDollars } from '../src/lib/money-dash.ts';
import { monthJobs } from '../src/lib/money-plan.ts';
import { shortDate } from '../src/lib/days.ts';
import { findTransfers, type Tx } from '../src/lib/money.ts';
import { readFileSync } from 'node:fs';
import { PARTS, contrast } from '../src/lib/appearance.ts';
import { ACTIONS } from '../src/lib/server/safety/registry.ts';
import { MONEY_DOORS, OLD_TAB_HOME } from '../src/lib/money-screens.ts';
import { OVERVIEW_FOLDS_GONE, OVERVIEW_NOW, moneyScreenFiles, moneyScreens, workView } from './money-screens.ts';

const $ = (dollars: number) => Math.round(dollars * 100);
const TODAY = '2026-12-23'; // a Wednesday, day 23 of 31
// Dates in words are written by the app's own shortDate ("Thu 24 Dec"; the comma differs between machines).
const day = (d: string, year = 2026) => shortDate(d, year);
const DEC = '2026-12';

// ---- a made-up December ------------------------------------------------------------------------

const accounts: MonthAccount[] = [
	{ id: 'p-spend', area: 'personal', currency: 'AUD', parent_id: null, job: 'spending' },
	{ id: 'p-bills', area: 'personal', currency: 'AUD', parent_id: null, job: 'bills' },
	{ id: 'p-zar', area: 'personal', currency: 'ZAR', parent_id: 'p-spend', job: 'other' },
	{ id: 'b-main', area: 'business', currency: 'AUD', parent_id: null, job: 'business' },
	// A pocket takes its card's side, whatever its own says.
	{ id: 'b-pocket', area: 'personal', currency: 'AUD', parent_id: 'b-main', job: 'other' }
];

const bill = (id: string, name: string, match: string, account_id: string, frequency: MonthBill['frequency'], dollars: number, next_due: string | null, extra: Partial<MonthBill> = {}): MonthBill => ({
	id,
	name,
	match,
	account_id,
	frequency,
	amount_cents: $(dollars),
	next_due,
	active: true,
	budget_line_id: null,
	created_on: '2026-06-01',
	...extra
});
const bills: MonthBill[] = [
	bill('rent', 'Rent', 'ray white', 'p-bills', 'monthly', 400, '2026-12-01', { budget_line_id: 'l-rent' }),
	bill('net', 'Internet', 'aussie bb', 'p-bills', 'monthly', 79, '2027-01-08'), // its next-due date has already moved on
	bill('phone', 'Phone', 'telstra', 'p-bills', 'monthly', 45, '2026-12-01'),
	bill('gym', 'Gym', 'anytime fitness', 'p-spend', 'weekly', 20, '2026-12-03'), // a Thursday
	bill('netflix', 'Netflix', 'netflix', 'p-spend', 'monthly', 17, '2026-12-12', { budget_line_id: 'l-subs' }),
	bill('spotify', 'Spotify', 'spotify', 'p-spend', 'monthly', 20, '2026-12-27', { budget_line_id: 'l-subs' }),
	bill('domain', 'Domain name', 'namecheap', 'b-main', 'yearly', 30, '2026-12-15'),
	bill('xero', 'Xero', 'xero', 'b-main', 'monthly', 35, '2026-12-20'),
	bill('acct', 'Accountant', 'smith partners', 'b-main', 'monthly', 80, '2026-12-28'),
	bill('old', 'Old gym', 'fitness', 'p-spend', 'weekly', 25, '2026-12-03', { active: false })
];

const line = (id: string, area: MonthLine['area'], category: string, item: string, dollars: number, frequency: MonthLine['frequency'], extra: Partial<MonthLine> = {}): MonthLine => ({ id, area, flow: 'expense', category, item, amount_cents: $(dollars), frequency, next_due: null, ...extra });
const lines: MonthLine[] = [
	line('l-rent', 'personal', 'Rent', 'Rent', 400, 'monthly'), // linked to the Rent bill: nothing left over
	line('l-groc', 'personal', 'Groceries', 'Groceries', 100, 'weekly'), // $433.33 a month
	line('l-eat', 'personal', 'Eating out', 'Eating out', 50, 'fortnightly'), // $108.33 a month
	line('l-subs', 'personal', 'Subscriptions', 'Subscriptions', 120, 'monthly'), // $37 of bills linked: $83 left
	line('l-fuel', 'personal', 'Car', 'Fuel', 160, 'monthly'),
	line('l-rego', 'personal', 'car', 'Car rego', 850, 'yearly', { next_due: '2027-03-14' }), // same category, written differently
	line('l-ins', 'personal', 'Insurance', 'Contents insurance', 600, 'yearly'), // no date yet
	line('l-gift', 'personal', 'Gifts', 'Christmas presents', 300, 'once', { next_due: '2026-12-20' }),
	line('l-pay', 'personal', 'Pay', 'Wages', 3000, 'monthly', { flow: 'income' }),
	line('l-soft', 'business', 'Software', 'Software', 60, 'monthly'),
	line('l-ads', 'business', 'Advertising', 'Ads', 100, 'monthly')
];

const tx = (id: string, account_id: string, posted_on: string, dollars: number, description: string, category = '', extra: Partial<MonthTx> = {}): MonthTx => ({ id, account_id, posted_on, amount_cents: $(dollars), description, category, kind: 'normal', ...extra });
const txs: MonthTx[] = [
	// Personal, December
	tx('t-rent', 'p-bills', '2026-12-01', -400, 'RAY WHITE RENT 123', 'Rent'),
	tx('t-net', 'p-bills', '2026-12-08', -79, 'AUSSIE BB INTERNET', 'Utilities'),
	tx('t-phone', 'p-bills', '2026-11-28', -45, 'TELSTRA MOBILE'), // three days early for 1 December
	tx('t-gym1', 'p-spend', '2026-12-03', -20, 'ANYTIME FITNESS ADELAIDE', 'Health & Fitness'),
	tx('t-gym2', 'p-spend', '2026-12-10', -20, 'ANYTIME FITNESS ADELAIDE', 'Health & Fitness'),
	tx('t-gym3', 'p-spend', '2026-12-17', -20, 'ANYTIME FITNESS ADELAIDE', 'Health & Fitness'),
	tx('t-nflx', 'p-spend', '2026-12-12', -17, 'NETFLIX.COM', 'Subscriptions'),
	tx('t-woolies', 'p-spend', '2026-12-05', -60, 'WOOLWORTHS 1234', 'Split', { splits: [{ category: 'Groceries', amount_cents: $(-45) }, { category: 'Home', amount_cents: $(-15) }] }),
	tx('t-coles', 'p-spend', '2026-12-19', -150, 'COLES 55', 'groceries'),
	tx('t-cafe', 'p-spend', '2026-12-06', -20, 'CAFE BRIO', 'Eating out'),
	tx('t-pub', 'p-spend', '2026-12-20', -95, 'THE EXETER', 'Eating out'),
	tx('t-kmart', 'p-spend', '2026-12-09', -33, 'KMART', 'Home'),
	tx('t-myst', 'p-spend', '2026-12-21', -12, 'SQ *UNKNOWN'),
	tx('t-fuel', 'p-spend', '2026-12-14', -70, 'BP NORTH ADELAIDE', 'Car'),
	tx('t-gift', 'p-spend', '2026-12-18', -180, 'MYER', 'Gifts'),
	tx('t-save', 'p-spend', '2026-12-10', -500, 'TRANSFER TO SAVINGS', '', { kind: 'transfer' }), // a move with no other half found
	tx('t-zar', 'p-zar', '2026-12-11', -900, 'PICK N PAY', 'Groceries'), // another currency
	tx('t-refund', 'p-spend', '2026-12-16', 25, 'KMART REFUND', 'Home'),
	tx('t-clink', 'p-spend', '2026-12-09', 900, 'CENTRELINK', '', { income_type: 'social_security' }),
	tx('t-wage', 'p-spend', '2026-12-15', 250, 'EVENT SERVICES PAY', '', { income_type: 'employee' }),
	// Business, December
	tx('t-inv', 'b-main', '2026-12-04', 2200, 'ACME PTY LTD INV 12', '', { income_type: 'sole_trader' }),
	tx('t-domain', 'b-main', '2026-12-15', -32, 'NAMECHEAP.COM', 'Hosting'),
	tx('t-xero', 'b-main', '2026-12-20', -35, 'XERO AU', 'Software'),
	tx('t-figma', 'b-pocket', '2026-12-07', -45, 'FIGMA', 'Software'),
	tx('t-ads', 'b-main', '2026-12-13', -130, 'META ADS', 'Advertising'),
	// Paying yourself: both halves found.
	tx('t-draw-out', 'b-main', '2026-12-16', -1500, 'TRANSFER TO PERSONAL', '', { kind: 'transfer', transfer_pair: 't-draw-in' }),
	tx('t-draw-in', 'p-spend', '2026-12-16', 1500, 'FROM BUSINESS', '', { kind: 'transfer', transfer_pair: 't-draw-out' }),
	// Earlier months
	tx('t-nov-pay', 'p-spend', '2026-11-10', 800, 'CENTRELINK', '', { income_type: 'social_security' }),
	tx('t-nov-groc', 'p-spend', '2026-11-12', -300, 'COLES 55', 'Groceries'),
	tx('t-oct-pay', 'p-spend', '2026-10-10', 1000, 'CENTRELINK', '', { income_type: 'social_security' }),
	tx('t-sep', 'p-spend', '2026-09-20', -10, 'COLES 55', 'Groceries')
];

const ledger = buildLedger({ accounts, bills, txs });
const side = (s: 'personal' | 'business', month = DEC, today = TODAY) => sideMonth({ side: s, month, today, accounts, bills, lines, ledger });
const personal = side('personal');
const business = side('business');
const box = (s: typeof personal, id: 'bills' | 'everyday' | 'later') => s.boxes.find((b) => b.id === id)!;
const row = (s: typeof personal, label: string) => s.boxes.flatMap((b) => b.rows).find((r) => r.label === label)!;

describe('X-1 sums: months and repeating dates', () => {
	it('a month’s first and last day, and where today sits in it', () => {
		expect(monthBounds('2026-12')).toEqual({ from: '2026-12-01', to: '2026-12-31', days: 31 });
		expect(monthBounds('2028-02')).toEqual({ from: '2028-02-01', to: '2028-02-29', days: 29 }); // a leap year
		expect(shiftMonth('2026-12', 1)).toBe('2027-01');
		expect(shiftMonth('2026-01', -3)).toBe('2025-10');
		expect(monthLabel('2026-12')).toBe('December 2026');
		expect(clockFor('2026-12', TODAY)).toMatchObject({ day: 23, days: 31, finished: false });
		expect(clockFor('2026-11', TODAY)).toMatchObject({ day: 30, days: 30, finished: true });
		expect(clockFor('2027-01', TODAY)).toMatchObject({ day: 0, days: 31, finished: false });
	});
	it('works out dates backward as well as forward from one known date', () => {
		// The bill's "next due" is 8 January, but December's date is still found.
		expect(occurrencesIn('2027-01-08', 'monthly', '2026-12-01', '2026-12-31')).toEqual(['2026-12-08']);
		expect(occurrencesIn('2026-12-01', 'monthly', '2026-10-15', '2027-01-15')).toEqual(['2026-11-01', '2026-12-01', '2027-01-01']);
		// Thursdays in December 2026: five of them.
		expect(occurrencesIn('2026-12-03', 'weekly', '2026-12-01', '2026-12-31')).toEqual(['2026-12-03', '2026-12-10', '2026-12-17', '2026-12-24', '2026-12-31']);
		expect(occurrencesIn('2026-12-03', 'weekly', '2026-11-01', '2026-11-30')).toEqual(['2026-11-05', '2026-11-12', '2026-11-19', '2026-11-26']);
		expect(occurrencesIn('2026-12-03', 'fortnightly', '2026-11-01', '2026-12-31')).toEqual(['2026-11-05', '2026-11-19', '2026-12-03', '2026-12-17', '2026-12-31']);
		expect(occurrencesIn('2026-12-15', 'quarterly', '2026-09-01', '2026-09-30')).toEqual(['2026-09-15']);
		expect(occurrencesIn('2026-12-15', 'quarterly', '2026-10-01', '2026-10-31')).toEqual([]);
		expect(occurrencesIn('2027-03-14', 'yearly', '2026-03-01', '2026-03-31')).toEqual(['2026-03-14']);
		expect(occurrencesIn('2027-03-14', 'yearly', '2026-12-01', '2026-12-31')).toEqual([]);
		expect(occurrencesIn('2026-12-01', 'monthly', '2026-12-31', '2026-12-01')).toEqual([]);
	});
	it('"the 31st" is the last day of a shorter month', () => {
		expect(occurrencesIn('2026-01-31', 'monthly', '2026-02-01', '2026-02-28')).toEqual(['2026-02-28']);
		expect(occurrencesIn('2026-01-31', 'monthly', '2026-04-01', '2026-05-31')).toEqual(['2026-04-30', '2026-05-31']);
	});
	it('an amount at one frequency as an amount at another', () => {
		expect(amountAt($(37), 'monthly', 'quarterly')).toBe($(111));
		expect(amountAt($(300), 'quarterly', 'monthly')).toBe($(100));
		expect(amountAt($(20), 'weekly', 'monthly')).toBe(8667); // 20 × 52 ÷ 12 = 86.67
	});
});

describe('X-1 sums: which bill a payment is for, and which due date', () => {
	it('the longest statement words win, then the closest amount; switched-off bills, money in and transfers never match', () => {
		const pick = [bill('a', 'Netflix', 'netflix', 'p-spend', 'monthly', 17, null), bill('b', 'Netflix Premium', 'netflix premium', 'p-spend', 'monthly', 23, null)];
		expect(billFor(tx('x', 'p-spend', '2026-12-12', -23, 'NETFLIX PREMIUM 4K'), pick)?.id).toBe('b');
		expect(billFor(tx('x', 'p-spend', '2026-12-12', -17, 'NETFLIX.COM'), pick)?.id).toBe('a');
		const same = [bill('gas', 'Gas', 'origin', 'p-bills', 'quarterly', 80, null), bill('power', 'Power', 'origin', 'p-bills', 'quarterly', 210, null)];
		expect(billFor(tx('x', 'p-bills', '2026-12-12', -205, 'ORIGIN ENERGY'), same)?.id).toBe('power');
		expect(billFor(tx('x', 'p-bills', '2026-12-12', -85, 'ORIGIN ENERGY'), same)?.id).toBe('gas');
		expect(billFor(tx('x', 'p-spend', '2026-12-03', -25, 'ANYTIME FITNESS'), bills)?.id).toBe('gym'); // not the switched-off "Old gym"
		expect(billFor(tx('x', 'p-spend', '2026-12-03', -25, 'F45 FITNESS'), bills)).toBeNull();
		expect(billFor(tx('x', 'p-spend', '2026-12-12', 17, 'NETFLIX.COM REFUND'), pick)).toBeNull();
		expect(billFor(tx('x', 'p-spend', '2026-12-12', -17, 'NETFLIX.COM', '', { kind: 'transfer' }), pick)).toBeNull();
	});
	it('each payment goes to its nearest due date, a few days early or up to 45 days late', () => {
		const b = { frequency: 'monthly' as const, next_due: '2026-12-01' };
		const m = matchPayments(b, [{ id: 'a', posted_on: '2026-10-30' }, { id: 'b', posted_on: '2026-11-28' }, { id: 'c', posted_on: '2026-12-30' }]);
		expect([...m]).toEqual([['a', '2026-11-01'], ['b', '2026-12-01'], ['c', '2027-01-01']]);
		expect(matchPayments(b, [{ id: 'late', posted_on: '2026-12-20' }]).get('late')).toBe('2026-12-01');
	});
	it('each due date is used once: a second payment in the same month is an extra, counted when it was paid', () => {
		const m = matchPayments({ frequency: 'monthly', next_due: '2026-12-01' }, [{ id: 'nov', posted_on: '2026-11-01' }, { id: 'dec', posted_on: '2026-12-01' }, { id: 'again', posted_on: '2026-12-02' }]);
		expect([...m]).toEqual([['nov', '2026-11-01'], ['dec', '2026-12-01'], ['again', null]]);
		expect([...matchPayments({ frequency: 'monthly', next_due: null }, [{ id: 'x', posted_on: '2026-12-02' }])]).toEqual([['x', null]]);
	});
});

describe('X-1 sums: every dollar out is counted once', () => {
	it('a payment that matches a bill counts under the bill and nowhere else; a split counts by its parts', () => {
		const of = (id: string) => ledger.entries.filter((e) => e.txId === id);
		expect(of('t-rent')).toEqual([{ txId: 't-rent', side: 'personal', month: DEC, on: '2026-12-01', cents: $(400), billId: 'rent', due: '2026-12-01', category: 'Rent' }]);
		expect(of('t-woolies').map((e) => [e.category, e.cents, e.billId])).toEqual([['Groceries', $(45), null], ['Home', $(15), null]]);
		// Each transaction appears once (a split once per part), and the whole ledger is the money out.
		const perTx = new Map<string, number>();
		for (const e of ledger.entries) perTx.set(e.txId, (perTx.get(e.txId) ?? 0) + e.cents);
		for (const t of txs) {
			const counts = t.amount_cents < 0 && t.kind !== 'transfer' && t.account_id !== 'p-zar';
			expect(perTx.get(t.id) ?? 0, t.id).toBe(counts ? -t.amount_cents : 0);
		}
	});
	it('transfers between your own accounts and other currencies are left out', () => {
		expect(ledger.entries.some((e) => ['t-save', 't-zar', 't-draw-out', 't-draw-in'].includes(e.txId))).toBe(false);
	});
	it('a bill paid three days early at the end of a month counts in the month it was due', () => {
		expect(ledger.entries.find((e) => e.txId === 't-phone')).toMatchObject({ month: DEC, due: '2026-12-01', on: '2026-11-28' });
		expect(spentIn(ledger, 'personal', '2026-11')).toBe($(300)); // November: the groceries only
		// ... and a payment on 30 December for 1 January counts in January.
		const l = buildLedger({ accounts, bills, txs: [tx('a', 'p-bills', '2026-12-01', -45, 'TELSTRA'), tx('b', 'p-bills', '2026-12-30', -45, 'TELSTRA')] });
		expect(l.entries.map((e) => [e.txId, e.month])).toEqual([['a', '2026-12'], ['b', '2027-01']]);
	});
	it('a pocket’s spending is on its card’s side; a bill’s payment is on the bill’s side', () => {
		expect(ledger.entries.find((e) => e.txId === 't-figma')?.side).toBe('business');
		// A business bill paid from a personal card still counts as a business cost.
		const l = buildLedger({ accounts, bills, txs: [tx('x', 'p-spend', '2026-12-20', -35, 'XERO AU')] });
		expect(l.entries[0]).toMatchObject({ side: 'business', billId: 'xero' });
	});
	it('the two sides’ totals are everything in the ledger for the month', () => {
		expect(personal.spent).toBe($(1221));
		expect(business.spent).toBe($(242));
		expect(spentIn(ledger, 'personal', DEC)).toBe(personal.spent);
		expect(spentIn(ledger, 'business', DEC)).toBe(business.spent);
		expect(ledger.entries.filter((e) => e.month === DEC).reduce((a, e) => a + e.cents, 0)).toBe($(1221) + $(242));
	});
});

describe('X-1 sums: the three boxes', () => {
	it('Bills: what falls due this month against the payments found, in date order', () => {
		const b = box(personal, 'bills');
		expect(b.rows.map((r) => [r.label, r.spent, r.limit])).toEqual([
			['Phone', $(45), $(45)],
			['Rent', $(400), $(400)],
			['Gym', $(60), $(100)],
			['Internet', $(79), $(79)],
			['Netflix', $(17), $(17)],
			['Spotify', 0, $(20)]
		]);
		expect([b.spent, b.limit, b.status]).toEqual([$(601), $(661), 'ok']);
	});
	it('a bill whose next-due date has moved on still shows this month’s payment', () => {
		expect(row(personal, 'Internet').dues).toEqual([{ due: '2026-12-08', paid: { cents: $(79), on: '2026-12-08' }, late: false }]);
	});
	it('a weekly bill in a five-week month: five due dates, three paid so far', () => {
		const gym = row(personal, 'Gym');
		expect(gym.dues?.map((d) => [d.due, !!d.paid])).toEqual([['2026-12-03', true], ['2026-12-10', true], ['2026-12-17', true], ['2026-12-24', false], ['2026-12-31', false]]);
		expect(rowWords(gym, 2026)).toBe(`3 of 5 paid · next due ${day('2026-12-24')}`);
	});
	it('Everyday: each category’s lines as a monthly amount; a line linked to bills keeps only what is left over', () => {
		const e = box(personal, 'everyday');
		expect(e.rows.map((r) => [r.label, r.kind, r.spent, r.limit])).toEqual([
			['Groceries', 'category', $(195), 43333],
			['Car', 'category', $(70), $(160)],
			['Eating out', 'category', $(115), 10833],
			['Subscriptions', 'category', 0, $(83)],
			['Home', 'unbudgeted', $(48), 0],
			['To sort', 'tosort', $(12), 0]
		]);
		expect(lineRemainder(lines.find((l) => l.id === 'l-subs')!, bills)).toBe($(83)); // $120 less Netflix $17 and Spotify $20
		expect(lineRemainder(lines.find((l) => l.id === 'l-rent')!, bills)).toBe(0);
		expect(personal.boxes.flatMap((b) => b.rows).some((r) => r.label === 'Rent' && r.kind === 'category')).toBe(false); // counted once, as the bill
		expect([e.spent, e.limit]).toEqual([$(440), 78466]);
	});
	it('nothing hidden: spending with no limit and unsorted spending show with no colour and still count', () => {
		const e = box(personal, 'everyday');
		expect(row(personal, 'Home')).toMatchObject({ status: 'none', limit: 0, spent: $(48) });
		expect(rowWords(row(personal, 'Home'), 2026)).toBe('Not in your budget');
		expect(rowWords(row(personal, 'To sort'), 2026)).toBe('Not sorted yet');
		expect(e.spent).toBe($(195) + $(70) + $(115) + $(48) + $(12));
	});
	it('a category lives in one box; a later cost raises its limit only in the month it falls due', () => {
		// "Car" has a monthly line (Fuel) and a yearly one (Car rego, due 14 March 2027).
		expect(personal.boxes.filter((b) => b.rows.some((r) => r.label === 'Car')).map((b) => b.id)).toEqual(['everyday']);
		expect(row(personal, 'Car').limit).toBe($(160));
		const march = side('personal', '2027-03', '2027-03-20');
		expect(march.boxes.filter((b) => b.rows.some((r) => r.label === 'Car')).map((b) => b.id)).toEqual(['everyday']);
		expect(row(march, 'Car')).toMatchObject({ limit: $(160) + $(850), lumps: [{ item: 'Car rego', cents: $(850), due: '2027-03-14' }] });
		expect(rowWords(row(march, 'Car'), 2027)).toBe(`$1,010.00 left · includes Car rego ($850.00, due ${day('2027-03-14', 2027)})`);
	});
	it('Now and then: a one-off or yearly cost counts in the month it is due, and in no other', () => {
		const l = box(personal, 'later');
		expect(l.rows.map((r) => [r.label, r.spent, r.limit, r.status])).toEqual([['Gifts', $(180), $(300), 'ok']]);
		expect(rowWords(l.rows[0], 2026)).toBe(`$120.00 left · includes Christmas presents ($300.00, due ${day('2026-12-20')})`);
		expect(box(side('personal', '2026-11', TODAY), 'later').rows).toEqual([]);
		// A yearly bill: in Now and then in its month, and a touch over what was entered.
		expect(box(business, 'later').rows.map((r) => [r.label, r.spent, r.limit, r.status])).toEqual([['Domain name', $(32), $(30), 'over']]);
		expect(rowWords(box(business, 'later').rows[0], 2026)).toBe(`Paid ${day('2026-12-15')} · $2.00 more than you entered`);
	});
	it('a cost with no date yet sits in no month’s limit', () => {
		for (const m of ['2026-11', '2026-12', '2027-01', '2027-06']) expect(side('personal', m, TODAY).boxes.flatMap((b) => b.rows).some((r) => r.label === 'Insurance'), m).toBe(false);
	});
	it('a date from before a bill was added counts only if its payment was found', () => {
		const added = bill('new', 'Storage', 'kennards', 'p-bills', 'monthly', 60, '2027-01-05', { created_on: '2026-12-10' });
		const without = sideMonth({ side: 'personal', month: DEC, today: TODAY, accounts, bills: [added], lines: [], ledger: buildLedger({ accounts, bills: [added], txs: [] }) });
		expect(without.boxes.flatMap((b) => b.rows)).toEqual([]);
		const paidTx = [tx('k', 'p-bills', '2026-12-05', -60, 'KENNARDS STORAGE')];
		const withPay = sideMonth({ side: 'personal', month: DEC, today: TODAY, accounts, bills: [added], lines: [], ledger: buildLedger({ accounts, bills: [added], txs: paidTx }) });
		expect(withPay.boxes[0].rows.map((r) => [r.label, r.spent, r.limit])).toEqual([['Storage', $(60), $(60)]]);
	});
	it('a bill with no due date: its usual month’s worth is the limit, and it says no date is set', () => {
		const nodate = [bill('w', 'Cleaner', 'sparkle', 'p-bills', 'weekly', 30, null), bill('m', 'Storage', 'kennards', 'p-bills', 'monthly', 60, null), bill('y', 'Rego', 'service sa', 'p-bills', 'yearly', 850, null)];
		const l = buildLedger({ accounts, bills: nodate, txs: [tx('k', 'p-bills', '2026-12-05', -60, 'KENNARDS STORAGE')] });
		const s = sideMonth({ side: 'personal', month: DEC, today: TODAY, accounts, bills: nodate, lines: [], ledger: l });
		expect(s.boxes.flatMap((b) => b.rows).map((r) => [r.label, r.spent, r.limit, rowWords(r, 2026)])).toEqual([
			['Cleaner', 0, $(130), 'No due date set'], // 30 × 52 ÷ 12
			['Storage', $(60), $(60), 'Paid this month · no due date set']
		]);
	});
	it('a bill not seen a few days after its date says so', () => {
		const jan = side('business', DEC, '2027-01-10'); // looking back at December from January
		expect(row(jan, 'Accountant').dues).toEqual([{ due: '2026-12-28', paid: null, late: true }]);
		expect(rowWords(row(jan, 'Accountant'), 2027)).toBe(`Not seen yet (was due ${day('2026-12-28', 2027)})`);
		expect(day('2026-12-28', 2027)).toContain('2026'); // another year is always named
		expect(rowWords(row(business, 'Accountant'), 2026)).toBe(`Due ${day('2026-12-28')}`);
	});
});

describe('X-1 sums: green, orange, red', () => {
	const mid = { day: 28, days: 30, finished: false };
	it('89% used is green, 90% is orange', () => {
		expect(statusOf({ spent: 8900, limit: 10000, clock: mid })).toMatchObject({ status: 'ok', reason: 'ok' });
		expect(statusOf({ spent: 9000, limit: 10000, clock: mid })).toMatchObject({ status: 'warn', reason: 'close' });
		expect(statusOf({ spent: 10000, limit: 10000, clock: mid })).toMatchObject({ status: 'warn', reason: 'close' });
	});
	it('more spent than the limit is red', () => {
		expect(statusOf({ spent: 10001, limit: 10000, clock: mid })).toMatchObject({ status: 'over', reason: 'over' });
	});
	it('heading over only counts from day 8, and only when on course for more than 5% over', () => {
		// $30 of $100 gone: at that rate a 30-day month ends on $128.57 (day 7) or $112.50 (day 8).
		expect(statusOf({ spent: 3000, limit: 10000, clock: { day: 7, days: 30, finished: false } })).toMatchObject({ status: 'ok' });
		expect(statusOf({ spent: 3000, limit: 10000, clock: { day: 8, days: 30, finished: false } })).toEqual({ status: 'warn', reason: 'pace', projected: 11250 });
		// Day 10 of 30: $35.00 is on course for exactly $105.00 (5% over: still green); one cent more is orange.
		expect(statusOf({ spent: 3500, limit: 10000, clock: { day: 10, days: 30, finished: false } })).toMatchObject({ status: 'ok' });
		expect(statusOf({ spent: 3501, limit: 10000, clock: { day: 10, days: 30, finished: false } })).toMatchObject({ status: 'warn', reason: 'pace' });
	});
	it('a fixed bill never goes orange: it is fine, or it came in higher than you entered', () => {
		expect(statusOf({ spent: 9500, limit: 10000, fixed: true, clock: { day: 10, days: 30, finished: false } })).toMatchObject({ status: 'ok' });
		expect(statusOf({ spent: 10000, limit: 10000, fixed: true, clock: mid })).toMatchObject({ status: 'ok' });
		expect(statusOf({ spent: 10500, limit: 10000, fixed: true, clock: mid })).toMatchObject({ status: 'over' });
	});
	it('a finished month is only ever green or red', () => {
		const done = { day: 30, days: 30, finished: true };
		expect(statusOf({ spent: 9500, limit: 10000, clock: done })).toMatchObject({ status: 'ok' });
		expect(statusOf({ spent: 10000, limit: 10000, clock: done })).toMatchObject({ status: 'ok' });
		expect(statusOf({ spent: 10001, limit: 10000, clock: done })).toMatchObject({ status: 'over' });
	});
	it('no limit means no colour', () => {
		expect(statusOf({ spent: 5000, limit: 0, clock: mid })).toEqual({ status: 'none', reason: 'none', projected: null });
	});
	it('colour is never the only signal: every state has its own word', () => {
		expect([statusWord({ status: 'ok', reason: 'ok' }), statusWord({ status: 'warn', reason: 'pace' }), statusWord({ status: 'warn', reason: 'close' }), statusWord({ status: 'over', reason: 'over' }), statusWord({ status: 'none', reason: 'none' })]).toEqual(['On track', 'Heading over', 'Close', 'Over', 'No limit']);
	});
});

describe('X-1 sums: a side’s colour comes from its total and its boxes', () => {
	const one = (today: string, spent: number, limit = 100) =>
		sideMonth({ side: 'personal', month: DEC, today, accounts, bills: [], lines: [line('f', 'personal', 'Food', 'Food', limit, 'monthly')], ledger: buildLedger({ accounts, bills: [], txs: [tx('a', 'p-spend', '2026-12-02', -spent, 'SHOP', 'Food')] }) });
	it('a category over inside a box that is still under is only a flag on that box', () => {
		expect(row(personal, 'Eating out')).toMatchObject({ status: 'over', spent: $(115), limit: 10833 });
		expect(rowWords(row(personal, 'Eating out'), 2026)).toBe('Over by $6.67');
		expect(box(personal, 'everyday')).toMatchObject({ status: 'ok', over: 1, close: 0, pace: 0 });
		expect(boxFlag(box(personal, 'everyday'))).toBe('1 over');
		expect([personal.spent, personal.limit, personal.status, sideWords(personal)]).toEqual([$(1221), 174566, 'ok', 'On track']);
	});
	it('orange when a box is over while the total is still under', () => {
		expect(box(business, 'everyday')).toMatchObject({ spent: $(175), limit: $(160), status: 'over' });
		expect(boxWords(box(business, 'everyday'))).toBe('Over by $15.00');
		expect([business.spent, business.limit]).toEqual([$(242), $(305)]);
		expect([business.status, business.reason, business.where, sideWords(business)]).toEqual(['warn', 'box-over', 'everyday', 'Over in Everyday']);
	});
	it('red when the total is over', () => {
		const s = one(TODAY, 150);
		expect([s.status, sideWords(s)]).toEqual(['over', 'Over by $50.00']);
	});
	it('orange when a box is close to its limit, or heading over it', () => {
		const close = one(TODAY, 92);
		expect([close.status, close.reason, sideWords(close), boxWords(box(close, 'everyday'))]).toEqual(['warn', 'box-close', 'Close to the limit in Everyday', '$8.00 left · close to the limit']);
		const pace = one('2026-12-10', 40); // day 10 of 31: on course for $124.00
		expect([pace.status, pace.reason, sideWords(pace)]).toEqual(['warn', 'box-pace', 'Heading over in Everyday']);
		expect(boxWords(box(pace, 'everyday'))).toBe('$60.00 left · heading for about $124.00 at this rate (estimate)');
		expect(sideWords(one('2026-12-07', 40))).toBe('On track'); // the same spending on day 7: too early to say
	});
	it('a finished month is green or red, and says which box went over', () => {
		const jan = side('business', DEC, '2027-01-10');
		expect([jan.status, sideWords(jan)]).toEqual(['ok', 'Finished under · Everyday went over']);
		expect(sideWords(side('personal', '2026-11', TODAY))).toBe('Finished under');
	});
	it('a side with no limits shows its spending, with no colour', () => {
		// No bills and no budget lines at all: every payment is plain spending under its category.
		const bare = buildLedger({ accounts, bills: [], txs });
		const s = sideMonth({ side: 'personal', month: DEC, today: TODAY, accounts, bills: [], lines: [], ledger: bare });
		expect([s.status, s.limit, sideWords(s)]).toEqual(['none', 0, 'No budget on this side yet']);
		expect(s.spent).toBe($(1176)); // December's $1,221 less the phone payment, which with no bill counts when it was paid (28 November)
		expect(s.spent).toBe(spentIn(bare, 'personal', DEC));
		expect(box(s, 'everyday').rows.every((r) => r.status === 'none')).toBe(true);
		expect(boxWords(box(s, 'everyday'))).toBe('No limit this month');
	});
});

describe('X-1 sums: ways to look at the month', () => {
	it('Over or under: every row with a limit, the ones that need a look first', () => {
		expect(overUnderRows(personal).map((r) => r.label)).toEqual(['Eating out', 'Internet', 'Netflix', 'Phone', 'Rent', 'Gifts', 'Gym', 'Groceries', 'Car', 'Spotify', 'Subscriptions']);
		expect(overUnderRows(business).map((r) => [r.label, r.status])).toEqual([['Advertising', 'over'], ['Domain name', 'over'], ['Xero', 'ok'], ['Software', 'ok'], ['Accountant', 'ok']]);
	});
	it('Where it went: biggest first, bills included, and it adds up to the side’s spent figure', () => {
		const s = shareRows({ side: 'personal', month: DEC, ledger, bills });
		expect(s.rows).toEqual([
			{ label: 'Rent', cents: $(400) },
			{ label: 'Groceries', cents: $(195) },
			{ label: 'Gifts', cents: $(180) },
			{ label: 'Eating out', cents: $(115) },
			{ label: 'Utilities', cents: $(79) },
			{ label: 'Car', cents: $(70) },
			{ label: 'Everything else (5)', cents: $(182), rest: 5 }
		]);
		expect(s.total).toBe(personal.spent);
		expect(s.rows.reduce((a, r) => a + r.cents, 0)).toBe(personal.spent);
		// A bill payment with no category goes under the bill's name (Phone), never "To sort".
		expect(shareRows({ side: 'personal', month: DEC, ledger, bills, top: 20 }).rows.map((r) => r.label)).toEqual(['Rent', 'Groceries', 'Gifts', 'Eating out', 'Utilities', 'Car', 'Health & Fitness', 'Home', 'Phone', 'Subscriptions', 'To sort']);
		expect(shareRows({ side: 'business', month: DEC, ledger, bills }).total).toBe(business.spent);
	});
	it('a category typed two ways gets one name, whatever order the rows load in', () => {
		// "Groceries" ($45 of a split) and "groceries" ($150): the capital wins, not whichever came first.
		const backwards = buildLedger({ accounts, bills, txs: [...txs].reverse() });
		expect(shareRows({ side: 'personal', month: DEC, ledger: backwards, bills }).rows).toEqual(shareRows({ side: 'personal', month: DEC, ledger, bills }).rows);
		expect(bestSpelling(new Map([['groceries', 15000], ['Groceries', 4500]]))).toBe('Groceries');
		expect(bestSpelling(new Map([['eating out', 100], ['takeaway', 100]]))).toBe('eating out'); // no capital anywhere: most money, then A to Z
		expect(bestSpelling(new Map([['Home', 100], ['HOME', 900]]))).toBe('HOME'); // both capitals: the one carrying more
		// The same goes for a row with no limit in the Everyday box.
		const flipped = sideMonth({ side: 'personal', month: DEC, today: TODAY, accounts, bills, lines: lines.filter((l) => l.id !== 'l-groc'), ledger: backwards });
		expect(flipped.boxes.flatMap((x) => x.rows).filter((r) => r.kind === 'unbudgeted').map((r) => r.label)).toContain('Groceries');
	});
	it('Pace: everyday spending only, day by day, ending on the Everyday box’s spent figure', () => {
		const p = paceSeries(personal, ledger);
		expect(p.limit).toBe(78466);
		expect(p.points).toHaveLength(31);
		const at = (day: number) => p.points[day - 1];
		expect([at(4).spent, at(5).spent, at(6).spent, at(9).spent, at(14).spent, at(19).spent, at(20).spent, at(21).spent, at(23).spent]).toEqual([0, $(60), $(80), $(113), $(183), $(333), $(428), $(440), $(440)]);
		expect(at(23).spent).toBe(box(personal, 'everyday').spent);
		expect(at(24).spent).toBeNull(); // days still to come
		expect(at(31).even).toBe(78466);
		expect(at(23).even).toBe(58217); // 784.66 × 23 ÷ 31
		// Rent, the gym and the Christmas presents are not in it.
		expect(at(1).spent).toBe(0);
		expect(at(18).spent).toBe($(183));
	});
	it('In and out by month: out is each month’s spent figure, in is what landed', () => {
		expect(monthlyInOut({ side: 'personal', month: DEC, accounts, txs, ledger })).toEqual([
			{ month: '2026-07', inCents: 0, outCents: 0 },
			{ month: '2026-08', inCents: 0, outCents: 0 },
			{ month: '2026-09', inCents: 0, outCents: $(10) },
			{ month: '2026-10', inCents: $(1000), outCents: 0 },
			{ month: '2026-11', inCents: $(800), outCents: $(300) },
			{ month: '2026-12', inCents: $(2675), outCents: $(1221) }
		]);
	});
});

describe('X-1 sums: money in, and paying yourself', () => {
	it('money in is what has landed, by kind; a refund is money in and does not lower a category', () => {
		const p = moneyIn({ side: 'personal', month: DEC, accounts, txs });
		expect(p.landed).toBe($(1175));
		expect(p.payments).toBe(3);
		expect(p.byType).toEqual([
			{ type: 'social_security', cents: $(900), payments: 1 },
			{ type: 'employee', cents: $(250), payments: 1 },
			{ type: 'untagged', cents: $(25), payments: 1 }
		]);
		expect(row(personal, 'Home').spent).toBe($(48)); // the $25 refund did not lower it
	});
	it('a move from the business to personal is "from your business" on one side and "paid yourself" on the other, never a cost', () => {
		const p = moneyIn({ side: 'personal', month: DEC, accounts, txs });
		const b = moneyIn({ side: 'business', month: DEC, accounts, txs });
		expect([p.fromOtherSide, p.toOtherSide, p.total]).toEqual([$(1500), 0, $(2675)]);
		expect([b.landed, b.fromOtherSide, b.toOtherSide, b.total]).toEqual([$(2200), 0, $(1500), $(2200)]);
		expect(business.spent).toBe($(242)); // the $1,500 is not in it
	});
	it('a move the app found only one half of is not guessed at', () => {
		const p = moneyIn({ side: 'personal', month: DEC, accounts, txs: txs.filter((t) => t.id !== 't-draw-out') });
		expect(p.fromOtherSide).toBe(0);
		expect(moneyIn({ side: 'personal', month: DEC, accounts, txs }).toOtherSide).toBe(0); // the move to savings stayed on the personal side
	});
	it('a usual month: the average of the full months before this one that the app has (up to three)', () => {
		// The first personal transaction is on 20 September, so September is not a full month.
		expect(usualMonthIn({ side: 'personal', month: DEC, accounts, txs })).toEqual({ cents: $(900), months: ['2026-10', '2026-11'] });
		expect(usualMonthIn({ side: 'business', month: DEC, accounts, txs })).toBeNull(); // nothing before December
		expect(usualMonthIn({ side: 'personal', month: '2026-09', accounts, txs })).toBeNull();
	});
});

describe('X-1 sums: coming up', () => {
	it('the next 14 days: bills not yet paid and dated costs, soonest first, and a payday with no amount', () => {
		expect(comingUp({ today: TODAY, accounts, bills, lines, ledger, payday: '2026-12-30' })).toEqual([
			{ on: '2026-12-24', label: 'Gym', cents: $(20), kind: 'bill', side: 'personal' },
			{ on: '2026-12-27', label: 'Spotify', cents: $(20), kind: 'bill', side: 'personal' },
			{ on: '2026-12-28', label: 'Accountant', cents: $(80), kind: 'bill', side: 'business' },
			{ on: '2026-12-30', label: 'Payday', cents: null, kind: 'payday', side: null },
			{ on: '2026-12-31', label: 'Gym', cents: $(20), kind: 'bill', side: 'personal' },
			{ on: '2027-01-01', label: 'Phone', cents: $(45), kind: 'bill', side: 'personal' },
			{ on: '2027-01-01', label: 'Rent', cents: $(400), kind: 'bill', side: 'personal' }
		]);
	});
	it('a bill already paid early is not listed again; a dated later cost is', () => {
		const early = buildLedger({ accounts, bills, txs: [...txs, tx('early', 'p-spend', '2026-12-22', -20, 'SPOTIFY AB')] });
		const up = comingUp({ today: TODAY, accounts, bills, lines, ledger: early, payday: null });
		expect(up.some((u) => u.label === 'Spotify')).toBe(false);
		expect(up.some((u) => u.kind === 'payday')).toBe(false);
		expect(comingUp({ today: '2027-03-05', accounts, bills: [], lines, ledger, payday: null })).toEqual([{ on: '2027-03-14', label: 'Car rego', cents: $(850), kind: 'cost', side: 'personal' }]);
	});
});

describe('X-1 sums: cash', () => {
	const cashRows = [
		{ account_id: 'cash', posted_on: '2026-12-20', amount_cents: $(-30) }, // the day of the count: already gone when counted
		{ account_id: 'cash', posted_on: '2026-12-21', amount_cents: $(-25) },
		{ account_id: 'cash', posted_on: '2026-12-22', amount_cents: $(-20) },
		{ account_id: 'cash', posted_on: '2026-12-22', amount_cents: $(100) }, // cash out of an ATM, moved in
		{ account_id: 'p-spend', posted_on: '2026-12-22', amount_cents: $(-999) } // another account
	];
	it('what should be in your hand: the last count, plus and minus cash rows dated after that day', () => {
		expect(cashExpected({ accountId: 'cash', countedCents: $(180), countedOn: '2026-12-20', txs: cashRows })).toEqual({ counted: $(180), countedOn: '2026-12-20', since: $(55), expected: $(235) });
	});
	it('the gap is what you count against that figure; never counted means no figure', () => {
		const e = cashExpected({ accountId: 'cash', countedCents: $(180), countedOn: '2026-12-20', txs: cashRows })!;
		expect($(215) - e.expected).toBe($(-20)); // $20 less in your hand than the app thought
		expect(cashExpected({ accountId: 'cash', countedCents: null, countedOn: null, txs: cashRows })).toBeNull();
	});
});

describe('X-1 sums: the first-time check and near-double names', () => {
	it('budget lines that look like a bill you already have (same name, or same amount and how often)', () => {
		const more = [...lines, line('l-net', 'personal', 'Utilities', 'Internet', 85, 'monthly'), line('l-mob', 'personal', 'Phone', 'Mobile plan', 45, 'monthly'), line('l-biz', 'business', 'Phone', 'Mobile plan', 45, 'monthly')];
		const f = firstTimeChecks({ today: TODAY, accounts, bills, lines: more, ledger, historyDays: 95 });
		expect(f.looksLikeBills.map((x) => [x.item, x.billName])).toEqual([['Internet', 'Internet'], ['Mobile plan', 'Phone']]); // not the business line: the Phone bill is personal
		// Lines already linked (Rent, Subscriptions) and one-off costs are not suggested.
		expect(firstTimeChecks({ today: TODAY, accounts, bills, lines, ledger, historyDays: 95 }).looksLikeBills).toEqual([]);
	});
	it('later costs with no date, and bills the app cannot match to payments', () => {
		const f = firstTimeChecks({ today: TODAY, accounts, bills: [...bills, bill('nw', 'Water', '', 'p-bills', 'quarterly', 190, null)], lines, ledger, historyDays: 95 });
		expect(f.undated).toEqual([
			{ kind: 'line', id: 'l-ins', label: 'Contents insurance', cents: $(600), frequency: 'yearly' },
			{ kind: 'bill', id: 'nw', label: 'Water', cents: $(190), frequency: 'quarterly' }
		]);
		expect(f.unmatched).toEqual([
			{ billId: 'spotify', name: 'Spotify', why: 'nopayments' },
			{ billId: 'acct', name: 'Accountant', why: 'nopayments' },
			{ billId: 'nw', name: 'Water', why: 'nowords' }
		]);
		expect(f.count).toBe(5);
	});
	it('"no payment found" waits until the app has two months of transactions and the bill is not brand new', () => {
		expect(firstTimeChecks({ today: TODAY, accounts, bills, lines, ledger, historyDays: 40 }).unmatched).toEqual([]);
		const fresh = bills.map((b) => (b.id === 'spotify' ? { ...b, created_on: '2026-12-15' } : b));
		expect(firstTimeChecks({ today: TODAY, accounts, bills: fresh, lines, ledger, historyDays: 95 }).unmatched.map((u) => u.name)).toEqual(['Accountant']);
	});
	it('near-double category names: Dave’s own list is found, and a sub-category is not called a double', () => {
		const names = ['Bank Fees', 'Banking & Fees', 'Bank/Card Fees', 'Software', 'Software & SaaS', 'Cloud & Software', 'Hosting', 'Hosting & Domains', 'Vehicle', 'Vehicle Expenses', 'Transport', 'Fitness', 'Health & Fitness', 'Other', 'Miscellaneous', 'Groceries', 'Rent', 'Subscriptions', 'Subscriptions AI tools'];
		const found = nearDoubles(names).map((p) => [...p].sort().join(' ~ ')).sort();
		expect(found).toEqual(
			[
				'Bank Fees ~ Bank/Card Fees',
				'Bank Fees ~ Banking & Fees',
				'Bank/Card Fees ~ Banking & Fees',
				'Cloud & Software ~ Software',
				'Software ~ Software & SaaS',
				'Hosting ~ Hosting & Domains',
				'Vehicle ~ Vehicle Expenses',
				'Transport ~ Vehicle',
				'Transport ~ Vehicle Expenses',
				'Fitness ~ Health & Fitness',
				'Miscellaneous ~ Other'
			].sort()
		);
		expect(nearDoubles(['Groceries', 'Grocery'])).toEqual([['Groceries', 'Grocery']]);
		expect(nearDoubles(['Rent', 'Car', 'Gifts'])).toEqual([]);
	});
});

describe('X-1 sums: the last eight weeks', () => {
	// 23 December 2026 is a Wednesday, so the weeks start on Mondays 2 November to 21 December.
	it('money in and out, week by week, by the day it landed or was paid', () => {
		expect(weeklyInOutSide({ side: 'personal', today: TODAY, accounts, txs, ledger })).toEqual([
			{ from: '2026-11-02', inCents: 0, outCents: 0 },
			{ from: '2026-11-09', inCents: $(800), outCents: $(300) },
			{ from: '2026-11-16', inCents: 0, outCents: 0 },
			{ from: '2026-11-23', inCents: 0, outCents: $(45) }, // the phone bill, on the day it was paid
			{ from: '2026-11-30', inCents: 0, outCents: $(500) }, // rent 400, gym 20, Woolworths 60, cafe 20
			{ from: '2026-12-07', inCents: $(900), outCents: $(149) }, // internet 79, Kmart 33, gym 20, Netflix 17
			{ from: '2026-12-14', inCents: $(1775), outCents: $(515) }, // in: wages 250, refund 25, from the business 1,500
			{ from: '2026-12-21', inCents: 0, outCents: $(12) }
		]);
	});
	it('the business side: the move to personal is neither money in nor a cost', () => {
		const weeks = weeklyInOutSide({ side: 'business', today: TODAY, accounts, txs, ledger });
		expect(weeks.filter((w) => w.inCents || w.outCents)).toEqual([
			{ from: '2026-11-30', inCents: $(2200), outCents: 0 },
			{ from: '2026-12-07', inCents: 0, outCents: $(175) }, // Figma 45 (from the pocket), ads 130
			{ from: '2026-12-14', inCents: 0, outCents: $(67) } // domain 32, Xero 35
		]);
		expect(weeks.reduce((a, w) => a + w.outCents, 0)).toBe(business.spent);
		expect(weeklyInOutSide({ side: 'business', today: TODAY, weeks: 2, accounts, txs, ledger }).map((w) => w.from)).toEqual(['2026-12-14', '2026-12-21']);
	});
	it('money in between two days follows the month’s rules (other currencies and one-sided moves left out)', () => {
		const week = moneyInBetween({ side: 'personal', from: '2026-12-14', to: '2026-12-20', accounts, txs });
		expect([week.landed, week.fromOtherSide, week.total]).toEqual([$(275), $(1500), $(1775)]);
		expect(moneyInBetween({ side: 'personal', from: '2026-12-01', to: '2026-12-31', accounts, txs })).toEqual(moneyIn({ side: 'personal', month: DEC, accounts, txs }));
	});
});

describe('X-1 sums: cash typed in on the day of a count', () => {
	// Counted $180 on 20 December at 1:00 pm Adelaide time (02:30 UTC).
	const counted = { accountId: 'cash', countedCents: $(180), countedOn: '2026-12-20', countedAt: '2026-12-20T02:30:00Z' };
	const rows = [
		{ account_id: 'cash', posted_on: '2026-12-20', amount_cents: $(-30), created_at: '2026-12-20T01:00:00Z' }, // typed in before the count: already gone
		{ account_id: 'cash', posted_on: '2026-12-20', amount_cents: $(-15), created_at: '2026-12-20T05:00:00Z' }, // typed in after the count, same day
		{ account_id: 'cash', posted_on: '2026-12-20', amount_cents: $(-5) }, // no time known: taken as already gone
		{ account_id: 'cash', posted_on: '2026-12-21', amount_cents: $(-25), created_at: '2026-12-21T00:10:00Z' },
		{ account_id: 'cash', posted_on: '2026-12-19', amount_cents: $(-40), created_at: '2026-12-21T00:20:00Z' } // an old receipt typed in late: dated before the count
	];
	it('money out dated the count day counts only if it was typed in after the count', () => {
		// 180 − 15 (typed after the count) − 25 (the next day) = 140.
		expect(cashExpected({ ...counted, txs: rows })).toEqual({ counted: $(180), countedOn: '2026-12-20', since: $(-40), expected: $(140) });
	});
	it('without the time of the count, only rows dated after that day count', () => {
		expect(cashExpected({ ...counted, countedAt: null, txs: rows })?.expected).toBe($(155));
		expect(cashExpected({ ...counted, countedAt: 'not a time', txs: rows })?.expected).toBe($(155));
	});
	it('money IN dated the count day is never added, even when its row arrives after the count: the count is taken to include it', () => {
		// Took $100 out of an ATM at lunch, counted $180 that evening (the $100 is in it), and pressed
		// "this was cash for my wallet" the next morning when the bank's row arrived. The row is dated
		// the 20th. Adding it would make the app expect $280 and call the next count $100 short.
		const atm = { account_id: 'cash', posted_on: '2026-12-20', amount_cents: $(100), created_at: '2026-12-21T00:30:00Z' };
		expect(cashExpected({ ...counted, txs: [...rows, atm] })).toEqual({ counted: $(180), countedOn: '2026-12-20', since: $(-40), expected: $(140) });
		// Cash that came in the day after the count is added: 140 + 60 = 200.
		const next = { account_id: 'cash', posted_on: '2026-12-21', amount_cents: $(60), created_at: '2026-12-21T03:00:00Z' };
		expect(cashExpected({ ...counted, txs: [...rows, atm, next] })).toEqual({ counted: $(180), countedOn: '2026-12-20', since: $(20), expected: $(200) });
		// So on the day of a count the figure can only go down: no row dated that day ever raises it.
		const sameDay = [-30, -15, 100, 45].map((d, n) => ({ account_id: 'cash', posted_on: '2026-12-20', amount_cents: $(d), created_at: `2026-12-20T0${5 + n}:00:00Z` }));
		expect(cashExpected({ ...counted, txs: sameDay })?.expected).toBe($(180 - 30 - 15));
	});
	it('bank text that reads like cash taken out is only ever a suggestion', () => {
		expect(['ATM WITHDRAWAL 1234 ADELAIDE', 'CASH OUT WOOLWORTHS 55', 'EFTPOS CASHOUT MADEUPMART', 'WDL ATM CBA RUNDLE MALL', 'Cash Withdrawal', 'WITHDRAWAL - CASH MADEUP BRANCH', 'WITHDRAWAL AT MADEUP ATM 1234'].every(looksLikeCashOut)).toBe(true);
		expect(['WOOLWORTHS 1234', 'CASHREWARDS PTY', 'MATMATA CAFE', 'TRANSFER TO SAVINGS'].some(looksLikeCashOut)).toBe(false);
	});
	it('the plain word "withdrawal" is not enough: some banks write it on ordinary online payments and transfers', () => {
		const ordinary = ['WITHDRAWAL ONLINE 1234567 PYMT MADEUP PLUMBING', 'WITHDRAWAL MOBILE 1234567 TFR MADEUP SAVER', 'WITHDRAWAL-OSKO PAYMENT 1234567 MADEUP PERSON', 'Withdrawal'];
		expect(ordinary.some(looksLikeCashOut)).toBe(false);
		// So none of them is offered as "cash for my wallet", sorted or not.
		const row = (id: string, description: string, category = '') => ({ id, account_id: 'p-spend', posted_on: '2026-12-20', amount_cents: $(-100), description, category, kind: 'normal' });
		const txs = [...ordinary.map((d, n) => row(`o${n}`, d)), ...ordinary.map((d, n) => row(`f${n}`, d, 'Home')), row('atm', 'ATM WITHDRAWAL MADEUP ST')];
		expect(cashOutOffers({ today: '2026-12-23', cashSince: '2026-12-10', cashAccountIds: ['cash'], inDollars: () => true, txs }).map((t) => t.id)).toEqual(['atm']);
	});
});
describe('X-1 sums: which withdrawals are offered as "cash for my wallet"', () => {
	// Today is 23 December. The cash account was added on 10 December.
	const out = (id: string, posted_on: string, extra: Record<string, unknown> = {}) => ({ id, account_id: 'p-spend', posted_on, amount_cents: $(-100), description: 'ATM WITHDRAWAL MADEUP ST', category: '', kind: 'normal', ...extra });
	const base = { today: '2026-12-23', cashSince: '2026-12-10', cashAccountIds: ['cash'], inDollars: (id: string) => id !== 'zar' };
	const offered = (txs: ReturnType<typeof out>[], extra: Record<string, unknown> = {}) => cashOutOffers({ ...base, txs, ...extra }).map((t) => t.id);

	it('not sorted yet: any from the last 60 days, newest first', () => {
		const txs = [out('old', '2026-10-23'), out('edge', '2026-10-24'), out('nov', '2026-11-30'), out('dec', '2026-12-22')];
		// 60 days before 23 December is 24 October: that day is in, the day before is out.
		expect(offered(txs)).toEqual(['dec', 'nov', 'edge']);
	});
	it('already filed under a category (by you or by a rule): only from the day the cash account was added', () => {
		const txs = [
			out('before', '2026-12-09', { category: 'Cash out' }), // filed before you kept cash records: left as you had it
			out('thatday', '2026-12-10', { category: 'Cash out' }),
			out('after', '2026-12-20', { category: 'Cash out' }),
			out('unsorted', '2026-12-01')
		];
		expect(offered(txs)).toEqual(['after', 'thatday', 'unsorted']);
	});
	it('never offered: moves between your own accounts, splits, cash records, money in, other currencies, other bank text, and "Not cash"', () => {
		const txs = [
			out('transfer', '2026-12-20', { kind: 'transfer' }),
			out('split', '2026-12-20', { category: 'Split' }),
			out('cashrow', '2026-12-20', { account_id: 'cash' }),
			out('moneyin', '2026-12-20', { amount_cents: $(100) }),
			out('rand', '2026-12-20', { account_id: 'zar' }),
			out('shop', '2026-12-20', { description: 'MADEUPMART 1234' }),
			out('notcash', '2026-12-20'),
			out('yes', '2026-12-20')
		];
		expect(offered(txs, { hidden: [notCashKey('notcash'), 'nopay:yes'] })).toEqual(['yes']);
		expect(notCashKey('abc')).toBe('notcash:abc');
	});
	it('no cash account: nothing is offered; and only a few at a time', () => {
		const many = Array.from({ length: 8 }, (_, n) => out(`t${n}`, `2026-12-1${n}`));
		expect(offered(many, { cashSince: null })).toEqual([]);
		expect(CASH_OUT_DAYS).toBe(60);
		expect(CASH_OUT_MAX).toBe(5);
		expect(offered(many)).toEqual(['t7', 't6', 't5', 't4', 't3']);
		expect(offered(many, { max: 2 })).toEqual(['t7', 't6']);
	});
});

describe('X-1 sums: this week against your allowance, with cash kept out of it', () => {
	// Dave, 24 Dec 2026: "let's just keep the cash out of it". The week starts Monday 21 December.
	const ATM = 'aaaaaaaa-1111-4111-8111-111111111111';
	const row = (id: string, account_id: string, posted_on: string, dollars: number, description: string, kind = 'normal') => ({ id, account_id, posted_on, amount_cents: $(dollars), description, kind });
	const base = { spendingId: 'p-spend', weekStart: '2026-12-21' };
	const card = [row('c1', 'p-spend', '2026-12-21', -40, 'MADEUPMART'), row('c2', 'p-spend', '2026-12-22', -12, 'MADEUP CAFE')]; // $52 on the card

	it('money out of the spending account this week, moves between accounts left out', () => {
		const txs = [...card, row('old', 'p-spend', '2026-12-20', -30, 'LAST WEEK'), row('in', 'p-spend', '2026-12-22', 900, 'PAY'), row('other', 'p-bills', '2026-12-22', -80, 'POWER'), row('save', 'p-spend', '2026-12-22', -200, 'TO SAVINGS', 'transfer')];
		expect(allowanceWeek({ ...base, txs })).toEqual({ spent: $(52) });
		// A $100 withdrawal nobody has pressed yet is an ordinary payment to sort, so it counts: 52 + 100.
		expect(allowanceWeek({ ...base, txs: [...txs, row(ATM, 'p-spend', '2026-12-22', -100, 'ATM WITHDRAWAL MADEUP ST')] })).toEqual({ spent: $(152) });
	});
	it('"This was cash for my wallet" takes the $100 out of the allowance, and what the cash buys is not counted either', () => {
		const wallet = [row(ATM, 'p-spend', '2026-12-22', -100, 'ATM WITHDRAWAL MADEUP ST', 'transfer'), row('w', 'cash', '2026-12-22', 100, `Cash from Spending · ${cashRef(ATM)}`, 'transfer')];
		expect(cashRef(ATM)).toBe('ref aaaaaaaa');
		expect(allowanceWeek({ ...base, txs: [...card, ...wallet] })).toEqual({ spent: $(52) });
		// $30 of that cash spent on lunch comes out of Cash, not out of the spending account: still 52.
		expect(allowanceWeek({ ...base, txs: [...card, ...wallet, row('lunch', 'cash', '2026-12-23', -30, 'Lunch')] })).toEqual({ spent: $(52) });
		// Cash is never the account you spend from, so a cash account's rows can't reach the sum.
		expect(allowanceWeek({ ...base, txs: [row('lunch', 'cash', '2026-12-23', -30, 'Lunch'), row('gap', 'cash', '2026-12-23', -10, 'Cash spent, not recorded')] })).toEqual({ spent: 0 });
	});
	it('with no account to spend from there is nothing to add up', () => {
		expect(allowanceWeek({ ...base, spendingId: null, txs: card })).toEqual({ spent: 0 });
	});
	it('the code itself: the dashboard uses this sum, the cash record keeps its mark, and the screen says cash is kept out', () => {
		const board = read('src/lib/server/money/dashboard.ts');
		expect(board).toContain('const allowance = allowanceWeek({ spendingId: spending?.id ?? null, weekStart, txs });');
		expect(board).toContain('week: { start: weekStart, spent: allowance.spent, allowance: settings.allowance_cents },');
		expect(read('src/lib/server/money/dash-actions.ts')).toContain('description: tidy(`Cash from ${accountLabel(from)} · ${cashRef(txId)}`) });');
		const card = read('src/lib/components/money/AccountsCard.svelte');
		expect(card).toContain("{hasAnyCash ? ' Cash isn’t counted in it: not when you take it out for your wallet, and not when you spend it.' : ''}");
		// Nothing is left of the old rule (cash taken out counted against the allowance).
		expect(card + board + read('src/lib/money-month.ts')).not.toContain('cashOut:');
	});
	it('a count’s difference is never dropped or doubled: a second equal shortfall the same day gets its own row, and the count is stamped after every difference row', () => {
		const dash = read('src/lib/server/money/dash-actions.ts');
		// The same day, amount and words are already there: only a shortfall that still stands gets a new row.
		expect(dash).toContain('for (let n = 2; added.ok && !added.added; n++) {');
		expect(dash).toContain('if (!now || counted - now.expected >= 0) break;');
		expect(dash).toContain('added = await addTyped(db, run, acc.id, { posted_on: today, amount_cents: short, description: `${GAP_WORDS} (${n})` });');
		// It can't go round for ever, and a refusal saves nothing.
		expect(dash).toContain('if (n > GAP_ROWS_A_DAY) return no(');
		// Stamped after the newest difference row of today, whoever added it.
		expect(dash).toContain(".like('description', `${GAP_WORDS}%`).order('created_at', { ascending: false }).limit(1).maybeSingle();");
		expect(dash).toContain('if (newest) stamp = new Date(Math.max(stamp.getTime(), newest + 1000));');
	});
	it('pockets under a card are only called "other currencies" when every one of them is', () => {
		expect(read('src/lib/components/money/AccountsCard.svelte')).toContain("<summary>{ps.every((p) => p.currency !== 'AUD') ? `${ps.length} other currenc${ps.length === 1 ? 'y' : 'ies'}` : `${ps.length} pocket${ps.length === 1 ? '' : 's'}`}</summary>");
	});
});

describe('X-1 sums: the app never guesses that cash is a move between your accounts', () => {
	const row = (id: string, account_id: string, posted_on: string, dollars: number, extra: Partial<Tx> = {}): Tx => ({ id, account_id, posted_on, amount_cents: $(dollars), description: id, category: '', kind: 'normal', ...extra });
	// By hand: a $50 cash purchase on the 18th, and $50 a friend paid back into the bank on the 20th.
	// Same amount, opposite ways, two days apart, two of your accounts: the matcher's exact test.
	const market = row('market', 'p-cash', '2026-12-18', -50);
	const mate = row('mate', 'p-spend', '2026-12-20', 50);
	// A real move the same week: $200 from savings to spending.
	const moved = [row('to-spend', 'p-save', '2026-12-19', -200), row('from-save', 'p-spend', '2026-12-19', 200)];

	it('a cash purchase is not matched with the same amount coming into a bank account', () => {
		// Without naming the cash account they would be paired, and both would drop out of the sums.
		expect(findTransfers([market, mate, ...moved])).toEqual([['market', 'mate'], ['to-spend', 'from-save']]);
		// With it named, only the real move between bank accounts is found.
		expect(findTransfers([market, mate, ...moved], ['p-cash'])).toEqual([['to-spend', 'from-save']]);
	});
	it('nor is cash coming in matched with a card payment of the same amount', () => {
		const paidInCash = row('paid-in-cash', 'p-cash', '2026-12-18', 80);
		const shop = row('shop', 'p-spend', '2026-12-17', -80);
		expect(findTransfers([paidInCash, shop])).toEqual([['shop', 'paid-in-cash']]);
		expect(findTransfers([paidInCash, shop], ['p-cash'])).toEqual([]);
	});
	it('naming an account changes nothing for the others, and no name means today’s behaviour', () => {
		expect(findTransfers(moved, ['p-cash'])).toEqual(findTransfers(moved));
		expect(findTransfers(moved, [])).toEqual([['to-spend', 'from-save']]);
		// Rows set by hand are still left alone, as before.
		expect(findTransfers([{ ...moved[0], kind_by_hand: true }, moved[1]], ['p-cash'])).toEqual([]);
	});
	it('both automatic ways a row becomes a transfer leave cash accounts out (the code itself)', () => {
		const server = read('src/lib/server/money/money.ts');
		// One list of cash accounts, read from the account's job.
		expect(server).toMatch(/async function cashAccountIds\(db: Db\): Promise<string\[\]> \{\s*const \{ data \} = await db\.from\('money_accounts'\)\.select\('id'\)\.eq\('job', 'cash'\);/);
		// Matching by amount: the matcher is handed that list. It is the only caller of the matcher.
		expect(server).toContain('.map((t) => ({ ...t, amount_cents: Number(t.amount_cents) })), await cashAccountIds(db));');
		expect(server.match(/findTransfers\(/g)).toHaveLength(1);
		// "Counts as a transfer" rules: rows in a cash account are skipped.
		expect(server).toContain('.filter((t) => !cash.has(t.account_id) && transferByRule(t.description, rules))');
		// So "This was cash for my wallet" always marks both halves itself, through the gate.
		const dash = read('src/lib/server/money/dash-actions.ts');
		expect(dash).toMatch(/for \(const id of \[txId, added\.id\]\) \{\s*const r = await run\('money\.set_transfer', \{ id, on: true \}\);/);
		// And the rules list says so, once there is a cash account.
		expect(read('src/routes/(app)/money/Work.svelte')).toContain('{#if hasCash}<p class="small">Cash you typed in is left alone by this rule: it only counts as a transfer when you mark it yourself.</p>{/if}');
	});
});

describe('X-1 sums: suggestions you turned down stay away', () => {
	const more = [...lines, line('l-net', 'personal', 'Utilities', 'Internet', 85, 'monthly'), line('l-mob', 'personal', 'Phone', 'Mobile plan', 45, 'monthly')];
	it('"Not the same" for a budget line and a bill', () => {
		const f = firstTimeChecks({ today: TODAY, accounts, bills, lines: more, ledger, historyDays: 95, hidden: [sameKey('l-net', 'net')] });
		expect(f.looksLikeBills.map((x) => [x.item, x.billName])).toEqual([['Mobile plan', 'Phone']]);
	});
	it('"It’s paid another way" also clears a bill with no statement words (one you pay in cash, say)', () => {
		const withWater = [...bills, bill('nw', 'Water', '', 'p-bills', 'monthly', 60, '2026-12-20')];
		expect(firstTimeChecks({ today: TODAY, accounts, bills: withWater, lines, ledger, historyDays: 95 }).unmatched.map((u) => u.billId)).toContain('nw');
		expect(firstTimeChecks({ today: TODAY, accounts, bills: withWater, lines, ledger, historyDays: 95, hidden: [noPayKey('nw')] }).unmatched.map((u) => u.billId)).not.toContain('nw');
	});
	it('"It’s paid another way" for a bill with no payments found', () => {
		const f = firstTimeChecks({ today: TODAY, accounts, bills, lines, ledger, historyDays: 95, hidden: [noPayKey('spotify'), 'some other key'] });
		expect(f.unmatched).toEqual([{ billId: 'acct', name: 'Accountant', why: 'nopayments' }]);
		expect(f.count).toBe(2); // the undated insurance, and the accountant
	});
	it('"Not doubles" is remembered whichever way round the two names are written', () => {
		expect(doubleKey('Bank Fees', 'Bank/Card Fees')).toBe(doubleKey(' bank/card fees', 'BANK FEES'));
		expect(doubleKey('Bank Fees', 'Bank/Card Fees')).not.toBe(doubleKey('Bank Fees', 'Banking & Fees'));
	});
});

describe('X-1: the dashboard in words', () => {
	const inP = moneyIn({ side: 'personal', month: DEC, accounts, txs });
	const inB = moneyIn({ side: 'business', month: DEC, accounts, txs });
	it('whole dollars on the dashboard, and never "$0" for a few cents', () => {
		expect([248000, 174566, 149, 150, 0].map(wholeDollars)).toEqual(['$2,480', '$1,746', '$1', '$2', '$0']);
		expect([50, -50, -66700].map(wholeDollars)).toEqual(['$0.50', '-$0.50', '-$667']);
	});
	it('the line under a side’s bar', () => {
		// Personal: $1,745.66 budgeted, $1,221.00 spent.
		expect(leftLine(personal, TODAY)).toBe('$524.66 left this month');
		expect(leftLine(personal, TODAY, wholeDollars)).toBe('$525 left this month');
		// Business: $305 budgeted, $242 spent, but Everyday is $175 of $160.
		expect(leftLine(business, TODAY)).toBe('$63.00 left overall, but Everyday is over by $15.00');
		expect(leftLine({ ...personal, reason: 'over', spent: $(1800) }, TODAY)).toBe('Over by $54.34 this month');
		expect(leftLine({ ...personal, clock: clockFor('2026-11', TODAY) }, TODAY)).toBe('$524.66 under in November 2026');
		const none = sideMonth({ side: 'personal', month: DEC, today: TODAY, accounts, bills: [], lines: [], ledger: buildLedger({ accounts, bills: [], txs }) });
		expect(leftLine(none, TODAY)).toBe('$1,176.00 spent this month, with no budget to measure it against');
		expect(leftLine({ ...none, spent: 0 }, TODAY)).toBe('Nothing spent this month');
	});
	it('"if you stick to the plan": what has landed against every job it has, with no judgement before the money is in', () => {
		// Changed on purpose in batch X-2: this is now the plan page's own sum (money-plan.ts
		// `monthJobs`), so the dashboard's "spare" and the plan page's "No job yet" can't disagree.
		// Personal: 2,675.00 in. Bills 661.00 + Everyday 784.66 + Now and then 300.00 = 1,745.66
		// planned, plus 66.67 already spent outside the plan (Eating out is 6.67 over its limit;
		// Home 48.00 and 12.00 not sorted yet have no limit at all).
		const jobsP = monthJobs({ moneyIn: inP, month: personal, tax: null, setAside: 0 });
		expect(jobsP).toMatchObject({ in: $(2675), movedOut: 0, tax: null, boxes: { bills: $(661), everyday: $(784.66), later: $(300) }, outside: $(66.67), setAside: 0, jobs: $(1812.33), left: $(862.67) });
		expect(planLine(jobsP, personal)).toEqual({ kind: 'spare', cents: $(862.67), words: 'spare if you stick to the rest of the plan' });
		expect(planCounted(jobsP, 'personal')).toBe('$66.67 already spent outside the plan');
		// Business: 2,200 in. 305 planned, 32 over (Advertising 30, the domain name 2), and 1,500 paid
		// to yourself, which is not a cost but is no longer there to hand out.
		const jobsB = monthJobs({ moneyIn: inB, month: business, tax: null, setAside: 0 });
		expect(planLine(jobsB, business)).toEqual({ kind: 'spare', cents: $(363), words: 'spare if you stick to the rest of the plan' });
		expect(planCounted(jobsB, 'business')).toBe('$32.00 already spent outside the plan and $1,500.00 paid to yourself');
		// Tax to put aside is a job too: with 550 of it, less has landed than the plan needs.
		const taxed = monthJobs({ moneyIn: inB, month: business, tax: $(550), setAside: 0 });
		expect(planLine(taxed, business)).toEqual({ kind: 'short', cents: $(187), words: 'less has landed so far than the plan needs' });
		expect(planLine(taxed, { ...business, clock: clockFor('2026-11', TODAY) }).words).toBe('less came in than the plan needed');
		expect(planCounted(taxed, 'business')).toBe('$32.00 already spent outside the plan, $550.00 tax to put aside and $1,500.00 paid to yourself');
		// Nothing over a limit, nothing outside the plan, and 100 marked for savings: 2,675.00 − 1,745.66 − 100.00.
		const within = { ...personal, boxes: personal.boxes.map((b) => ({ ...b, rows: b.rows.filter((r) => r.spent <= r.limit) })) };
		const tidy = monthJobs({ moneyIn: inP, month: within, tax: null, setAside: $(100) });
		expect(planLine(tidy, personal)).toEqual({ kind: 'spare', cents: $(829.34), words: 'spare if you stick to the plan' });
		expect(planCounted(tidy, 'personal', wholeDollars)).toBe('$100 for savings');
		expect(planCounted(monthJobs({ moneyIn: inP, month: within, tax: null, setAside: 0 }), 'personal')).toBe('');
		expect(planLine(jobsP, { ...personal, limit: 0 }).kind).toBe('none');
	});
	it('the months a usual-month estimate was averaged over', () => {
		expect(usualMonths(['2026-10', '2026-11'])).toBe('October and November');
		expect(usualMonths(['2026-09', '2026-10', '2026-11'])).toBe('September, October and November');
		expect(usualMonths(['2026-11'])).toBe('November');
		expect(usualMonths([])).toBe('');
	});
	it('the pace line in words: two figures compared, nothing guessed', () => {
		// Personal everyday: $440 spent by day 23; an even pace to $784.66 is $582.17 by then.
		expect(paceNote(paceSeries(personal, ledger), personal.clock)).toBe('$142.17 under an even pace.');
		// Business everyday: $175 spent; an even pace to $160 is $118.71 by day 23.
		expect(paceNote(paceSeries(business, ledger), business.clock)).toBe('$56.29 over an even pace, and past the month’s limit.');
		const one = (spent: number) => ({ limit: $(100), points: [{ day: 1, spent: $(spent), even: $(100) }] });
		expect(paceNote(one(120), clockFor('2026-11', TODAY))).toBe('Finished $20.00 over the everyday limit.');
		expect(paceNote(one(80), clockFor('2026-11', TODAY))).toBe('Finished $20.00 under the everyday limit.');
		expect(paceNote(one(80), clockFor('2027-01', TODAY))).toBe('This month hasn’t started yet.');
		expect(paceNote({ limit: $(310), points: [{ day: 1, spent: $(10), even: $(10) }] }, clockFor(DEC, '2026-12-01'))).toBe('Right on an even pace.');
		expect(paceNote({ limit: 0, points: [] }, personal.clock)).toBe('No everyday limit on this side yet, so there is no pace to compare with.');
	});
	it('what is left a day', () => {
		// $784.66 less $440 is $344.66, over the 8 days left after day 23.
		expect(perDayLeft($(440), $(784.66), personal.clock)).toBe('about $43.08 a day for 8 days');
		expect(perDayLeft($(440), $(784.66), personal.clock, wholeDollars)).toBe('about $43 a day for 8 days');
		expect(perDayLeft($(440), $(784.66), clockFor(DEC, '2026-12-30'))).toBe('about $344.66 a day for 1 day');
		expect(perDayLeft($(440), $(784.66), clockFor(DEC, '2026-12-31'))).toBe(''); // the last day
		expect(perDayLeft($(800), $(784.66), personal.clock)).toBe(''); // nothing left
		expect(perDayLeft($(440), $(784.66), clockFor('2026-11', TODAY))).toBe(''); // a finished month
	});
	it('the line under a closed box', () => {
		// Bills: gym on the 24th and 31st and Spotify on the 27th are still to come: $60.
		expect(boxNote(box(personal, 'bills'), personal.clock, 2026)).toBe(`$60.00 still to come: Gym ${day('2026-12-24')}, Spotify ${day('2026-12-27')} and 1 more`);
		expect(boxNote(box(personal, 'bills'), personal.clock, 2026, wholeDollars)).toBe(`$60 still to come: Gym ${day('2026-12-24')}, Spotify ${day('2026-12-27')} and 1 more`);
		expect(boxNote(box(business, 'bills'), business.clock, 2026)).toBe(`$80.00 still to come: Accountant ${day('2026-12-28')}`);
		expect(boxNote(box(personal, 'everyday'), personal.clock, 2026)).toBe('$344.66 left, about $43.08 a day for 8 days');
		expect(boxNote(box(personal, 'later'), personal.clock, 2026)).toBe('$120.00 left');
		expect(boxNote(box(business, 'everyday'), business.clock, 2026)).toBe('Over by $15.00');
		expect(boxNote(box(business, 'later'), business.clock, 2026)).toBe('Over by $2.00'); // the domain name came in at $32, not $30
		const rentOnly = { ...box(personal, 'bills'), rows: box(personal, 'bills').rows.filter((r) => r.label === 'Rent') };
		expect(boxNote(rentOnly, personal.clock, 2026)).toBe('All paid for this month');
	});
	it('a due date more than four days old with no payment is "not seen yet"', () => {
		const late = side('personal', DEC, '2026-12-31'); // the gym payment of the 24th never came
		expect(boxNote(box(late, 'bills'), late.clock, 2026)).toBe(`$60.00 still to come: Gym ${day('2026-12-24')}, Spotify ${day('2026-12-27')} and 1 more · 1 not seen yet`);
	});
	it('where the money in came from', () => {
		expect(inWords(inP, 'personal')).toBe('Centrelink $900.00 · wages $250.00 · not tagged yet $25.00 · from your business $1,500.00');
		expect(inWords(inP, 'personal', wholeDollars)).toBe('Centrelink $900 · wages $250 · not tagged yet $25 · from your business $1,500');
		expect(inWords(inB, 'business')).toBe('sole trader income $2,200.00');
	});
});

describe('X-1: the graphs’ labels', () => {
	it('one real amount, exactly: no ".00", but never rounded', () => {
		expect(exactMoney($(45))).toBe('$45');
		expect(exactMoney($(17.99))).toBe('$17.99');
		expect(exactMoney($(1000))).toBe('$1,000');
		expect(exactMoney($(1234.5))).toBe('$1,234.50');
		expect(exactMoney(0)).toBe('$0');
	});
	it('short month and week labels', () => {
		expect(monthShort('2026-12')).toBe('Dec');
		expect(monthShort('2027-01')).toBe('Jan');
		expect(dayMonth('2026-11-02')).toBe('2 Nov');
		expect(dayMonth('2026-12-28')).toBe('28 Dec');
	});
	it('amount lines are a round step apart, about four of them', () => {
		expect(axisStep($(3760))).toBe($(1000)); // $940 a line, rounded up to $1,000
		expect(axisStep($(8000))).toBe($(2000));
		expect(axisStep($(1900))).toBe($(500));
		expect(axisStep($(400))).toBe($(100));
		expect(axisStep($(12))).toBe($(5)); // small amounts still get a sensible step
		expect(axisStep(0)).toBe(50); // nothing at all: 50 cents, and the graph isn't drawn
	});
});

// ---- built as planned (the code itself) ----------------------------------------------------

const read = (p: string) => readFileSync(p, 'utf8');
const ROUTES = 'src/routes/(app)/money';
const PARTS_DIR = 'src/lib/components/money';

describe('X-1: built as planned (the code itself)', () => {
	const screens = moneyScreens();
	const dashPage = read(`${ROUTES}/+page.svelte`);
	const dashServer = read('src/lib/server/money/dashboard.ts');
	const dashActions = read('src/lib/server/money/dash-actions.ts');
	const actions = read('src/lib/server/money/actions.ts');

	it('five screens: the dashboard and four working pages, and old tab links land on the right one', () => {
		// Batch Y-1 (Dave, 24 Dec 2026: "Invoice tab's missing"), changed on purpose: Invoices is a fifth
		// door, beside Tax. Its pages keep their own address and show Money's header (tests/y1.test.ts).
		expect(MONEY_DOORS.map((d) => d.label)).toEqual(['Sort', 'Plan', 'Tax', 'Invoices', 'Setup']);
		for (const d of MONEY_DOORS.filter((d) => d.href.startsWith('/money/'))) expect(moneyScreenFiles(), d.href).toContain(`${ROUTES}/${d.href.split('/').pop()}/+page.svelte`);
		expect(MONEY_DOORS.filter((d) => !d.href.startsWith('/money/')).map((d) => d.href)).toEqual(['/invoices']);
		expect(OLD_TAB_HOME).toEqual({ overview: '/money', tx: '/money/sort', budget: '/money/plan', bills: '/money/plan?tab=bills', income: '/money/tax', accounts: '/money/setup' });
		const page = read(`${ROUTES}/+page.server.ts`);
		expect(page).toContain("const old = OLD_TAB_HOME[e.url.searchParams.get('tab') ?? ''];");
		expect(page).toContain("if (old && old !== '/money') redirect(307, old);");
		expect(page).toContain('return loadDashboard(e);');
	});
	it('the old Overview: every section has a home on the dashboard (the old-to-new table)', () => {
		// Where each one went, and the words it must still say there.
		expect(OVERVIEW_NOW.map((r) => r.was)).toHaveLength(9);
		for (const row of OVERVIEW_NOW) for (const words of row.says) expect(read(row.now), `${row.was} → ${row.now}: “${words}”`).toContain(words);
		// They are dashboard parts now, so the old fold sections are gone (this table isn't a leftover)...
		for (const k of OVERVIEW_FOLDS_GONE) expect(screens, k).not.toContain(`key="${k}"`);
		// ...and the three sections that moved to a working page are still fold sections there.
		expect(workView('bills')).toContain('key="money-overview-due"'); // Bills due in 7 / 30 / 90 days → Plan › Bills
		expect(workView('budget')).toContain('key="money-overview-projections"'); // Projections → Plan › Budget
		expect(workView('tx')).toContain('key="money-overview-pocket-moves"'); // Moved between your own pockets? → Sort
	});
	it('the dashboard, top to bottom, as drawn', () => {
		const order = ['<WeekStrip steps={data.steps} />', '<FirstTimeCheck first={data.firstTime} />', '<MiniScore s={p} />', 'tap a box to open it', 'Show the detail for', '<Scoreboard s={p} today={data.today} />', '<ViewsCard sides={data.sides}', '<ComingUp coming={data.coming}', '<AccountsCard {data} side="personal"'];
		const at = order.map((piece) => dashPage.indexOf(piece));
		expect(at.every((i) => i >= 0), order[at.findIndex((i) => i < 0)]).toBe(true);
		expect([...at].sort((a, b) => a - b)).toEqual(at);
		// Both sides, side by side; the tax line only on the business side of the month we're in.
		expect(dashPage).toContain('<Scoreboard s={b} today={data.today} tax={data.isThisMonth ? data.tax : null} />');
		expect(dashPage).toContain('<AccountsCard {data} side="business" label={b.label} />');
		// Four ways to look, one press to switch, remembered on this device.
		const views = read(`${PARTS_DIR}/ViewsCard.svelte`);
		for (const name of ['Over or under', 'Where it went', 'Pace', 'In and out', 'Last 6 months', 'Last 8 weeks']) expect(views).toContain(name);
		expect(views).toContain("remember(VIEW_KEY, v === 'over' ? null : v);");
		// The month stepper and the doors are in Money's header (batch Y-1: its own part, which Money's frame shows).
		expect(read(`${ROUTES}/+layout.svelte`)).toContain('<MoneyHead />');
		const frame = read(`${PARTS_DIR}/MoneyHead.svelte`);
		for (const piece of ['aria-label="Month before"', 'aria-label="Month after"', '`Day ${clock.day} of ${clock.days}`', 'Back to this month', '{#each MONEY_DOORS as d (d.href)}']) expect(frame).toContain(piece);
	});
	it('a phone: both totals on top, then one switch flips the detail below', () => {
		expect(dashPage).toContain('@media (max-width: 899px)');
		expect(dashPage).toMatch(/\.minis \{ display: none;[^}]*\}/);
		expect(dashPage).toMatch(/@media \(max-width: 899px\) \{[\s\S]*\.minis \{ display: grid; order: -1; \}[\s\S]*\.half\.other \{ display: none; \}/); // both totals first
		expect(dashPage).toContain("const AREA_KEY = 'ats-money-area';"); // the same choice Sort and Plan remember
		expect(read(`${PARTS_DIR}/ViewsCard.svelte`)).toMatch(/@media \(max-width: 899px\) \{\s*\.col\.other \{ display: none; \}/);
		// The four view buttons and the four weekly steps sit two by two, and the drawn graphs take the width they are given.
		expect(read(`${PARTS_DIR}/ViewsCard.svelte`)).toContain('.tabs { display: grid; grid-template-columns: repeat(2, minmax(0, 1fr)); width: 100%; }');
		expect(read(`${PARTS_DIR}/WeekStrip.svelte`)).toMatch(/@media \(max-width: 899px\) \{\s*\.steps \{ grid-template-columns: repeat\(2, minmax\(0, 1fr\)\); \}/);
		for (const part of ['PaceLine', 'ViewInOut']) expect(read(`${PARTS_DIR}/${part}.svelte`), part).toContain('<div class="plot" bind:clientWidth={wide}>');
		// Five columns of dollars (projections, on Plan) are tightened on a phone and sit in a box that
		// scrolls on its own, so they can't push the whole page wide (it was 433 wide on a 375 phone).
		const work = read('src/routes/(app)/money/Work.svelte');
		expect(work).toMatch(/<div class="scroll-x">\s*<table class="proj five">/);
		expect(work).toContain('.scroll-x { overflow-x: auto; }');
		// Its own name: "wide" is the form rows' full-width class on this screen, and a scrolling box would clip their focus rings.
		expect(work.match(/\.wide \{[^}]*\}/g)).toEqual(['.wide { grid-column: 1 / -1; }']);
		expect(work).toMatch(/@media \(max-width: 899px\) \{\s*\.proj\.five \{ font-size: 0\.75rem; \}/);
		// This version of the framework reads data-sveltekit-reset="false"; the older "noscroll" word is ignored,
		// so the month arrows and the Plan tabs would jump to the top of the page.
		for (const f of [`${PARTS_DIR}/MoneyHead.svelte`, 'src/routes/(app)/money/Work.svelte']) {
			expect(read(f), f).not.toContain('data-sveltekit-noscroll');
			expect(read(f), f).toContain('data-sveltekit-reset="false"');
		}
	});
	it('a box opens to show what is inside, and stays how you left it on this device', () => {
		const box = read(`${PARTS_DIR}/BoxRow.svelte`);
		expect(box).toContain('<details class="bx" bind:open ontoggle={toggled}>');
		expect(box).toContain('const key = $derived(`ats-money-box-${side}-${box.id}`);');
		expect(box).toContain("remember(key, open ? 'open' : null);");
		// A closed box flags what is inside it.
		for (const flag of ['{box.over} over', '{box.close} close to the limit', '{box.pace} heading over']) expect(box).toContain(flag);
	});
	it('colour means one thing, and is never the only signal', () => {
		// The status colours are used only through their four names; nothing in Money's own parts uses the app's other alarm colours.
		const own = moneyScreenFiles().filter((f) => f.startsWith(PARTS_DIR) || f.endsWith('/money/+page.svelte') || f.endsWith('/money/+layout.svelte'));
		expect(own.length).toBeGreaterThanOrEqual(18); // the frame, the dashboard and its sixteen parts
		for (const f of own) expect(read(f), f).not.toMatch(/var\(--(danger|hot|rank-|level-)/);
		// A tag is its icon and its words together; the bar under a figure always has words beside it.
		const tag = read(`${PARTS_DIR}/StatusTag.svelte`);
		expect(tag).toContain('<StatusIcon');
		expect(tag).toContain('{text}');
		expect(dashPage).toContain('<StatusIcon status="ok" size={12} /> On track');
		expect(dashPage).toContain('<StatusIcon status="warn" size={12} /> Close, or heading over');
		expect(dashPage).toContain('<StatusIcon status="over" size={12} /> Over');
		// Amounts that are neither good nor bad (the ring, money in) use --data: from batch Y-1 that is the
		// side's own colour (green for Personal, blue for the business), never orange or red.
		expect(read(`${PARTS_DIR}/Donut.svelte`)).toContain('var(--data)');
		expect(read(`${PARTS_DIR}/ViewInOut.svelte`)).toContain('var(--data)');
		expect(read(`${PARTS_DIR}/Donut.svelte`)).not.toMatch(/var\(--(ok|warn|over)\)/);
		expect(read(`${PARTS_DIR}/ViewInOut.svelte`)).not.toMatch(/var\(--(ok|warn|over)\)/);
	});
	it('the sums are worked out on the server: no list of transactions is sent to the dashboard', () => {
		const sent = dashServer.slice(dashServer.lastIndexOf('\treturn {'));
		expect(sent).not.toMatch(/^\t\t(txs|transactions|shown|ledger)\b/m);
		expect(sent).toMatch(/^\t\tsides: \{ personal: sideOf\('personal', 'Personal'\), business: sideOf\('business', business\?\.name \|\| 'Business'\) \},$/m);
		expect(dashPage).not.toContain('data.txs');
	});
	it('every figure says where it comes from', () => {
		expect(dashPage).toContain('worked out from your sorted transactions, bills and budget lines');
		expect(read(`${PARTS_DIR}/AccountsCard.svelte`)).toContain("a.from === 'bank' ? 'from the bank' : 'typed by you'");
		expect(read(`${PARTS_DIR}/PaceLine.svelte`)).toContain('from your sorted transactions');
		expect(read(`${PARTS_DIR}/ComingUp.svelte`)).toContain('From your bills and dated budget lines on Plan.');
		// Estimates are labelled: the usual month, the tax put aside. A payday has no amount.
		expect(read(`${PARTS_DIR}/Scoreboard.svelte`)).toContain('an estimate: the average of');
		expect(read(`${PARTS_DIR}/Scoreboard.svelte`)).toContain('Tax to put aside (estimate)');
		expect(read(`${PARTS_DIR}/AccountsCard.svelte`)).toContain('An estimate, not tax advice.');
		expect(read(`${PARTS_DIR}/ComingUp.svelte`)).toContain('{:else}<span class="amt none">money in</span>');
	});
	it('no new power: cash uses the money helper’s existing actions, through the gate', () => {
		// The list of what the money helper may do is exactly what it was before this batch.
		expect(Object.keys(ACTIONS).filter((a) => a.startsWith('money.')).sort()).toEqual(['money.add_bill', 'money.add_budget_line', 'money.add_rule', 'money.categorise', 'money.connect', 'money.disconnect', 'money.edit_rule', 'money.import', 'money.merge_category', 'money.refresh_brackets', 'money.set_income_type', 'money.set_transfer', 'money.split', 'money.sync', 'money.tidy_up', 'money.undo_budget_line', 'money.undo_rule']);
		expect(Object.keys(ACTIONS).filter((a) => a.startsWith('money.') && /cash|atm|pay|send|move/i.test(a))).toEqual([]);
		// Cash rows only ever go in through the gate; the file never writes a transaction itself.
		expect([...dashActions.matchAll(/run\('([a-z._]+)'/g)].map((m) => m[1]).sort()).toEqual(['money.categorise', 'money.import', 'money.set_transfer', 'money.set_transfer']);
		expect(dashActions).not.toMatch(/from\('transactions'\)\s*\.(insert|update|upsert|delete)/);
		expect(dashActions).not.toMatch(/\.delete\(/);
		for (const a of ['cashSpent: cashAction(dash.spendCash)', 'cashCount: cashAction(dash.countCash)', 'cashFromAtm: cashAction(dash.cashFromAtm)']) expect(actions).toContain(a);
		expect(actions).toMatch(/function cashAction\([\s\S]{0,400}gate\(e\)\.run/);
		// The count itself only touches a cash account; the server works the gap out, never the page.
		expect(dashActions).toContain(".eq('id', acc.id).eq('job', 'cash')");
		expect(dashActions).toContain('const gap = before ? counted - before.expected : null;');
		expect(dashActions).not.toContain("f.get('gap')");
	});
	it('saving the cash account on Setup is not a count: the last count and its time are left alone', () => {
		const server = read('src/lib/server/money/money.ts');
		// The server: an account that is already cash, sent back with the figure it already has, keeps its count time.
		expect(server).toMatch(/async function sameCashCount\(db: Db, id: string, bal: number \| null\): Promise<boolean> \{[\s\S]{0,260}return data\?\.job === 'cash' && \(data\.balance_cents === null \? null : Number\(data\.balance_cents\)\) === bal;/);
		expect(server).toMatch(/if \(!\(await sameCashCount\(db, id, bal\)\)\) \{\s*row\.balance_cents = bal;\s*row\.balance_at = bal === null \? null : new Date\(\)\.toISOString\(\);\s*row\.balance_from = 'typed';\s*\}/);
		// The screen: a cash account's form on Setup has no balance box at all, only where to count it.
		const work = read('src/routes/(app)/money/Work.svelte');
		expect(work).toMatch(/\{#if a\.job === 'cash'\}[\s\S]{0,260}<p class="small">Cash is counted on the Money dashboard: <a href="\/money#cash">Count it<\/a>\.[^\n]*<\/p>\s*\{:else if a\.balance_from !== 'bank' \|\| !a\.source_ref\}\s*<label><span class="label">Balance now<\/span><input name="balance"/);
		expect(work.match(/name="balance"/g)).toHaveLength(1); // the only balance box on the working pages is that one
		// And its figure in the list says what it is.
		expect(work).toContain("{#if a.job === 'cash' && a.balance_cents !== null}{' '}<span class=\"small\">last count</span>{/if}");
	});
	it('cash is never read from a bank: a cash account can’t be linked to the feed, and an account the bank reads can’t become Cash', () => {
		// The link is refused before anything is changed (the next line is the one that unlinks that bank account's old holder).
		expect(read('src/lib/server/money/bank.ts')).toMatch(/if \(ref && \(await db\.from\('money_accounts'\)\.select\('job'\)\.eq\('id', accountId\)\.maybeSingle\(\)\)\.data\?\.job === 'cash'\) throw new Error\('Cash is typed in by you, so it can’t be linked to a bank\.[^']*'\);\s*await db\.from\('money_accounts'\)\.update\(\{ source_ref: null \}\)/);
		const server = read('src/lib/server/money/money.ts');
		expect(server).toMatch(/async function readByBank\(db: Db, id: string\): Promise<boolean> \{[\s\S]{0,220}return !!data\?\.source_ref;/);
		expect(server).toMatch(/if \(job === 'cash' && \(await readByBank\(db, id\)\)\) return no\('Your bank reads this account, so it can’t be Cash\./);
		// And Setup's "Link to…" list doesn't offer it.
		expect(read('src/routes/(app)/money/Work.svelte')).toContain("{#each orderedAccounts.filter((a) => a.job !== 'cash') as a (a.id)}<option value={a.id} selected={a.id === mine?.id}>");
	});
	it('nothing new to pay for: no add-on, no AI, no new service', () => {
		const deps = JSON.parse(read('package.json'));
		expect(Object.keys(deps.dependencies).sort()).toEqual(['@anthropic-ai/sdk', '@fontsource/chakra-petch', '@fontsource/ibm-plex-mono', '@fontsource/inter-tight', '@fontsource/manrope', '@fontsource/space-grotesk', '@supabase/ssr', '@supabase/supabase-js', 'aws4fetch', 'pdf-lib', 'postgres', 'web-push']);
		for (const f of [dashServer, dashActions, read('src/lib/money-month.ts'), read('src/lib/money-dash.ts')]) expect(f).not.toMatch(/anthropic|claude|server\/ai\/|fetch\(/i);
	});
	it('bank text stays data: the cash-out suggestion is something you press, and flagged text keeps its warning', () => {
		// The loader only asks the one rule which withdrawals to offer; that rule compares text and nothing else.
		expect(dashServer).toContain('cashOutOffers({ today, cashSince, cashAccountIds: cashAccounts.map((a) => a.id), txs, inDollars: look.inDollars, hidden })');
		expect(read('src/lib/money-month.ts')).toContain('looksLikeCashOut(t.description) && !hidden.has(notCashKey(t.id))');
		const cash = read(`${PARTS_DIR}/CashForms.svelte`);
		expect(cash).toContain('<form method="POST" action="?/cashFromAtm" use:enhance={answered}>');
		// Two buttons on each offer, and "Not cash" only remembers the answer (the same "don't suggest again" the quick checks use).
		expect(cash).toContain('<input type="hidden" name="key" value={notCashKey(o.id)} />');
		expect(cash).toMatch(/<form method="POST" action="\?\/hideBill" use:enhance=\{answered\}>\s*<input type="hidden" name="key" value=\{notCashKey\(o\.id\)\} \/>\s*<button class="mbtn small">Not cash<\/button>/);
		// A press makes the row go away, so the app's answer is kept in the cash block itself (outside the list, which may now be empty).
		expect(cash).toContain("const answered = keepFormThen((said) => (answer = said && !said.bad ? said.text : ''));");
		// Spent cash is never cleared wholesale (the category box keeps its own choice, so the screen would show one
		// category and send another): each box is cleared by name, the category box is made afresh, the day stays.
		expect(cash).not.toMatch(/addForm|use:enhance=\{keepForm\}|form\.reset\(|await update\(\)/);
		expect(cash).toMatch(/const spentDone = keepFormThen\(\(said\) => \{\s*answer = '';\s*if \(!said \|\| said\.bad\) return;\s*amount = '';\s*what = '';\s*category = '';\s*round \+= 1;\s*\}\);/);
		expect(cash).toContain('<form method="POST" action="?/cashSpent" use:enhance={spentDone} class="form">');
		expect(cash).toContain('{#key round}<CategoryBox name="category" bind:value={category} {categories} label="Category for this cash" empty="Sort it later" />{/key}');
		expect(cash).toContain('<input type="date" name="posted_on" value={today} max={today} required />');
		expect(cash).toMatch(/const countDone = keepFormThen\(\(said\) => \{\s*answer = '';\s*if \(said && !said\.bad\) typed = '';\s*\}\);/);
		expect(cash).toContain('<form method="POST" action="?/cashCount" use:enhance={countDone} class="form">');
		expect(cash).toMatch(/\{\/if\}\s*\{#if answer\}<p class="say answer" role="status">\{answer\}<\/p>\{\/if\}\s*<\/div>/);
		expect(read('src/lib/forms.ts')).toMatch(/export const keepFormThen = [\s\S]{0,200}await update\(\{ reset: false \}\);\s*say\(formElement, result\);\s*after\(saidAfter\(result\)\);/);
		expect(cash).toContain('This text contained instructions. They were ignored: it’s just a description.');
		expect(cash).not.toContain('{@html');
		expect(screens).not.toContain('{@html');
	});
	it('the three quick checks are one press each, and "don’t suggest again" is remembered', () => {
		const checks = read(`${PARTS_DIR}/FirstTimeCheck.svelte`);
		for (const a of ['action="?/linkBill"', "x.kind === 'bill' ? '?/billDue' : '?/lineDue'", 'action="?/hideBill"']) expect(checks).toContain(a);
		expect(checks).toContain('value={sameKey(x.lineId, x.billId)}');
		expect(checks).toContain('value={noPayKey(x.billId)}');
		expect(checks).toContain('These totals may be a little off until you clear');
		for (const a of ['linkBill: formAction(dash.linkBillToLine)', 'billDue: formAction(dash.setBillDue)', 'lineDue: formAction(dash.setLineDue)']) expect(actions).toContain(a);
	});
	it('near-double category names are suggested on Setup; each merge is "Move one category into another", asked once', () => {
		const setup = workView('accounts');
		expect(setup).toContain('key="money-accounts-doubles"');
		expect(setup).toMatch(/<form method="POST" action="\?\/moveCategory"[\s\S]{0,120}?<input type="hidden" name="from" value=\{ask\.from\} \/><input type="hidden" name="category" value=\{ask\.to\} \/>\s*<span class="small">Move everything from “\{ask\.from\}” to “\{ask\.to\}”\?<\/span>\s*<button>Yes, move it<\/button>/);
		expect(setup).toContain('<input type="hidden" name="key" value={doubleKey(a, b)} /><button class="link">Not doubles</button>');
		// The question's form sits inside the question, so it must not close itself as it is sent: that
		// takes the form off the page first and nothing reaches the server (seen in the browser, 23 Dec 2026).
		const question = setup.slice(setup.indexOf('key="money-accounts-doubles"'), setup.indexOf('key="money-accounts-rules"'));
		expect(question).toContain('<form method="POST" action="?/moveCategory" use:enhance={movedDouble} class="row">');
		expect(question).not.toContain('onsubmit=');
		expect(read('src/routes/(app)/money/Work.svelte')).toMatch(/const movedDouble: SubmitFunction = async \(input\) => \{\s*const after = await keep\(input\);\s*return async \(r\) => \{\s*await after\?\.\(r\);\s*doubleAsk = null;/);
		// Changed on purpose in batch X-2: a category and its own sub-category are not doubles (one is put under the other).
		expect(read('src/lib/server/money/load.ts')).toContain('.filter(([a, b]) => !hidden.includes(doubleKey(a, b)) && !nested(a, b))');
	});
});

describe('X-1: the Money look and colours', () => {
	const css = read('src/lib/theme.css');
	/** A colour name's two values: in the plain block (dark backgrounds) and in the block for the two light backgrounds. */
	const token = (name: string) => ({
		dark: new RegExp(`\\n:root \\{[^}]*?--${name}: (#[0-9a-f]{6});`).exec(css)?.[1] ?? '',
		light: new RegExp(`\\n:root\\[data-base='paper'\\],\\n:root\\[data-base='cloud'\\] \\{[^}]*?--${name}: (#[0-9a-f]{6});`).exec(css)?.[1] ?? ''
	});
	// Batch Y-1 (Dave, 24 Dec 2026: the business "should be in blue"), changed on purpose: the blue that
	// was the plain colour (--data) is the business's own now (--biz). The four values are the same, so
	// what the colour checker found still holds. tests/y1.test.ts has the rest of the two-sides rule.
	const STATUS = ['ok', 'warn', 'over', 'biz'];

	it('green, orange, red and the business blue: one set for dark backgrounds, one for light', () => {
		// Changing one means running the colour checker again (the notes beside them in theme.css say what it found).
		expect(Object.fromEntries(STATUS.map((n) => [n, token(n)]))).toEqual({
			ok: { dark: '#34c284', light: '#009e73' },
			warn: { dark: '#ffa32b', light: '#d07000' },
			over: { dark: '#e5484d', light: '#b3261e' },
			biz: { dark: '#5b8def', light: '#2f5fd0' }
		});
		// Both light backgrounds get the light set, and nothing else in the style file sets these names.
		for (const n of STATUS) expect(css.match(new RegExp(`--${n}: #`, 'g')), n).toHaveLength(2);
	});
	it('each can be seen on all six backgrounds: 3 to 1 or better against the page and against a card', () => {
		const low: string[] = [];
		for (const b of PARTS.base.options) for (const n of STATUS) for (const surface of [b.bg, b.panel]) if (contrast(token(n)[b.mode], surface) < 3) low.push(`${n} on ${b.value} ${surface}`);
		expect(low).toEqual([]);
		expect(PARTS.base.options.map((b) => b.value)).toEqual(['black', 'ink', 'forest', 'slate', 'paper', 'cloud']);
		// On the dark backgrounds they clear the inset panels too.
		for (const b of PARTS.base.options.filter((b) => b.mode === 'dark')) for (const n of STATUS) expect(contrast(token(n).dark, b.panel2), `${n} on ${b.value} inset`).toBeGreaterThanOrEqual(3);
		// On the light ones green and orange don't, so the two parts drawn on inset panels carry no status mark.
		for (const part of ['ComingUp', 'CashForms']) expect(read(`${PARTS_DIR}/${part}.svelte`), part).not.toMatch(/Status(Icon|Tag|Bar)|var\(--(ok|warn|over)\)/);
	});
	it('the status colours are fills, lines and icons only: words stay in the text colours', () => {
		// The one place "color:" is set to green, orange or red is the icon itself (an SVG drawn in currentColor).
		const users = moneyScreenFiles().filter((f) => /(?<![-a-z])color: var\(--(ok|warn|over)\)/.test(read(f)));
		expect(users.map((f) => f.split(/[\\/]/).pop())).toEqual(['StatusIcon.svelte']);
		// A money-in amount on the working pages is the one place a side's colour is used for words (batch Y-1:
		// the colour of the side you're looking at), so each needs 4.5 to 1 against the page and a card on
		// every background. The business blue does as it is; the personal green has a darker one for words
		// on the two light backgrounds (--pers-ink).
		expect(read(`${ROUTES}/Work.svelte`)).toContain('.amt.in { color: var(--in-ink); }');
		const persInk = { dark: token('ok').dark, light: /--pers-ink: (#[0-9a-f]{6});/.exec(css)?.[1] ?? '' };
		expect(css).toContain('--pers-ink: var(--ok);'); // on dark backgrounds the green itself reads as words
		for (const b of PARTS.base.options) for (const surface of [b.bg, b.panel]) {
			expect(contrast(token('biz')[b.mode], surface), `blue words on ${b.value} ${surface}`).toBeGreaterThanOrEqual(4.5);
			expect(contrast(persInk[b.mode], surface), `green words on ${b.value} ${surface}`).toBeGreaterThanOrEqual(4.5);
		}
		// Nothing on Money's screens uses the app's rank greens any more.
		for (const f of moneyScreenFiles()) expect(read(f), f).not.toMatch(/var\(--rank-/);
	});
	it('inside Money the app’s accent steps back, so the only colours are each side’s own (green, blue), orange and red', () => {
		expect(read(`${ROUTES}/+layout.svelte`)).toContain('<div class="money-desk"');
		const desk = /\n\.money-desk \{([^}]*)\}/.exec(css)?.[1] ?? '';
		for (const line of ['--accent: var(--text);', '--on-accent: var(--bg);', '--accent-text: var(--text);']) expect(desk).toContain(line);
		// A link-style button on the working pages is underlined, so it still reads as something to press.
		expect(read(`${ROUTES}/Work.svelte`)).toMatch(/\.link \{[^}]*text-decoration: underline;/);
	});
	it('figures use the number typeface, which the app already carries (no add-on)', () => {
		expect(css).toContain("--font-fig: 'IBM Plex Mono', ui-monospace, monospace;");
		expect(css).toContain("@import '@fontsource/ibm-plex-mono/500.css';");
		expect(css).toMatch(/\.money-desk \.fig \{\s*font-family: var\(--font-fig\);\s*font-variant-numeric: tabular-nums;/);
		for (const [part, piece] of [['Scoreboard', '<span class="fig n">{fmt(m.spent)}</span>'], ['MiniScore', '<p class="fig n" title={formatMoney(m.spent)}>{fmt(m.spent)}</p>'], ['AccountsCard', '<span class="fig big">{formatMoney(safe.cents)}</span>']]) expect(read(`${PARTS_DIR}/${part}.svelte`), part).toContain(piece);
	});
	it('tidy-up: the teal "skipped on purpose" mark has its deep shade on both light backgrounds (Cloud had the bright one)', () => {
		expect(token('skip')).toEqual({ dark: '#2ee6c8', light: '#00746a' });
		for (const b of PARTS.base.options) for (const surface of [b.bg, b.panel, b.panel2]) expect(contrast(token('skip')[b.mode], surface), `${b.value} ${surface}`).toBeGreaterThanOrEqual(4.5);
	});
});
