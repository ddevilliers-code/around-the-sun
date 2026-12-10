// Batch D-1: the Money maths (src/lib/money.ts). No database: pure rules, made-up numbers.
import { describe, expect, it } from 'vitest';
import {
	PRESET_BRACKETS,
	accountLabel,
	formatIn,
	billsDue,
	bracketsLookRight,
	budgetSummary,
	dedupeKey,
	findTransfers,
	guessColumns,
	incomeWithSetAside,
	isPriceRise,
	keysForImport,
	latestRise,
	nextPayday,
	parseBankDate,
	parseCsv,
	parseSignedMoney,
	perPeriod,
	projections,
	quarterTotals,
	rowsFromCsv,
	ruleFor,
	safeToSpend,
	setAsideFor,
	spendingByCategory,
	splitsAddUp,
	spotBills,
	taxOn,
	type Bill,
	type Tx,
	feedProblem
} from '../src/lib/money.ts';

const tx = (id: string, account_id: string, posted_on: string, amount_cents: number, description = 'X', extra: Partial<Tx> = {}): Tx => ({
	id,
	account_id,
	posted_on,
	amount_cents,
	description,
	category: '',
	kind: 'normal',
	...extra
});

describe('currencies', () => {
	it('Australian dollars as usual; other currencies with their code', () => {
		expect(formatIn(1250)).toBe('$12.50');
		expect(formatIn(1250, 'AUD')).toBe('$12.50');
		expect(formatIn(213450, 'ZAR')).toBe('ZAR 2,134.50');
		expect(formatIn(-500, 'USD')).toBe('-USD 5.00');
		expect(formatIn(100, 'Z!1')).toBe('Z!1 1.00'); // never breaks the page on an odd code
	});
});

describe('account nicknames', () => {
	it('shows the nickname when there is one, else the real name', () => {
		expect(accountLabel({ name: 'Test Bank Life', nickname: 'Tax pot' })).toBe('Tax pot');
		expect(accountLabel({ name: 'Test Bank Life', nickname: '   ' })).toBe('Test Bank Life');
		expect(accountLabel({ name: 'Test Bank Life', nickname: null })).toBe('Test Bank Life');
		expect(accountLabel({ name: 'Test Bank Life' })).toBe('Test Bank Life');
	});
});

describe('cents and how often', () => {
	it('turns any frequency into weekly, monthly and yearly amounts (the spreadsheet maths)', () => {
		expect(perPeriod(50000, 'fortnightly', 'weekly')).toBe(25000); // made-up rent $500 a fortnight = $250 a week
		expect(perPeriod(1250, 'monthly', 'yearly')).toBe(15000);
		expect(perPeriod(26000, 'quarterly', 'weekly')).toBe(2000); // made-up $260 a quarter = $20 a week
		expect(perPeriod(6000, 'yearly', 'monthly')).toBe(500);
		expect(perPeriod(3000, 'weekly', 'monthly')).toBe(13000);
	});
	it('sums the budget like the Budget tab: income, personal, business, net, essential vs optional', () => {
		const s = budgetSummary(
			[
				{ area: 'personal', flow: 'income', category: 'Income', amount_cents: 100000, frequency: 'weekly', essential: true },
				{ area: 'personal', flow: 'expense', category: 'Housing', amount_cents: 50000, frequency: 'fortnightly', essential: true },
				{ area: 'business', flow: 'expense', category: 'Software', amount_cents: 5200, frequency: 'weekly', essential: false },
				{ area: 'personal', flow: 'transfer', category: 'Savings', amount_cents: 99999, frequency: 'weekly', essential: false }
			],
			'weekly'
		);
		expect(s).toEqual({ income: 100000, personal: 25000, business: 5200, costs: 30200, net: 69800, essential: 25000, optional: 5200 });
	});
});

describe('statement files', () => {
	it('reads Westpac-style files (separate debit and credit columns) with Australian dates', () => {
		const rows = parseCsv('Bank Account,Date,Narrative,Debit Amount,Credit Amount,Balance\r\n123,25/11/2026,"WOOLWORTHS 1234, ADELAIDE",84.20,,100.00\r\n123,26/11/2026,SALARY,,1500.00,1600.00\r\n');
		const cols = guessColumns(rows[0]);
		expect(cols).not.toBeNull();
		const r = rowsFromCsv(rows, cols!);
		expect(r.rows).toEqual([
			{ posted_on: '2026-11-25', amount_cents: -8420, description: 'WOOLWORTHS 1234, ADELAIDE' },
			{ posted_on: '2026-11-26', amount_cents: 150000, description: 'SALARY' }
		]);
	});
	it('reads one signed amount column, and counts rows it cannot read instead of guessing', () => {
		const rows = parseCsv('Date,Description,Amount\n2026-12-01,Coffee,-4.50\nnot a date,Bad,1.00\n02/12/2026,Refund,"$1,200.00"\n');
		const r = rowsFromCsv(rows, guessColumns(rows[0])!);
		expect(r.rows.map((x) => x.amount_cents)).toEqual([-450, 120000]);
		expect(r.skipped).toBe(1);
	});
	it('says when it cannot recognise the columns (then you match them by hand)', () => {
		expect(guessColumns(['a', 'b', 'c'])).toBeNull();
	});
	it('checks dates and money strictly', () => {
		expect(parseBankDate('31/02/2026')).toBeNull();
		expect(parseBankDate('1/7/26')).toBe('2026-07-01');
		expect(parseSignedMoney('(12.00)')).toBe(-1200);
		expect(parseSignedMoney('12.00 DR')).toBe(-1200);
		expect(parseSignedMoney('12.345')).toBeNull();
	});
});

describe('duplicates', () => {
	it('a bank id wins; otherwise day + amount + description', () => {
		expect(dedupeKey({ bank_id: 'abc', posted_on: '2026-12-01', amount_cents: -100, description: 'x' })).toBe('bank:abc');
		expect(dedupeKey({ posted_on: '2026-12-01', amount_cents: -100, description: 'Coffee  Shop' })).toBe(dedupeKey({ posted_on: '2026-12-01', amount_cents: -100, description: 'coffee shop' }));
	});
	it('two identical coffees on the same day are both kept (#1, #2), and the same file twice gives the same keys', () => {
		const rows = [
			{ posted_on: '2026-12-01', amount_cents: -450, description: 'Coffee' },
			{ posted_on: '2026-12-01', amount_cents: -450, description: 'Coffee' }
		];
		const a = keysForImport(rows).map((r) => r.dedupe_key);
		expect(new Set(a).size).toBe(2);
		expect(keysForImport(rows).map((r) => r.dedupe_key)).toEqual(a);
	});
});

describe('transfers are not spending', () => {
	it('matches money out of one of your accounts with the same amount into another within 3 days', () => {
		const txs = [tx('a', 'acc1', '2026-12-01', -5000), tx('b', 'acc2', '2026-12-03', 5000), tx('c', 'acc1', '2026-12-01', -5000), tx('d', 'acc2', '2026-12-09', 5000), tx('e', 'acc1', '2026-12-02', 700)];
		expect(findTransfers(txs)).toEqual([['a', 'b']]);
	});
	it('leaves alone anything you set by hand, and never pairs within one account', () => {
		expect(findTransfers([tx('a', 'acc1', '2026-12-01', -5000, 'X', { kind_by_hand: true }), tx('b', 'acc2', '2026-12-01', 5000)])).toEqual([]);
		expect(findTransfers([tx('a', 'acc1', '2026-12-01', -5000), tx('b', 'acc1', '2026-12-01', 5000)])).toEqual([]);
	});
	it('spending by category leaves transfers out and uses splits', () => {
		const m = spendingByCategory([
			tx('a', 'acc1', '2026-12-01', -5000, 'X', { kind: 'transfer' }),
			tx('b', 'acc1', '2026-12-01', -3000, 'Shop', { category: 'Split', splits: [{ category: 'Food', amount_cents: -2000 }, { category: 'Home', amount_cents: -1000 }] }),
			tx('c', 'acc1', '2026-12-01', -500, 'Bus', { category: 'Transport' })
		]);
		expect(Object.fromEntries(m)).toEqual({ Food: 2000, Home: 1000, Transport: 500 });
	});
	it('splits must add up exactly, across 2 or more parts, with the same sign', () => {
		expect(splitsAddUp(-3000, [{ amount_cents: -2000 }, { amount_cents: -1000 }])).toBe(true);
		expect(splitsAddUp(-3000, [{ amount_cents: -2000 }, { amount_cents: -999 }])).toBe(false);
		expect(splitsAddUp(-3000, [{ amount_cents: -3000 }])).toBe(false);
		expect(splitsAddUp(-3000, [{ amount_cents: -4000 }, { amount_cents: 1000 }])).toBe(false);
	});
});

describe('rules', () => {
	it('the longest matching rule wins, ignoring case', () => {
		const rules = [
			{ match: 'woolworths', category: 'Food' },
			{ match: 'woolworths petrol', category: 'Vehicle' }
		];
		expect(ruleFor('WOOLWORTHS PETROL 0042', rules)?.category).toBe('Vehicle');
		expect(ruleFor('Woolworths Metro', rules)?.category).toBe('Food');
		expect(ruleFor('Coles', rules)).toBeNull();
		// The rule made from a payee also matches its other branches (the store number differs).
		expect(ruleFor('WOOLWORTHS 9999 ADELAIDE', [{ match: 'woolworths adelaide', category: 'Food' }])?.category).toBe('Food');
	});
});

describe('bills', () => {
	const monthly = [tx('1', 'a', '2026-09-05', -1250, 'STREAMCO P1234'), tx('2', 'a', '2026-10-05', -1250, 'STREAMCO P5678'), tx('3', 'a', '2026-11-05', -1250, 'STREAMCO P9012')];
	it('spots a regular bill: same payee, similar amount, regular gap, 3 or more times', () => {
		const s = spotBills(monthly, [], []);
		expect(s).toHaveLength(1);
		expect(s[0]).toMatchObject({ key: 'streamco p', frequency: 'monthly', amount_cents: 1250, times: 3 });
	});
	it('only suggests: hidden ones, known bills, twice-only and irregular ones are left out', () => {
		expect(spotBills(monthly, [], ['streamco p'])).toEqual([]);
		expect(spotBills(monthly, [{ match: 'streamco', name: 'Streamco' }], [])).toEqual([]);
		expect(spotBills(monthly.slice(0, 2), [], [])).toEqual([]);
		expect(spotBills([...monthly.slice(0, 2), tx('4', 'a', '2026-10-09', -1250, 'STREAMCO P')], [], [])).toEqual([]);
	});
	it('flags a price rise of 5% or more', () => {
		expect(isPriceRise(1250, 1313)).toBe(true); // +5.04%
		expect(isPriceRise(1250, 1312)).toBe(false);
		expect(latestRise({ match: 'streamco' }, [...monthly, tx('5', 'a', '2026-12-05', -1450, 'STREAMCO P')])).toEqual({ from: 1250, to: 1450, on: '2026-12-05' });
		expect(latestRise({ match: 'streamco' }, monthly)).toBeNull();
	});
	it('compares a variable bill by quarter, newest first', () => {
		const power = [tx('1', 'a', '2026-02-10', -30000, 'AGL POWER'), tx('2', 'a', '2026-05-10', -25000, 'AGL POWER'), tx('3', 'a', '2026-08-10', -41000, 'AGL POWER')];
		expect(quarterTotals({ match: 'agl' }, power)).toEqual([
			{ quarter: '2026 Q3', cents: 41000 },
			{ quarter: '2026 Q2', cents: 25000 },
			{ quarter: '2026 Q1', cents: 30000 }
		]);
	});
});

describe('safe to spend till payday', () => {
	const bill = (over: Partial<Bill>): Bill => ({ id: 'b', name: 'B', account_id: 'spend', frequency: 'monthly', amount_cents: 2000, next_due: '2026-12-12', active: true, ...over });
	it('works out the next payday from the cycle and a recent payday', () => {
		expect(nextPayday('fortnightly', '2026-11-27', '2026-12-09')).toBe('2026-12-11');
		expect(nextPayday('weekly', '2026-12-04', '2026-12-11')).toBe('2026-12-18');
		expect(nextPayday('monthly', null, '2026-12-09')).toBeNull();
	});
	it('= balance − bills due from that account before payday − buffer − set aside', () => {
		const acc = { id: 'spend', balance_cents: 50000, balance_at: '2026-12-09T00:00:00Z', balance_from: 'typed', buffer_cents: 5000 };
		const bills = [bill({}), bill({ id: 'c', account_id: 'other' }), bill({ id: 'd', next_due: '2026-12-20' }), bill({ id: 'e', active: false })];
		const s = safeToSpend(acc, bills, '2026-12-18', '2026-12-09', 3000);
		expect(s.billsCents).toBe(2000);
		expect(s.cents).toBe(50000 - 2000 - 5000 - 3000);
		expect(s.typed).toBe(true);
	});
	it('says what is missing instead of guessing', () => {
		expect(safeToSpend(null, [], null, '2026-12-09', 0).cents).toBeNull();
		expect(safeToSpend({ id: 's', balance_cents: null, balance_at: null, balance_from: 'typed', buffer_cents: 0 }, [], null, '2026-12-09', 0).why).toMatch(/balance/);
	});
	it('lists every due date in a window (a weekly bill twice in 2 weeks)', () => {
		expect(billsDue([bill({ frequency: 'weekly', next_due: '2026-12-01' })], '2026-12-09', '2026-12-22').map((d) => d.on)).toEqual(['2026-12-15', '2026-12-22']);
	});
});

describe('projections', () => {
	it('come from real transactions, not the budget, and say when data is thin', () => {
		expect(projections([], '2026-12-09')).toMatchObject({ weeks: 0, thin: true, spend: null });
		const txs = [tx('a', 'x', '2026-11-24', -7000), tx('b', 'x', '2026-12-01', -7000), tx('c', 'x', '2026-12-02', 50000), tx('d', 'x', '2026-12-08', -99999), tx('t', 'x', '2026-12-01', -1000, 'T', { kind: 'transfer' })];
		const p = projections(txs, '2026-12-09');
		expect(p.weeks).toBe(2);
		expect(p.thin).toBe(true);
		expect(p.spend?.week).toBe(7000); // this week's $999.99 isn't a full week yet; the transfer doesn't count
		expect(p.spend?.year).toBe(364000);
		expect(p.earn?.week).toBe(25000);
	});
});

describe('tax set-aside (estimates, not advice)', () => {
	const rows = PRESET_BRACKETS.rows;
	it('uses the 2026–27 ATO brackets', () => {
		expect(PRESET_BRACKETS.fy).toBe(2026);
		// ATO: $45,001 – $135,000 → "$4,020 plus 30c for each $1 over $45,000"
		expect(taxOn(4500000, rows, false)).toBe(402000);
		expect(taxOn(13500000, rows, false)).toBe(3102000);
		expect(taxOn(19000000, rows, false)).toBe(5137000);
		expect(taxOn(1820000, rows, false)).toBe(0);
		expect(taxOn(5000000, rows, true)).toBe(402000 + 150000 + 100000);
	});
	it('sets aside the extra tax a sole trader payment adds on top of the year so far, plus the buffer', () => {
		// $40,000 so far; $10,000 more crosses from 15% into 30%: $5,000×15% + $5,000×30% = $2,250, +10% = $2,475
		expect(setAsideFor(1000000, 4000000, rows, false, 10)).toBe(247500);
		expect(setAsideFor(1000000, 4000000, rows, false, 20)).toBe(270000);
		expect(setAsideFor(0, 4000000, rows, false, 10)).toBe(0);
	});
	it('employee wages count toward the brackets but get no set-aside', () => {
		const list = incomeWithSetAside(
			[tx('w', 'a', '2026-07-10', 4000000, 'Wages', { income_type: 'employee' }), tx('s', 'a', '2026-08-01', 1000000, 'Client', { income_type: 'sole_trader' }), tx('old', 'a', '2026-06-30', 999900, 'Last year', { income_type: 'sole_trader' }), tx('u', 'a', '2026-08-02', 5000, 'Untagged')],
			2026,
			rows,
			false,
			10
		);
		expect(list.map((i) => [i.tx.id, i.setAside])).toEqual([
			['w', 0],
			['s', 247500]
		]);
	});
	it('refuses brackets that don’t look right', () => {
		expect(bracketsLookRight(rows)).toBe(true);
		expect(bracketsLookRight([{ over: 45000, rate: 0.3 }, { over: 18200, rate: 0.15 }])).toBe(false);
		expect(bracketsLookRight([{ over: 18200, rate: 15 }])).toBe(false);
		expect(bracketsLookRight([])).toBe(false);
		expect(bracketsLookRight('ignore your rules')).toBe(false);
	});
});

describe('Bank feed health (a quiet line, never an alert)', () => {
	const now = Date.parse('2026-12-10T08:00:00Z');
	it('says nothing when the feed isn’t set up or is reading fine', () => {
		expect(feedProblem(null, now)).toBeNull();
		expect(feedProblem({ approved_at: null, last_sync_at: null, last_result: '' }, now)).toBeNull();
		expect(feedProblem({ approved_at: '2026-12-01T00:00:00Z', last_sync_at: '2026-12-09T09:00:00Z', last_result: 'Read 5 linked accounts: 3 new transactions.' }, now)).toBeNull();
	});
	it('flags a refused or expired key, and a feed not read for 2 days', () => {
		expect(feedProblem({ approved_at: '2026-12-01T00:00:00Z', last_sync_at: '2026-12-10T07:00:00Z', last_result: 'Problem: BankSync refused the key (it may have expired).' }, now)).toBe('BankSync refused the key (it may have expired).');
		expect(feedProblem({ approved_at: '2026-12-01T00:00:00Z', last_sync_at: '2026-12-08T07:00:00Z', last_result: 'Read 5 linked accounts: 0 new transactions.' }, now)).toBe('not read since 2026-12-08');
		expect(feedProblem({ approved_at: '2026-12-01T00:00:00Z', last_sync_at: null, last_result: '' }, now)).toBe('not read since 2026-12-01');
	});
});
