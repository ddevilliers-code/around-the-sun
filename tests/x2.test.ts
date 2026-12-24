// Batch X-2 (Dave's plan of 23 Dec 2026): Money's plan page. "Every dollar gets a job", limits
// that follow what you really spend, saving up for later costs, and sub-categories. This file
// needs no database: every sum is checked against a made-up month whose totals were added up by
// hand first (the working is in the comments). No real figures: the people here are made up.
// The database side (update 0047, who can see what, the guardrails) is in tests/x2-db.test.ts.
import { describe, expect, it } from 'vitest';
import { readFileSync } from 'node:fs';
import { buildLedger, categoryTree, clockFor, fullMonthsBefore, moneyIn, sideMonth, usualMonthIn, NO_TREE, type MonthAccount, type MonthBill, type MonthLine, type MonthTx } from '../src/lib/money-month.ts';
import {
	HINT_MIN_CENTS,
	HINT_PCT,
	PUT_BY_ITEM,
	SAVINGS_CATEGORY,
	categoryPath,
	dueFromSavingUp,
	dueMonthWords,
	dueNowWords,
	jobsHeadline,
	limitHints,
	monthJobs,
	monthsApart,
	nestProblem,
	oneOffsIn,
	putByAmount,
	putByWords,
	roundAt,
	savingUp,
	setAsideLines,
	usualKept,
	usualKey,
	usualSpend,
	type Jobs
} from '../src/lib/money-plan.ts';
import { exactMoney, inLabel, planCounted, planLine, wholeDollars } from '../src/lib/money-dash.ts';
import { buildPlan, monthBills, monthLines, parentNames, sideJobs, taxLanded } from '../src/lib/server/money/plan.ts';
import { ACTIONS } from '../src/lib/server/safety/registry.ts';
import { BACKUP_TABLES } from '../src/lib/server/backup/format.ts';
import { DB_VERSION } from '../src/lib/db-version.ts';
import { MONEY_DOORS, MONTHS_AHEAD } from '../src/lib/money-screens.ts';
import { findPlaces, placeHref } from '../src/lib/search-places.ts';
import { moneyScreenFiles, moneyScreens, workView } from './money-screens.ts';

const $ = (dollars: number) => Math.round(dollars * 100);
const TODAY = '2026-12-23'; // a Wednesday, day 23 of 31
const DEC = '2026-12';

// ---- a made-up December ------------------------------------------------------------------------

const accounts: MonthAccount[] = [
	{ id: 'p-spend', area: 'personal', currency: 'AUD', parent_id: null, job: 'spending' },
	{ id: 'p-save', area: 'personal', currency: 'AUD', parent_id: null, job: 'savings' },
	{ id: 'b-main', area: 'business', currency: 'AUD', parent_id: null, job: 'business' }
];

const bill = (id: string, name: string, match: string, account_id: string, frequency: MonthBill['frequency'], dollars: number, next_due: string | null, extra: Partial<MonthBill> = {}): MonthBill => ({ id, name, match, account_id, frequency, amount_cents: $(dollars), next_due, active: true, budget_line_id: null, created_on: '2026-06-01', ...extra });
const bills: MonthBill[] = [
	bill('rent', 'Rent', 'ray white', 'p-spend', 'monthly', 800, '2026-12-01'),
	bill('chat', 'ChatBot Pro', 'chatbot', 'p-spend', 'monthly', 30, '2026-12-10', { budget_line_id: 'l-subs' }),
	bill('rego', 'Car rego', 'service sa', 'p-spend', 'yearly', 780, '2027-03-14'), // a later cost: $65 a month
	bill('water', 'Water', 'sa water', 'p-spend', 'quarterly', 210, '2026-12-18'), // due this month, then March
	bill('xero', 'Xero', 'xero', 'b-main', 'monthly', 35, '2026-12-20')
];

const line = (id: string, area: MonthLine['area'], category: string, item: string, dollars: number, frequency: MonthLine['frequency'], extra: Partial<MonthLine & { created_on: string | null }> = {}): MonthLine & { created_on?: string | null } => ({ id, area, flow: 'expense', category, item, amount_cents: $(dollars), frequency, next_due: null, ...extra });
const lines = [
	line('l-groc', 'personal', 'Groceries', 'Groceries', 100, 'weekly'), // $433.33 a month
	line('l-subs', 'personal', 'Subscriptions', 'Subscriptions', 60, 'monthly'), // the $30 ChatBot bill is linked: $30 left
	line('l-ai', 'personal', 'AI tools', 'AI tools', 25, 'monthly'), // a sub-category of Subscriptions
	line('l-ins', 'personal', 'Insurance', 'Contents insurance', 600, 'yearly', { next_due: '2027-06-10' }),
	line('l-gift', 'personal', 'Gifts', 'Christmas presents', 200, 'once', { next_due: '2026-12-20' }),
	line('l-trip', 'personal', 'Travel', 'Flights home', 900, 'once', { next_due: '2027-04-05', created_on: '2026-11-15' }),
	line('l-tyres', 'personal', 'Car', 'New tyres', 400, 'yearly'), // no date yet
	line('l-save', 'personal', SAVINGS_CATEGORY, 'Emergency fund', 50, 'weekly', { flow: 'transfer' }), // $216.67 a month
	line('l-putby', 'personal', SAVINGS_CATEGORY, PUT_BY_ITEM, 159, 'once', { flow: 'transfer', next_due: '2026-12-23' }),
	line('l-pay', 'personal', 'Pay', 'Wages', 3000, 'monthly', { flow: 'income' }),
	line('l-soft', 'business', 'Software', 'Software', 60, 'monthly'),
	line('l-ads', 'business', 'Advertising', 'Ads', 100, 'monthly')
];

const tx = (id: string, account_id: string, posted_on: string, dollars: number, description: string, category = '', extra: Partial<MonthTx> = {}): MonthTx => ({ id, account_id, posted_on, amount_cents: $(dollars), description, category, kind: 'normal', ...extra });
const txs: MonthTx[] = [
	// Personal, December
	tx('t-rent', 'p-spend', '2026-12-01', -800, 'RAY WHITE RENT', 'Rent'),
	tx('t-chat', 'p-spend', '2026-12-10', -30, 'CHATBOT PRO', 'AI tools'),
	tx('t-water', 'p-spend', '2026-12-18', -210, 'SA WATER', 'Utilities'),
	tx('t-coles', 'p-spend', '2026-12-05', -180, 'COLES 55', 'Groceries'),
	tx('t-coles2', 'p-spend', '2026-12-19', -290, 'COLES 55', 'groceries'),
	tx('t-madeup-ai', 'p-spend', '2026-12-07', -40, 'MADEUP AI CO', 'AI tools'),
	tx('t-stream', 'p-spend', '2026-12-12', -20, 'STREAMCO', 'Subscriptions'),
	tx('t-kmart', 'p-spend', '2026-12-09', -45, 'KMART', 'Home'),
	tx('t-myst', 'p-spend', '2026-12-21', -12, 'SQ *UNKNOWN'),
	tx('t-gift', 'p-spend', '2026-12-18', -150, 'MYER', 'Gifts'),
	tx('t-clink', 'p-spend', '2026-12-09', 900, 'CENTRELINK', '', { income_type: 'social_security' }),
	tx('t-wage', 'p-spend', '2026-12-15', 400, 'EVENT SERVICES PAY', '', { income_type: 'employee' }),
	// A move to your own savings: both halves on the same side, so it is neither in nor out.
	tx('t-tosave', 'p-spend', '2026-12-10', -200, 'TO SAVINGS', '', { kind: 'transfer', transfer_pair: 't-tosave-in' }),
	tx('t-tosave-in', 'p-save', '2026-12-10', 200, 'FROM SPENDING', '', { kind: 'transfer', transfer_pair: 't-tosave' }),
	// Business, December
	tx('t-inv', 'b-main', '2026-12-04', 2200, 'ACME PTY LTD INV 12', '', { income_type: 'sole_trader' }),
	tx('t-xero', 'b-main', '2026-12-20', -35, 'XERO AU', 'Software'),
	tx('t-figma', 'b-main', '2026-12-07', -45, 'FIGMA', 'Software'),
	tx('t-ads', 'b-main', '2026-12-13', -130, 'META ADS', 'Advertising'),
	// Paying yourself: both halves found.
	tx('t-draw-out', 'b-main', '2026-12-16', -1500, 'TRANSFER TO PERSONAL', '', { kind: 'transfer', transfer_pair: 't-draw-in' }),
	tx('t-draw-in', 'p-spend', '2026-12-16', 1500, 'FROM BUSINESS', '', { kind: 'transfer', transfer_pair: 't-draw-out' }),
	// Earlier months (personal only: the business has no full month of history yet)
	tx('t-nov-rent', 'p-spend', '2026-11-01', -800, 'RAY WHITE RENT', 'Rent'),
	tx('t-nov-groc', 'p-spend', '2026-11-12', -560, 'COLES 55', 'Groceries'),
	tx('t-nov-subs', 'p-spend', '2026-11-15', -22, 'STREAMCO', 'Subscriptions'),
	tx('t-nov-home', 'p-spend', '2026-11-20', -90, 'KMART', 'Home'),
	tx('t-nov-eat', 'p-spend', '2026-11-22', -15, 'CAFE BRIO', 'Eating out'),
	tx('t-nov-pay', 'p-spend', '2026-11-10', 800, 'CENTRELINK', '', { income_type: 'social_security' }),
	tx('t-oct-groc', 'p-spend', '2026-10-12', -500, 'COLES 55', 'Groceries'),
	tx('t-oct-ai', 'p-spend', '2026-10-15', -30, 'MADEUP AI CO', 'AI tools'),
	tx('t-oct-pay', 'p-spend', '2026-10-10', 1000, 'CENTRELINK', '', { income_type: 'social_security' }),
	tx('t-sep', 'p-spend', '2026-09-20', -10, 'COLES 55', 'Groceries') // the first thing the app holds: September is not a full month
];

// "AI tools" sits under "Subscriptions". A third level is not a thing: "Chatbots" under "AI tools" stands by itself.
const categories = [
	{ id: 'c-subs', name: 'Subscriptions', parent_id: null },
	{ id: 'c-ai', name: 'AI tools', parent_id: 'c-subs' }
];
const tree = categoryTree(categories);

const ledger = buildLedger({ accounts, bills, txs });
const side = (s: 'personal' | 'business', month = DEC, today = TODAY, t = tree) => sideMonth({ side: s, month, today, accounts, bills, lines, ledger, tree: t });
const personal = side('personal');
const business = side('business');
const inP = moneyIn({ side: 'personal', month: DEC, accounts, txs });
const inB = moneyIn({ side: 'business', month: DEC, accounts, txs });
const box = (s: typeof personal, id: 'bills' | 'everyday' | 'later') => s.boxes.find((b) => b.id === id)!;
const row = (s: typeof personal, label: string) => s.boxes.flatMap((b) => b.rows).find((r) => r.label === label)!;
const jobsOf = (over: Partial<Jobs>): Jobs => ({ in: 0, movedOut: 0, tax: null, boxes: { bills: 0, everyday: 0, later: 0 }, outside: 0, setAside: 0, jobs: 0, left: 0, ...over });

describe('X-2: the made-up month itself (so the sums below rest on known ground)', () => {
	it('the three boxes add up as worked by hand', () => {
		// Bills: Rent 800 + ChatBot Pro 30, both paid.
		expect(box(personal, 'bills')).toMatchObject({ limit: $(830), spent: $(830) });
		// Everyday: Groceries 433.33 (100 a week) + Subscriptions 55 (30 left of its own line + 25 for AI tools).
		// Spent: 470 + 60 + Home 45 + 12 not sorted yet.
		expect(box(personal, 'everyday')).toMatchObject({ limit: $(488.33), spent: $(587) });
		// Now and then: the Water bill 210 (paid) + Christmas presents 200 (150 spent).
		expect(box(personal, 'later')).toMatchObject({ limit: $(410), spent: $(360) });
		expect(personal).toMatchObject({ limit: $(1728.33), spent: $(1777) });
		expect(business).toMatchObject({ limit: $(195), spent: $(210) });
	});
	it('money in is what landed: Centrelink 900 + wages 400, plus 1,500 paid to yourself from the business', () => {
		expect(inP).toMatchObject({ landed: $(1300), payments: 2, fromOtherSide: $(1500), toOtherSide: 0, total: $(2800) });
		expect(inB).toMatchObject({ landed: $(2200), fromOtherSide: 0, toOtherSide: $(1500), total: $(2200) });
	});
});

describe('X-2 sums: every dollar gets a job', () => {
	// Personal: 2,800.00 in.
	//   tax top-up 76.00 + boxes 1,728.33 + already spent outside the plan 98.67 + savings 375.67 = 2,278.67
	//   outside the plan: Groceries 36.67 over, Subscriptions 5.00 over, Home 45.00 and 12.00 not sorted (no limit)
	//   savings: Emergency fund 50 a week = 216.67 a month, plus 159.00 put by this month
	const aside = setAsideLines(lines, 'personal', DEC);
	const jobsP = monthJobs({ moneyIn: inP, month: personal, tax: $(76), setAside: aside.total });
	// Business: 2,200.00 in. 1,500.00 paid to yourself + tax and super 682.00 + boxes 195.00 + 30.00 over on Advertising = 2,407.00
	const jobsB = monthJobs({ moneyIn: inB, month: business, tax: $(682), setAside: 0 });

	it('each side is planned on its own, and what is left has no job yet', () => {
		expect(jobsP).toEqual({ in: $(2800), movedOut: 0, tax: $(76), boxes: { bills: $(830), everyday: $(488.33), later: $(410) }, outside: $(98.67), setAside: $(375.67), jobs: $(2278.67), left: $(521.33) });
		expect(jobsHeadline(jobsP, personal.clock)).toBe('$2,278.67 of the $2,800.00 that has landed has a job');
		expect(jobsHeadline(jobsP, personal.clock, wholeDollars)).toBe('$2,279 of the $2,800 that has landed has a job');
	});
	it('the jobs are listed to the cent, so the parts add up to what landed', () => {
		// The sum: every job, and what has no job yet, come to what landed, to the cent.
		const parts = (j: typeof jobsP) => j.movedOut + (j.tax ?? 0) + j.boxes.bills + j.boxes.everyday + j.boxes.later + j.outside + j.setAside;
		expect(parts(jobsP)).toBe(jobsP.jobs);
		expect(parts(jobsP) + jobsP.left).toBe(jobsP.in);
		expect(parts(jobsB) + jobsB.left).toBe(jobsB.in);
		// Why not whole dollars: 661.00 + 809.66 + 300.00 + 166.67 + 737.67 is 2,675.00, but rounded one by one
		// they come to 2,676. That is what the first version of the legend showed.
		const cents = [66100, 80966, 30000, 16667, 73767];
		expect(cents.reduce((a, b) => a + b, 0)).toBe(267500);
		expect(cents.map((c) => Math.round(c / 100)).reduce((a, b) => a + b, 0)).toBe(2676);
		// So the legend shows each figure to the cent (whole dollars only when it is one), and "How this adds up" every cent.
		expect(cents.map((c) => exactMoney(c))).toEqual(['$661', '$809.66', '$300', '$166.67', '$737.67']);
		const card = read('src/lib/components/money/PlanJobs.svelte');
		expect(card).toContain('<li title={s.note}><i class="sq" style:background={tint(s.tint)}></i>{s.label} <span class="fig" title={formatMoney(s.cents)}>{exactMoney(s.cents)}</span></li>');
		expect(card).toContain('<li><i class="sq none"></i>No job yet <span class="fig" title={formatMoney(j.left)}>{exactMoney(j.left)}</span></li>');
		expect(card).toContain('<dd class="fig">− {formatMoney(s.cents)}</dd>');
	});
	it('paying yourself is not a cost on the business side, but it is no longer there to hand out; tax comes first', () => {
		expect(jobsB).toEqual({ in: $(2200), movedOut: $(1500), tax: $(682), boxes: { bills: $(35), everyday: $(160), later: 0 }, outside: $(30), setAside: 0, jobs: $(2407), left: $(-207) });
		// The same money is money in for Personal: it is in the 2,800 above, and no cost anywhere.
		expect(inP.fromOtherSide).toBe(jobsB.movedOut);
		expect(business.spent).toBe($(210)); // Xero 35 + Figma 45 + ads 130: the 1,500 is not in it
	});
	it('less landed than the plan needs is said plainly', () => {
		expect(jobsHeadline(jobsB, business.clock)).toBe('The plan needs $207.00 more than has landed so far');
		expect(jobsHeadline(jobsB, clockFor('2026-11', TODAY))).toBe('The plan needed $207.00 more than came in');
	});
	it('money already spent is never shown as still free: a row counts at its limit, or at what was spent when that is more', () => {
		// Gifts has 50 of its 200 left: that 50 is still in the plan (the limit), so it is not free.
		expect(row(personal, 'Gifts')).toMatchObject({ limit: $(200), spent: $(150) });
		// Take the overspending and the unplanned rows away and "outside the plan" is nothing.
		const within = { ...personal, boxes: personal.boxes.map((b) => ({ ...b, rows: b.rows.filter((r) => r.spent <= r.limit) })) };
		expect(monthJobs({ moneyIn: inP, month: within, tax: null, setAside: 0 })).toMatchObject({ outside: 0, jobs: $(1728.33), left: $(1071.67) });
	});
	it('a month the Tax page does not work out has its tax left out, not guessed', () => {
		const j = monthJobs({ moneyIn: inB, month: business, tax: null, setAside: 0 });
		expect(j).toMatchObject({ tax: null, jobs: $(1725), left: $(475) });
		expect(jobsHeadline(j, business.clock)).toBe('$1,725.00 of the $2,200.00 that has landed has a job');
	});
	it('the first line, for every case', () => {
		const now = clockFor(DEC, TODAY);
		const past = clockFor('2026-11', TODAY);
		const ahead = clockFor('2027-01', TODAY);
		expect(jobsHeadline(jobsOf({}), now)).toBe('Nothing has landed yet this month');
		expect(jobsHeadline(jobsOf({}), past)).toBe('Nothing landed that month');
		expect(jobsHeadline(jobsOf({}), ahead)).toBe('Nothing has landed yet: this month hasn’t started');
		expect(jobsHeadline(jobsOf({ in: $(500), jobs: $(500), left: 0 }), now)).toBe('All $500.00 that has landed has a job');
		expect(jobsHeadline(jobsOf({ in: $(500), jobs: $(500), left: 0 }), past)).toBe('All $500.00 that landed had a job');
		expect(jobsHeadline(jobsOf({ in: $(500), jobs: $(350), left: $(150) }), past)).toBe('$350.00 of the $500.00 that landed had a job');
		// A plan with nothing landed yet is not "short": there is nothing to be short of.
		expect(jobsHeadline(jobsOf({ in: 0, jobs: $(900), left: $(-900) }), ahead)).toBe('Nothing has landed yet: this month hasn’t started');
	});
	it('the dashboard’s "spare" is the plan page’s "No job yet": one sum, used by both', () => {
		const both = sideJobs({ side: 'personal', month: DEC, sm: personal, moneyIn: inP, lines, tax: $(76) });
		expect(both.jobs).toEqual(jobsP);
		expect(both.aside.total).toBe($(375.67));
		expect(planLine(both.jobs, personal)).toEqual({ kind: 'spare', cents: $(521.33), words: 'spare if you stick to the rest of the plan' });
		expect(planCounted(both.jobs, 'personal')).toBe('$98.67 already spent outside the plan, $76.00 tax to put aside and $375.67 for savings');
		expect(planLine(jobsB, business)).toEqual({ kind: 'short', cents: $(207), words: 'less has landed so far than the plan needs' });
		expect(planCounted(jobsB, 'business')).toBe('$30.00 already spent outside the plan, $682.00 tax to put aside and $1,500.00 paid to yourself');
		// The dashboard's loader and the plan's builder both go through sideJobs, and nothing else works the sum out.
		const dash = read('src/lib/server/money/dashboard.ts');
		expect(dash).toContain('sideJobs({');
		expect(read('src/lib/server/money/plan.ts')).toContain('const { jobs, aside } = sideJobs({ side, month, sm, moneyIn: inn, lines, tax: tax[side] });');
		expect(read('src/lib/components/money/Scoreboard.svelte')).toContain('const plan = $derived(planLine(s.jobs, m));');
	});
});

describe('X-2 sums: tax to put aside on what landed', () => {
	const aside = {
		fy: 2026,
		rows: [
			{ paid_on: '2026-12-04', tax: $(440), super: $(242) },
			{ paid_on: '2026-11-20', tax: $(100), super: $(55) }
		],
		benefits: [
			{ id: 't-clink', on: '2026-12-09', topUp: $(76) },
			{ id: 't-biz-benefit', on: '2026-12-11', topUp: $(9) },
			{ id: '', on: '2026-12-22', topUp: $(10) },
			{ id: 't-nov-pay', on: '2026-11-10', topUp: $(50) }
		]
	} as never;
	const sideOfTx = (id: string) => (id === 't-biz-benefit' ? 'business' : 'personal') as 'personal' | 'business';
	it('invoice payments are the business’s; a Centrelink top-up belongs to the side its payment landed on', () => {
		// Business: 440 + 242 on the December payment, + 9. Personal: 76 + 10 (a payment with no bank row counts as personal).
		expect(taxLanded({ month: DEC, aside, sideOfTx })).toEqual({ personal: $(86), business: $(691) });
		expect(taxLanded({ month: '2026-11', aside, sideOfTx })).toEqual({ personal: $(50), business: $(155) });
		expect(taxLanded({ month: '2027-01', aside, sideOfTx })).toEqual({ personal: 0, business: 0 });
	});
	it('a month outside the financial year the Tax page works out is not guessed', () => {
		expect(taxLanded({ month: '2026-06', aside, sideOfTx })).toEqual({ personal: null, business: null }); // 2025–26
		expect(taxLanded({ month: '2027-07', aside, sideOfTx })).toEqual({ personal: null, business: null }); // 2027–28
		expect(taxLanded({ month: '2026-07', aside, sideOfTx })).toEqual({ personal: 0, business: 0 }); // the year's first month
		expect(taxLanded({ month: '2027-06', aside, sideOfTx })).toEqual({ personal: 0, business: 0 }); // and its last
	});
});

describe('X-2 sums: savings you have marked, and one-off costs for one month', () => {
	it('a weekly to monthly savings line counts at its month’s worth; a one-off counts in the month it is dated', () => {
		expect(setAsideLines(lines, 'personal', DEC)).toEqual({
			lines: [
				{ id: 'l-save', item: 'Emergency fund', cents: $(216.67), once: false, putBy: false },
				{ id: 'l-putby', item: PUT_BY_ITEM, cents: $(159), once: true, putBy: true }
			],
			total: $(375.67)
		});
		// January: the one-off was December's, so only the weekly one is left.
		expect(setAsideLines(lines, 'personal', '2027-01')).toEqual({ lines: [{ id: 'l-save', item: 'Emergency fund', cents: $(216.67), once: false, putBy: false }], total: $(216.67) });
		expect(setAsideLines(lines, 'business', DEC)).toEqual({ lines: [], total: 0 });
	});
	it('a quarterly savings line counts only in the months it falls due; costs and income are never savings', () => {
		const more = [
			line('q', 'personal', SAVINGS_CATEGORY, 'Holiday fund', 300, 'quarterly', { flow: 'transfer', next_due: '2026-12-28' }),
			line('zero', 'personal', SAVINGS_CATEGORY, 'Nothing', 0, 'monthly', { flow: 'transfer' }),
			line('cost', 'personal', SAVINGS_CATEGORY, 'A cost filed under Savings', 40, 'monthly'),
			// A line you named like the app's own, but every month: it is yours, not the app's one-off.
			line('own', 'personal', SAVINGS_CATEGORY, PUT_BY_ITEM, 20, 'monthly', { flow: 'transfer' })
		];
		expect(setAsideLines(more, 'personal', DEC)).toEqual({
			lines: [
				{ id: 'q', item: 'Holiday fund', cents: $(300), once: false, putBy: false },
				{ id: 'own', item: PUT_BY_ITEM, cents: $(20), once: false, putBy: false }
			],
			total: $(320)
		});
		expect(setAsideLines(more, 'personal', '2027-01').total).toBe($(20));
		expect(setAsideLines(more, 'personal', '2027-03').total).toBe($(320));
	});
	it('one-off costs added for a month are listed for that month only, soonest first', () => {
		expect(oneOffsIn(lines, 'personal', DEC)).toEqual([{ id: 'l-gift', item: 'Christmas presents', category: 'Gifts', cents: $(200), due: '2026-12-20' }]);
		expect(oneOffsIn(lines, 'personal', '2027-04')).toEqual([{ id: 'l-trip', item: 'Flights home', category: 'Travel', cents: $(900), due: '2027-04-05' }]);
		expect(oneOffsIn(lines, 'personal', '2027-01')).toEqual([]);
		expect(oneOffsIn(lines, 'business', DEC)).toEqual([]);
		// Savings marked for the month are not costs: they are listed with the savings above.
		expect(oneOffsIn(lines, 'personal', DEC).map((l) => l.id)).not.toContain('l-putby');
	});
});

describe('X-2 sums: limits that follow real life', () => {
	const months = fullMonthsBefore({ side: 'personal', month: DEC, accounts, txs });
	const usual = usualSpend({ side: 'personal', months, ledger, tree });

	it('a usual month is the average of the full months the app holds, up to three', () => {
		// The first thing the app holds is 20 September, so September is not a full month.
		expect(months).toEqual(['2026-10', '2026-11']);
		expect(fullMonthsBefore({ side: 'business', month: DEC, accounts, txs })).toEqual([]);
		// Money in: October 1,000 + November 800, over 2 months.
		expect(usualMonthIn({ side: 'personal', month: DEC, accounts, txs })).toEqual({ cents: $(900), months: ['2026-10', '2026-11'] });
		expect(usualMonthIn({ side: 'business', month: DEC, accounts, txs })).toBeNull();
	});
	it('a month that hasn’t started is worked out from the same full months as this one: the month we’re in is never averaged in', () => {
		// Planning January (or February) on 23 December: December isn't finished, so it can't be "a usual month".
		expect(fullMonthsBefore({ side: 'personal', month: '2027-01', accounts, txs, thisMonth: DEC })).toEqual(['2026-10', '2026-11']);
		expect(fullMonthsBefore({ side: 'personal', month: '2027-02', accounts, txs, thisMonth: DEC })).toEqual(['2026-10', '2026-11']);
		expect(usualMonthIn({ side: 'personal', month: '2027-01', accounts, txs, thisMonth: DEC })).toEqual({ cents: $(900), months: ['2026-10', '2026-11'] });
		// This month and earlier ones are as before.
		expect(fullMonthsBefore({ side: 'personal', month: DEC, accounts, txs, thisMonth: DEC })).toEqual(['2026-10', '2026-11']);
		expect(fullMonthsBefore({ side: 'personal', month: '2026-11', accounts, txs, thisMonth: DEC })).toEqual(['2026-10']);
		// Without being told which month it is, it can only go by the month asked for (how it used to count December in).
		expect(fullMonthsBefore({ side: 'personal', month: '2027-01', accounts, txs })).toEqual(['2026-10', '2026-11', '2026-12']);
		// Both loaders say which month it is.
		expect(read('src/lib/server/money/plan.ts')).toContain('fullMonthsBefore({ side, month, accounts, txs, thisMonth: i.thisMonth })');
		expect(read('src/lib/server/money/plan.ts')).toContain('usualMonthIn({ side, month, accounts, txs, thisMonth: i.thisMonth })');
		expect(read('src/lib/server/money/dashboard.ts')).toContain('usualMonthIn({ side, month, accounts, txs, thisMonth })');
	});
	it('what you usually spend: bill payments left out, a sub-category counted under its parent', () => {
		// Groceries (500 + 560) ÷ 2. Subscriptions (30 on AI tools in October + 22 in November) ÷ 2.
		// Home 90 ÷ 2 (a month with nothing spent counts as nothing). Eating out 15 ÷ 2. Rent is a bill: not here.
		expect(Object.fromEntries(usual)).toEqual({ groceries: $(530), subscriptions: $(26), home: $(45), 'eating out': $(7.5) });
		// Without the grouping, AI tools and Subscriptions are two categories.
		expect(Object.fromEntries(usualSpend({ side: 'personal', months, ledger }))).toMatchObject({ 'ai tools': $(15), subscriptions: $(11) });
		expect(usualSpend({ side: 'personal', months: [], ledger }).size).toBe(0);
		expect(usualSpend({ side: 'business', months, ledger }).size).toBe(0);
	});
	it('a limit is brought up only when it is 10% and $10 away from what you usually spend, biggest gap first', () => {
		expect(HINT_PCT).toBe(10);
		expect(HINT_MIN_CENTS).toBe($(10));
		expect(limitHints({ month: personal, usual })).toEqual([
			{ key: 'cat:groceries', label: 'Groceries', usual: $(530), limit: $(433.33), kind: 'more' }, // 96.67 apart
			{ key: 'cat:home', label: 'Home', usual: $(45), limit: 0, kind: 'none' }, // spending with no limit at all
			{ key: 'cat:subscriptions', label: 'Subscriptions', usual: $(26), limit: $(55), kind: 'less' } // 29.00 apart
		]);
		// Close enough is left alone: within 10%, or within $10.
		const near = new Map([['groceries', $(470)], ['subscriptions', $(46)], ['home', $(9.99)]]);
		expect(limitHints({ month: personal, usual: near })).toEqual([]);
		// Exactly 10% away (and more than $10) is brought up.
		expect(limitHints({ month: personal, usual: new Map([['groceries', $(476.67)]]) }).map((h) => h.kind)).toEqual(['more']);
		expect(limitHints({ month: personal, usual: new Map([['groceries', $(476.65)]]) })).toEqual([]);
	});
	it('a one-off cost this month is not part of an ordinary month’s limit', () => {
		// Groceries with a 200 one-off this month: its limit reads 633.33, but an ordinary month is still 433.33.
		const party = [...lines, line('l-party', 'personal', 'Groceries', 'Christmas lunch', 200, 'once', { next_due: '2026-12-25' })];
		const month = sideMonth({ side: 'personal', month: DEC, today: TODAY, accounts, bills, lines: party, ledger, tree });
		expect(month.boxes.flatMap((b) => b.rows).find((r) => r.label === 'Groceries')!.limit).toBe($(633.33));
		expect(limitHints({ month, usual }).find((h) => h.label === 'Groceries')).toMatchObject({ limit: $(433.33), kind: 'more' });
	});
	it('"Keep mine" hides it until what you usually spend has moved by more than 10%', () => {
		expect(usualKey('personal', 'groceries', $(530))).toBe('usual:personal:groceries:53000');
		const kept = [usualKey('personal', 'groceries', $(500))]; // kept when the usual figure was 500
		expect(usualKept(kept, 'personal', 'groceries', $(530))).toBe(true); // 6% more: still kept
		expect(usualKept(kept, 'personal', 'groceries', $(550))).toBe(true); // exactly 10%
		expect(usualKept(kept, 'personal', 'groceries', $(550.01))).toBe(false);
		expect(usualKept(kept, 'personal', 'groceries', $(449.99))).toBe(false);
		expect(usualKept(kept, 'business', 'groceries', $(530))).toBe(false); // the other side is its own question
		expect(usualKept(kept, 'personal', 'groceries extra', $(530))).toBe(false);
		expect(usualKept(['usual:personal:groceries:lots', 'nopay:groceries', 'double:a|b'], 'personal', 'groceries', $(530))).toBe(false); // other notes are not answers
		expect(limitHints({ month: personal, usual, hidden: kept }).map((h) => h.label)).toEqual(['Home', 'Subscriptions']);
		// Kept at 450: it has moved 17.8% since, so it is asked again.
		expect(limitHints({ month: personal, usual, hidden: [usualKey('personal', 'groceries', $(450))] }).map((h) => h.label)).toEqual(['Groceries', 'Home', 'Subscriptions']);
	});
	it('a finished month is measured, not questioned', () => {
		expect(limitHints({ month: side('personal', '2026-11'), usual })).toEqual([]);
	});
	it('"Use it" writes a round amount at the line’s own frequency', () => {
		expect(roundAt($(530), 'weekly')).toBe($(122)); // 530 × 12 ÷ 52 = 122.31
		expect(roundAt($(530), 'fortnightly')).toBe($(245)); // 530 × 12 ÷ 26 = 244.62
		expect(roundAt($(530), 'monthly')).toBe($(530));
		expect(roundAt($(26.4), 'monthly')).toBe($(26));
		expect(roundAt($(65), 'quarterly')).toBe($(195));
		expect(roundAt($(65), 'yearly')).toBe($(780));
		expect(roundAt(30, 'monthly')).toBe($(1)); // never nothing
	});
});

describe('X-2 sums: saving up for later costs', () => {
	const s = savingUp({ side: 'personal', month: DEC, accounts, bills, lines });

	it('months from one month to another', () => {
		expect(monthsApart('2026-12', '2027-03')).toBe(3);
		expect(monthsApart('2026-12', '2026-12')).toBe(0);
		expect(monthsApart('2027-02', '2026-11')).toBe(-3);
	});
	it('a repeating cost is spread evenly over its own cycle, all there the month before it falls due: $780 a year is $65 a month, and three months out you’d want $650 put by', () => {
		// Due 14 March. Put by from last March to this December is 10 months: 10 × 65 = 650. January 715, February 780: ready for March.
		expect(s.costs.find((c) => c.label === 'Car rego')).toEqual({ kind: 'bill', id: 'rego', label: 'Car rego', cents: $(780), frequency: 'yearly', due: '2027-03-14', monthsAway: 3, perMonth: $(65), soFar: $(650) });
		// A yearly line due in June: 50 a month. Last June to this December is 7 months: 350.
		expect(s.costs.find((c) => c.label === 'Contents insurance')).toEqual({ kind: 'line', id: 'l-ins', label: 'Contents insurance', cents: $(600), frequency: 'yearly', due: '2027-06-10', monthsAway: 6, perMonth: $(50), soFar: $(350) });
		// Month by month up to the month before it falls due, when it is all there (and never more than the cost).
		const rego = (month: string) => savingUp({ side: 'personal', month, accounts, bills, lines }).costs.find((c) => c.label === 'Car rego');
		expect(['2026-10', '2026-11', '2026-12', '2027-01', '2027-02'].map((m) => rego(m)?.soFar)).toEqual([$(520), $(585), $(650), $(715), $(780)]);
		expect(rego('2027-02')).toMatchObject({ due: '2027-03-14', monthsAway: 1 });
	});
	it('a cost that falls due in the planned month is in Now and then; what shows here is its next time round', () => {
		// Water: 210 a quarter, due 18 December (this month's is in the boxes), so the next is 18 March: 70 a month.
		// December is the first of its three months of putting by, so one month's worth by the end of it.
		expect(s.costs.find((c) => c.label === 'Water')).toEqual({ kind: 'bill', id: 'water', label: 'Water', cents: $(210), frequency: 'quarterly', due: '2027-03-18', monthsAway: 3, perMonth: $(70), soFar: $(70) });
		expect(row(personal, 'Water')).toMatchObject({ limit: $(210), spent: $(210) });
		// Planning March itself: the rego shows for March 2028, a full year away. March is the first month of putting by for it,
		// so the "put by $65 a month" beside it and the "wanted by the end of March" figure agree: one month's worth.
		const march = savingUp({ side: 'personal', month: '2027-03', accounts, bills, lines });
		expect(march.costs.find((c) => c.label === 'Car rego')).toMatchObject({ due: '2028-03-14', monthsAway: 12, perMonth: $(65), soFar: $(65) });
		// And one month on, two months' worth.
		expect(savingUp({ side: 'personal', month: '2027-04', accounts, bills, lines }).costs.find((c) => c.label === 'Car rego')).toMatchObject({ due: '2028-03-14', monthsAway: 11, soFar: $(130) });
	});
	it('a one-off cost is spread from the month you added it to the month before it falls due', () => {
		// Flights home: 900, added in November, due in April: November to March is 5 months, 180 a month.
		// By the end of December that is 2 months' worth.
		expect(s.costs.find((c) => c.label === 'Flights home')).toEqual({ kind: 'line', id: 'l-trip', label: 'Flights home', cents: $(900), frequency: 'once', due: '2027-04-05', monthsAway: 4, perMonth: $(180), soFar: $(360) });
		// The same cost with no "added" day on it: counted from the planned month (December to March, 4 months).
		const bare = savingUp({ side: 'personal', month: DEC, accounts, bills: [], lines: [line('x', 'personal', 'Travel', 'Flights home', 900, 'once', { next_due: '2027-04-05' })] });
		expect(bare.costs[0]).toMatchObject({ perMonth: $(225), soFar: $(225), monthsAway: 4 });
		// Added this month and due next month: there is one month to find it in, so all of it.
		const soon = savingUp({ side: 'personal', month: DEC, accounts, bills: [], lines: [line('y', 'personal', 'Car', 'Service', 300, 'once', { next_due: '2027-01-15', created_on: '2026-12-20' })] });
		expect(soon.costs[0]).toMatchObject({ perMonth: $(300), soFar: $(300), monthsAway: 1 });
		// Looking back at November, the flights had one month's worth.
		expect(savingUp({ side: 'personal', month: '2026-11', accounts, bills, lines }).costs.find((c) => c.label === 'Flights home')).toMatchObject({ soFar: $(180), monthsAway: 5 });
	});
	it('the later costs that fall due in the planned month are named, so the plan can say where money put by for them is', () => {
		const due = (month: string, ls = lines) => dueFromSavingUp({ side: 'personal', month, accounts, bills, lines: ls });
		// December: the quarterly water bill, and the Christmas one-off (no "added" day on it here, so it is kept).
		expect(due(DEC)).toEqual([{ label: 'Water', cents: $(210), due: '2026-12-18' }, { label: 'Christmas presents', cents: $(200), due: '2026-12-20' }]);
		// A one-off cost added in the month it falls due is left out: there was no earlier month to put anything by in.
		const added = (on: string) => lines.map((l) => (l.id === 'l-gift' ? { ...l, created_on: on } : l));
		expect(due(DEC, added('2026-12-05')).map((d) => d.label)).toEqual(['Water']);
		expect(due(DEC, added('2026-11-30')).map((d) => d.label)).toEqual(['Water', 'Christmas presents']);
		// March: the yearly rego and the next quarter's water. April: the flights. January: nothing.
		expect(due('2027-03')).toEqual([{ label: 'Car rego', cents: $(780), due: '2027-03-14' }, { label: 'Water', cents: $(210), due: '2027-03-18' }]);
		expect(due('2027-04')).toEqual([{ label: 'Flights home', cents: $(900), due: '2027-04-05' }]);
		expect(due('2027-01')).toEqual([]);
		// A later cost with no date is in no month; the other side's costs are not yours.
		expect(due('2027-03').map((d) => d.label)).not.toContain('New tyres');
		expect(dueFromSavingUp({ side: 'business', month: '2027-03', accounts, bills, lines })).toEqual([]);
		// Named with their amounts.
		expect(dueNowWords([])).toBe('');
		expect(dueNowWords(due('2027-04'), exactMoney)).toBe('Flights home ($900)');
		expect(dueNowWords(due('2027-03'), exactMoney)).toBe('Car rego ($780) and Water ($210)');
		expect(dueNowWords([...due('2027-03'), ...due('2027-04')], exactMoney)).toBe('Car rego ($780), Water ($210) and Flights home ($900)');
		// The card says it only for a month that isn't over, and counts nothing differently because of it.
		const card = read('src/lib/components/money/PlanJobs.svelte');
		expect(card).toContain('const dueSaid = $derived(p.dueNow.length > 0 && !clock.finished);');
		// Out in the open only when the month's own money doesn't cover the plan (or none has landed yet); otherwise inside "How this adds up".
		expect(card).toContain('const dueOpen = $derived(dueSaid && (j.in <= 0 || j.left < 0));');
		expect(card).toContain('{#if dueOpen}{@render dueNote()}{/if}');
		expect(card).toContain('{#if dueSaid && !dueOpen}{@render dueNote()}{/if}');
		expect(card).toContain('<strong>Falling due {when}:</strong> {dueNowWords(p.dueNow, exactMoney)}.');
		expect(card).toContain('is in your savings: the app doesn’t track which dollar is for what, and moves nothing.');
		const sums = read('src/lib/money-plan.ts');
		expect(sums.slice(sums.indexOf('export function monthJobs'), sums.indexOf('export function jobsHeadline'))).not.toMatch(/dueNow|dueFromSavingUp|savingUp/);
	});
	it('looking back at a finished month, a cost that was only added later is not listed: it wasn’t known then', () => {
		const later = [
			...lines,
			line('l-new', 'personal', 'Travel', 'Camping trip', 240, 'once', { next_due: '2027-02-10', created_on: '2026-12-20' }),
			line('l-yearly', 'personal', 'Insurance', 'Pet insurance', 360, 'yearly', { next_due: '2027-05-01', created_on: '2026-12-20' })
		];
		const newBill = [...bills, bill('new-b', 'Roadside', 'roadside', 'p-spend', 'yearly', 120, '2027-04-01', { created_on: '2026-12-02' })];
		const names = (month: string) => savingUp({ side: 'personal', month, accounts, bills: newBill, lines: later }).costs.map((c) => c.label);
		// December and after: all three are there.
		for (const m of [DEC, '2027-01']) for (const n of ['Camping trip', 'Pet insurance', 'Roadside']) expect(names(m), `${n} in ${m}`).toContain(n);
		// November is before any of them was added.
		for (const n of ['Camping trip', 'Pet insurance', 'Roadside']) expect(names('2026-11'), n).not.toContain(n);
		// What November did know: December's water and Christmas (that line has no "added" day here, so it is kept), then the rest, soonest first.
		expect(names('2026-11')).toEqual(['Water', 'Christmas presents', 'Car rego', 'Flights home', 'Contents insurance']);
		// A cost with no "added" day on it is kept: the app can't say it wasn't known.
		expect(savingUp({ side: 'personal', month: '2026-11', accounts, bills, lines: [...lines, line('l-old', 'personal', 'Travel', 'Old plan', 100, 'once', { next_due: '2027-02-10' })] }).costs.map((c) => c.label)).toContain('Old plan');
		// "Falling due this month" still names a yearly cost added this very month (it explains a big month), but not a one-off added this month.
		const dueDec = dueFromSavingUp({ side: 'personal', month: DEC, accounts, bills: [...bills, bill('dec-b', 'Licence', 'licence', 'p-spend', 'yearly', 90, '2026-12-28', { created_on: '2026-12-02' })], lines: lines.map((l) => (l.id === 'l-gift' ? { ...l, created_on: '2026-12-05' } : l)) });
		expect(dueDec.map((d) => d.label)).toEqual(['Water', 'Licence']);
	});
	it('a one-off cost that is due now, or gone, is not "later"', () => {
		expect(s.costs.map((c) => c.label)).not.toContain('Christmas presents');
		expect(s.undated.map((c) => c.label)).not.toContain('Christmas presents');
	});
	it('a later cost with no date is in no sum until it has one', () => {
		expect(s.undated).toEqual([{ kind: 'line', id: 'l-tyres', label: 'New tyres', cents: $(400), frequency: 'yearly', due: null, monthsAway: null, perMonth: $(33.33), soFar: 0 }]);
	});
	it('soonest first, and the totals are the rows added up', () => {
		expect(s.costs.map((c) => c.label)).toEqual(['Car rego', 'Water', 'Flights home', 'Contents insurance']);
		expect(s.perMonth).toBe($(365)); // 65 + 70 + 180 + 50
		expect(s.soFar).toBe($(1430)); // 650 + 70 + 360 + 350
	});
	it('a budget line with a bill linked to it is not counted twice, and the other side’s costs are not yours', () => {
		// A 600 yearly Insurance line with a 450 yearly bill linked: the bill is one cost, the 150 left is another.
		const linked = savingUp({
			side: 'personal',
			month: DEC,
			accounts,
			bills: [bill('home-ins', 'Home insurance', 'madeup insure', 'p-spend', 'yearly', 450, '2027-06-10', { budget_line_id: 'l-ins' })],
			lines: [line('l-ins', 'personal', 'Insurance', 'Insurance', 600, 'yearly', { next_due: '2027-06-10' })]
		});
		expect(linked.costs.map((c) => [c.kind, c.cents])).toEqual([['bill', $(450)], ['line', $(150)]]);
		expect(linked.perMonth).toBe($(50)); // 37.50 + 12.50: the same as the line alone
		expect(savingUp({ side: 'business', month: DEC, accounts, bills, lines })).toEqual({ costs: [], undated: [], perMonth: 0, soFar: 0 });
		// A bill that is switched off is nothing to save for.
		expect(savingUp({ side: 'personal', month: DEC, accounts, bills: [bill('off', 'Old', 'old', 'p-spend', 'yearly', 100, '2027-05-01', { active: false })], lines: [] }).costs).toEqual([]);
	});
	it('the suggestion names the two soonest, and says the year only when it isn’t the planned month’s', () => {
		expect(putByWords(s, DEC)).toBe('put by $365.00 for later costs (Car rego in March 2027, Water in March 2027 and 2 more)');
		expect(putByWords(s, DEC, wholeDollars)).toBe('put by $365 for later costs (Car rego in March 2027, Water in March 2027 and 2 more)');
		expect(dueMonthWords('2027-03-14', '2027-01')).toBe('March');
		// What it offers is what its button adds: a round dollar, but a small one is left exact.
		expect([29583, 29550, 29549, 1000, 1049, 1050, 999, 250, 0].map(putByAmount)).toEqual([29600, 29600, 29500, 1000, 1000, 1100, 999, 250, 0]);
		expect(putByWords({ ...s, perMonth: 29583 }, DEC, exactMoney)).toBe('put by $296 for later costs (Car rego in March 2027, Water in March 2027 and 2 more)');
		expect(putByWords({ ...s, perMonth: 250 }, DEC, exactMoney)).toBe('put by $2.50 for later costs (Car rego in March 2027, Water in March 2027 and 2 more)');
		expect(read('src/lib/components/money/PlanJobs.svelte')).toContain('<input type="hidden" name="amount" value={dollars(putByAmount(p.saving.perMonth))} />');
		expect(read('src/lib/components/money/PlanJobs.svelte')).toContain('putByWords(p.saving, plan.month, exactMoney)');
		expect(read('src/lib/components/money/PlanBoxes.svelte')).toContain('{exactMoney(putByAmount(p.saving.perMonth))}');
		expect(dueMonthWords('2028-03-14', '2027-03')).toBe('March 2028');
		const one = { ...s, costs: s.costs.slice(0, 1), perMonth: $(65) };
		expect(putByWords(one, '2027-01')).toBe('put by $65.00 for later costs (Car rego in March)');
		expect(putByWords({ costs: [], undated: s.undated, perMonth: 0, soFar: 0 }, DEC)).toBe('');
	});
});

describe('X-2: sub-categories', () => {
	it('the grouping is one level deep, whatever the saved rows say', () => {
		expect(Object.fromEntries(tree.parentOf)).toEqual({ 'ai tools': 'subscriptions' });
		expect(tree.nameOf.get('ai tools')).toBe('AI tools');
		const odd = categoryTree([
			...categories,
			{ id: 'c-deep', name: 'Chatbots', parent_id: 'c-ai' }, // under a sub-category: it stands by itself
			{ id: 'c-self', name: 'Loop', parent_id: 'c-self' }, // under itself
			{ id: 'c-lost', name: 'Orphan', parent_id: 'c-gone' }, // under something that is not there
			{ id: 'c-blank', name: '   ', parent_id: 'c-subs' }
		]);
		expect(Object.fromEntries(odd.parentOf)).toEqual({ 'ai tools': 'subscriptions' });
		expect(categoryTree([])).toEqual(NO_TREE);
	});
	it('a sub-category folds into its parent’s row, and is listed inside it', () => {
		const subs = row(personal, 'Subscriptions');
		// The parent's own line has 30 left after its bill; AI tools has 25. Spent: 20 + 40.
		expect(subs).toMatchObject({ key: 'cat:subscriptions', kind: 'category', limit: $(55), spent: $(60), status: 'over' });
		expect(subs.children).toEqual([
			expect.objectContaining({ key: 'cat:subscriptions', label: 'Subscriptions itself', limit: $(30), spent: $(20), status: 'ok', self: true }),
			expect.objectContaining({ key: 'cat:ai tools', label: 'AI tools', limit: $(25), spent: $(40), status: 'over' })
		]);
		expect(personal.boxes.flatMap((b) => b.rows).map((r) => r.label)).not.toContain('AI tools');
		// A row with nothing under it has no list inside.
		expect(row(personal, 'Groceries').children).toBeUndefined();
	});
	it('the totals are the same with or without the grouping: only the rows change', () => {
		const flat = side('personal', DEC, TODAY, NO_TREE);
		expect(flat.limit).toBe(personal.limit);
		expect(flat.spent).toBe(personal.spent);
		expect(row(flat, 'Subscriptions')).toMatchObject({ limit: $(30), spent: $(20) });
		expect(row(flat, 'AI tools')).toMatchObject({ limit: $(25), spent: $(40), status: 'over' });
		// The jobs sum counts overspending row by row, so grouping changes "outside the plan": apart,
		// AI tools is 15 over and Subscriptions is under; together they are 5 over.
		expect(monthJobs({ moneyIn: inP, month: flat, tax: null, setAside: 0 }).outside).toBe($(108.67));
		expect(monthJobs({ moneyIn: inP, month: personal, tax: null, setAside: 0 }).outside).toBe($(98.67));
	});
	it('the pick lists show the path; the value sent is still the category’s own name', () => {
		const parents = parentNames(tree);
		expect(parents).toEqual({ 'ai tools': 'Subscriptions' });
		expect(categoryPath('AI tools', parents)).toBe('Subscriptions › AI tools');
		expect(categoryPath('ai TOOLS ', parents)).toBe('Subscriptions › ai TOOLS ');
		expect(categoryPath('Subscriptions', parents)).toBe('Subscriptions');
		expect(categoryPath('Groceries', {})).toBe('Groceries');
		const picker = read('src/lib/components/CategoryBox.svelte');
		expect(picker).toContain('{#each options as c (c)}<option value={c}>{shown(c)}</option>{/each}');
		expect(picker).toContain('const shown = (c: string) => categoryPath(c, parents);');
	});
	it('why one category can’t go under another', () => {
		const split = '“Split” is the app’s own word for a payment divided between categories.';
		expect(nestProblem('', 'Subscriptions', tree)).toBe('Pick the category to move.');
		expect(nestProblem('Split', 'Subscriptions', tree)).toBe(split);
		expect(nestProblem('Streaming', 'split', tree)).toBe(split);
		expect(nestProblem('Groceries', ' groceries ', tree)).toBe('A category can’t sit under itself.');
		expect(nestProblem('Chatbots', 'ai tools', tree)).toBe('“AI tools” is a sub-category itself. Sub-categories go one level deep.');
		expect(nestProblem('subscriptions', 'Bills', tree)).toBe('“Subscriptions” has sub-categories of its own. Move those out first.');
		expect(nestProblem('Streaming', 'Subscriptions', tree)).toBeNull();
		expect(nestProblem('AI tools', 'Software', tree)).toBeNull(); // moving a sub-category to another parent
		expect(nestProblem('AI tools', '', tree)).toBeNull(); // standing by itself again
	});
});

describe('X-2: the plan page’s data, built from things already loaded', () => {
	const accountRows = [
		{ id: 'p-spend', name: 'Everyday', nickname: '', currency: 'AUD', bank: 'Madeup Bank', job: 'spending', area: 'personal', buffer_cents: 0, balance_cents: $(640), balance_at: '2026-12-22T03:00:00Z', balance_from: 'bank', source_ref: null, position: 0, parent_id: null },
		{ id: 'p-save', name: 'Saver', nickname: 'Rainy day', currency: 'AUD', bank: 'Madeup Bank', job: 'savings', area: 'personal', buffer_cents: 0, balance_cents: $(1200), balance_at: '2026-12-20T03:00:00Z', balance_from: 'bank', source_ref: null, position: 1, parent_id: null },
		{ id: 'p-save2', name: 'Jar', nickname: '', currency: 'AUD', bank: '', job: 'savings', area: 'personal', buffer_cents: 0, balance_cents: null, balance_at: null, balance_from: 'typed', source_ref: null, position: 2, parent_id: null },
		{ id: 'p-save-eur', name: 'Euro saver', nickname: '', currency: 'EUR', bank: '', job: 'savings', area: 'personal', buffer_cents: 0, balance_cents: $(900), balance_at: '2026-12-20T03:00:00Z', balance_from: 'typed', source_ref: null, position: 3, parent_id: null },
		{ id: 'b-main', name: 'Business', nickname: '', currency: 'AUD', bank: 'Madeup Bank', job: 'business', area: 'business', buffer_cents: 0, balance_cents: $(900), balance_at: '2026-12-22T03:00:00Z', balance_from: 'bank', source_ref: null, position: 4, parent_id: null }
	];
	const lineRows = lines.map((l, position) => ({ ...l, essential: false, account_id: null, notes: '', position, created_at: l.created_on ? `${l.created_on}T02:00:00Z` : '2026-06-01T02:00:00Z' }));
	const billRows = bills.map((b) => ({ ...b, payee: '', variable: false, kept_amount_cents: null, created_at: '2026-06-01T02:00:00Z' }));
	const txRows = txs.map((t) => ({ ...t, source: 'bank', pending: false, flagged: false }));
	const aside = { fy: 2026, rows: [{ paid_on: '2026-12-04', tax: $(440), super: $(242) }], benefits: [{ id: 't-clink', on: '2026-12-09', topUp: $(76) }] };
	const build = (over: Record<string, unknown> = {}) =>
		buildPlan({ today: TODAY, month: DEC, first: '2025-11', last: '2027-12', thisMonth: DEC, accounts: accountRows, lineRows, billRows, txs: txRows, categories, aside, hidden: [], businessName: 'Madeup Studio', dayOf: (iso: string) => iso.slice(0, 10), ...over } as never);
	const plan = build();
	const p = plan.sides.personal;
	const b = plan.sides.business;

	it('the month, and the months either side of it', () => {
		expect(plan).toMatchObject({ month: DEC, monthName: 'December 2026', isThisMonth: true, before: '2026-11', after: '2027-01', taxYear: 2026, bounds: { from: '2026-12-01', to: '2026-12-31', days: 31 } });
		expect(build({ month: '2025-11' }).before).toBeNull(); // the first month the app reads
		expect(build({ month: '2027-12' }).after).toBeNull(); // as far ahead as the stepper goes
		expect(build({ month: '2027-01' })).toMatchObject({ isThisMonth: false, monthName: 'January 2027' });
		expect(MONTHS_AHEAD).toBe(12);
	});
	it('each side carries the same sums as worked by hand above', () => {
		expect(p.label).toBe('Personal');
		expect(b.label).toBe('Madeup Studio');
		expect(build({ businessName: '' }).sides.business.label).toBe('Business');
		expect(p.jobs).toMatchObject({ in: $(2800), tax: $(76), outside: $(98.67), setAside: $(375.67), jobs: $(2278.67), left: $(521.33) });
		expect(b.jobs).toMatchObject({ in: $(2200), movedOut: $(1500), tax: $(682), jobs: $(2407), left: $(-207) });
		expect(p.usualIn).toEqual({ cents: $(900), months: ['2026-10', '2026-11'] });
		expect(b.usualIn).toBeNull();
		expect(p.usualMonths).toEqual(['2026-10', '2026-11']);
		expect(p.aside.map((a) => [a.id, a.cents, a.once])).toEqual([['l-save', $(216.67), false], ['l-putby', $(159), true]]);
		expect(p.extras).toEqual([{ id: 'l-gift', item: 'Christmas presents', category: 'Gifts', cents: $(200), due: '2026-12-20' }]);
		expect(p.saving).toMatchObject({ perMonth: $(365), soFar: $(1430) });
		// What falls due this month from the later costs: the water bill. (The Christmas line here has no "added" day, so it is kept.)
		expect(p.dueNow).toEqual([{ label: 'Water', cents: $(210), due: '2026-12-18' }, { label: 'Christmas presents', cents: $(200), due: '2026-12-20' }]);
		expect(b.dueNow).toEqual([]);
		expect(p.saving.costs.map((c) => c.label)).toEqual(['Car rego', 'Water', 'Flights home', 'Contents insurance']);
		expect(p.saving.undated.map((c) => c.label)).toEqual(['New tyres']);
	});
	it('a month outside the tax year has no tax in its jobs', () => {
		const june = build({ month: '2026-06' });
		expect(june.sides.business.jobs.tax).toBeNull();
		expect(june.sides.personal.jobs.tax).toBeNull();
	});
	it('"Use it" is one press only when the category has a single weekly-to-monthly line with no bill linked', () => {
		expect(p.hints.map((h) => [h.label, h.kind, h.line, h.lines])).toEqual([
			['Groceries', 'more', { id: 'l-groc', frequency: 'weekly', cents: $(100) }, 1],
			['Home', 'none', null, 0],
			['Subscriptions', 'less', null, 2] // its own line and AI tools' line: you choose which to change
		]);
		// One line, but a bill is linked to it: changing its amount would change what the bill leaves over.
		const noAi = build({ lineRows: lineRows.filter((l) => l.id !== 'l-ai'), categories: [] });
		expect(noAi.sides.personal.hints.find((h) => h.label === 'Subscriptions')).toMatchObject({ line: null, lines: 1 });
		expect(b.hints).toEqual([]); // no full month of history on the business side yet
	});
	it('an answered question stays answered', () => {
		expect(build({ hidden: [usualKey('personal', 'groceries', $(530)), usualKey('personal', 'home', $(45))] }).sides.personal.hints.map((h) => h.label)).toEqual(['Subscriptions']);
	});
	it('each category row brings its own budget lines, so a limit can be changed where it is shown', () => {
		expect(Object.keys(p.rowLines).sort()).toEqual(['cat:car', 'cat:gifts', 'cat:groceries', 'cat:insurance', 'cat:subscriptions', 'cat:travel']);
		expect(p.rowLines['cat:groceries']).toEqual([{ id: 'l-groc', item: 'Groceries', category: 'Groceries', cents: $(100), frequency: 'weekly', next_due: null, linked: 0 }]);
		// A sub-category's line is listed with its parent's, under the name it is filed under.
		expect(p.rowLines['cat:subscriptions'].map((l) => [l.id, l.category, l.linked])).toEqual([['l-subs', 'Subscriptions', 1], ['l-ai', 'AI tools', 0]]);
		expect(p.rowLines['cat:gifts'][0]).toMatchObject({ frequency: 'once', next_due: '2026-12-20', linked: 0 });
		// Savings and income are not costs: they have no row to sit in.
		expect(Object.values(p.rowLines).flat().map((l) => l.id)).not.toEqual(expect.arrayContaining(['l-save', 'l-putby', 'l-pay']));
		expect(Object.keys(b.rowLines).sort()).toEqual(['cat:advertising', 'cat:software']);
	});
	it('what your savings hold sits beside what you’d want put by: dollars only, each with where the figure came from', () => {
		expect(p.savings).toEqual({
			cents: $(1200), // the jar has no balance yet, and euros are not dollars
			accounts: [
				{ label: 'Rainy day', cents: $(1200), from: 'bank', on: '2026-12-20' },
				{ label: 'Jar', cents: null, from: null, on: null }
			]
		});
		expect(b.savings).toBeNull(); // no account on the business side has the Savings job
		// No balance on any of them yet: the total is not known, so it is said in words and never shown as $0.
		const none = build({ accounts: accountRows.map((a) => (a.id === 'p-save' ? { ...a, balance_cents: null, balance_at: null } : a)) }).sides.personal.savings;
		expect(none).toEqual({
			cents: null,
			accounts: [
				{ label: 'Rainy day', cents: null, from: null, on: null },
				{ label: 'Jar', cents: null, from: null, on: null }
			]
		});
		const boxes = read('src/lib/components/money/PlanBoxes.svelte');
		expect(boxes).toContain('{#if p.savings && p.savings.cents !== null}');
		expect(boxes).toContain("no balance yet ({p.savings.accounts.map((a) => a.label).join('; ')})");
	});
	it('budget lines and bills go into the sums in the same shape the dashboard uses', () => {
		expect(monthLines(lineRows as never).find((l) => l.id === 'l-trip')).toEqual({ id: 'l-trip', area: 'personal', flow: 'expense', category: 'Travel', item: 'Flights home', amount_cents: $(900), frequency: 'once', next_due: '2027-04-05', created_on: '2026-11-15' });
		expect(monthBills(billRows as never)[0]).toMatchObject({ id: 'rent', created_on: '2026-06-01' });
		expect(monthBills([{ ...billRows[0], created_at: undefined }] as never)[0].created_on).toBeNull();
	});
	it('building the plan reads nothing and changes nothing', () => {
		const code = read('src/lib/server/money/plan.ts');
		expect(code).not.toMatch(/\.from\(|\.rpc\(|fetch\(|createGate|supabase/i);
		// The same inputs give the same plan, and the inputs are as they were.
		const before = JSON.stringify([accountRows, lineRows, billRows, txRows, categories]);
		expect(JSON.stringify(build())).toBe(JSON.stringify(plan));
		expect(JSON.stringify([accountRows, lineRows, billRows, txRows, categories])).toBe(before);
	});
});

// ---- the code itself: built as planned ---------------------------------------------------------

const read = (p: string) => readFileSync(p, 'utf8');
const PARTS_DIR = 'src/lib/components/money';
const jobsCard = read(`${PARTS_DIR}/PlanJobs.svelte`);
const boxesCard = read(`${PARTS_DIR}/PlanBoxes.svelte`);
const inCard = read(`${PARTS_DIR}/PlanMoneyIn.svelte`);
const board = [jobsCard, boxesCard, inCard].join('\n');
const work = read('src/routes/(app)/money/Work.svelte');
const actionsCode = read('src/lib/server/money/actions.ts');
const planActions = read('src/lib/server/money/plan-actions.ts');
const sql = read('supabase/migrations/0047_sub_categories.sql');
/** The SQL without its comments (the "to undo" notes name the commands that would remove things). */
const sqlCode = sql.split('\n').filter((l) => !l.trim().startsWith('--')).join('\n');

describe('X-2: built as planned (the code itself)', () => {
	it('the plan board sits at the top of Plan’s Budget tab, for the side picked, and everything that was there is still underneath', () => {
		const budget = workView('budget');
		const at = (s: string) => budget.indexOf(s);
		expect(at('{#if data.plan}')).toBeGreaterThan(0);
		expect(budget).toContain('{@const p = data.plan.sides[area]}');
		// Top to bottom: jobs, the three boxes, money in, then the lists it already had.
		const order = ['<PlanJobs plan={data.plan} {p} today={data.today} {categories} />', '<PlanBoxes plan={data.plan} {p} today={data.today} {categories} />', '<PlanMoneyIn plan={data.plan} {p} today={data.today} />', 'key="money-budget-dump"', 'key="money-budget-summary"', 'key="money-budget-vs"', 'key="money-budget-lines"', 'key="money-overview-projections"'];
		for (const piece of order) expect(at(piece), piece).toBeGreaterThan(0);
		expect(order.map(at)).toEqual([...order.map(at)].sort((x, y) => x - y));
		// The Weekly / Monthly / Yearly switch is still there, beside the lists it changes.
		expect(budget).toMatch(/<div class="switch small-switch" role="group" aria-label="Period">\s*\{#each \['weekly', 'monthly', 'yearly'\] as const as p \(p\)\}/);
		// Only the Plan page asks for the plan; Sort, Tax and Setup don't work it out.
		expect(read('src/routes/(app)/money/plan/+page.server.ts')).toContain('loadMoney(e, { plan: true })');
		for (const page of ['sort', 'tax', 'setup']) expect(read(`src/routes/(app)/money/${page}/+page.server.ts`), page).not.toContain('plan: true');
		expect(read('src/lib/server/money/load.ts')).toContain('plan: opts.plan ? planFor() : null');
	});
	it('Plan is a wide page with the month stepper in the header, and the stepper keeps you on Plan', () => {
		expect(work).toContain("<main class:plan-page={view === 'plan'}");
		expect(work).toContain('main.plan-page { max-width: 76rem; }');
		expect(read('src/routes/(app)/money/+layout.svelte')).toContain("style:--mhead-max={door && door.href !== '/money/plan' ? null : '76rem'}");
		const head = read(`${PARTS_DIR}/MoneyHead.svelte`);
		expect(head).toContain("const onPlan = door?.href === '/money/plan' && page.url.searchParams.get('tab') !== 'bills';");
		expect(head).toContain("const home = onPlan ? '/money/plan' : '/money';");
		expect(head).toContain('{#if !month.isThisMonth}<a class="now" href={month.home} data-sveltekit-reset="false">Back to this month</a>{/if}');
		expect(MONEY_DOORS.map((d) => d.href)).toContain('/money/plan');
		// On a phone the three boxes sit one under another, and so do the lists underneath.
		expect(boxesCard).toMatch(/\.cols \{ display: grid; grid-template-columns: repeat\(3, minmax\(0, 1fr\)\);[^}]*\}\s*@media \(max-width: 1099px\) \{ \.cols \{ grid-template-columns: minmax\(0, 1fr\); \} \}/);
		expect(work).toMatch(/@media \(max-width: 999px\) \{ \.folds \{ grid-template-columns: minmax\(0, 1fr\); \} \}/);
	});
	it('every form on the plan board posts to one of Money’s own actions', () => {
		const posted = [...new Set([...board.matchAll(/action="\?\/([a-zA-Z]+)"/g)].map((m) => m[1]))].sort();
		expect(posted).toEqual(['deleteLine', 'keepLimit', 'lineAmount', 'saveLine']);
		for (const a of posted) expect(actionsCode, a).toMatch(new RegExp(`\\n\\t${a}: formAction\\(`));
		expect(boxesCard).toMatch(/action=\{u\.kind === 'bill' \? '\?\/billDue' : '\?\/lineDue'\}/);
		expect(work).toContain('<form method="POST" action="?/nestCategory" use:enhance={keep}');
		for (const line of ['lineAmount: formAction(plan.setLineAmount),', 'nestCategory: formAction(plan.nestCategory),', 'keepLimit: formAction(plan.keepLimit),']) expect(actionsCode).toContain(line);
	});
	it('"Give it a job" has three choices, each a one-off budget line for that month, and each can be taken back', () => {
		for (const choice of ['Raise a limit this month', 'Add a one-off cost', 'Mark it for savings']) expect(jobsCard, choice).toContain(choice);
		// Every form in the panel is "save a budget line", dated in the month being planned.
		const forms = [...jobsCard.matchAll(/<form method="POST" action="\?\/saveLine"[\s\S]*?<\/form>/g)].map((m) => m[0]);
		expect(forms).toHaveLength(4); // the put-by suggestion and the three choices
		for (const f of forms) {
			expect(f).toContain('name="frequency" value="once"');
			expect(f).toMatch(/name="next_due"/);
			expect(f).toContain('name="area" value={p.side}');
		}
		expect(forms.filter((f) => f.includes('name="flow" value="transfer"'))).toHaveLength(2); // put by, and mark for savings
		expect(jobsCard).toContain('Nothing is moved: do the transfer yourself in your bank.');
		// Taking one back asks first: "Take it back" only opens the question, and the form that removes the line is inside it.
		// (The page moves when something saves, so a quick second tap could land on that button.) "Keep it" sits last,
		// where the first button was, so pressing twice in the same spot keeps the line.
		const taking = jobsCard.slice(jobsCard.indexOf('{#if taking === a.id}'), jobsCard.indexOf('{/if}', jobsCard.indexOf('{#if taking === a.id}')));
		expect(taking).toMatch(/<form method="POST" action="\?\/deleteLine" use:enhance=\{done\} class="sure">\s*<input type="hidden" name="id" value=\{a\.id\} \/>\s*<button class="mbtn small">Yes, take it back<\/button>\s*<button type="button" class="mbtn small" onclick=\{\(\) => \(taking = ''\)\}>Keep it<\/button>\s*<\/form>\s*\{:else\}\s*<button type="button" class="mbtn small" onclick=\{\(\) => \(taking = a\.id\)\}[^>]*>Take it back<\/button>/);
		expect([...jobsCard.matchAll(/action="\?\/deleteLine"/g)]).toHaveLength(1);
		// A finished month is looked at, not added to.
		expect(jobsCard).toContain('const canAdd = $derived(!clock.finished);');
	});
	it('a suggestion counts only once you add it: the app saves nothing by itself', () => {
		// The put-by amount and the "usual" limits are offered as buttons inside forms; nothing posts on load.
		expect(board).not.toMatch(/onMount|\$effect\(|requestSubmit\(|\.submit\(\)/);
		expect(jobsCard).toMatch(/<strong>Suggested:<\/strong> \{putBy\}\. An estimate from the dates/);
		expect(boxesCard).toContain('<button class="mbtn small on">Use {exactMoney(to)} {HOW[h.line.frequency]}</button>');
		expect(boxesCard).toContain("<button class=\"mbtn small\">{h.kind === 'none' ? 'Leave it' : 'Keep mine'}</button>");
		// The loaders only read: no plan code writes when the page opens.
		for (const f of ['src/lib/server/money/plan.ts', 'src/lib/money-plan.ts', 'src/lib/money-dash.ts']) expect(read(f), f).not.toMatch(/\.insert\(|\.update\(|\.upsert\(|\.delete\(/);
	});
	it('less landed than the plan needs is words, with no colour; the status colours are only for spending against a limit', () => {
		expect(jobsCard).toContain('Less has landed so far than the plan needs. That is not a judgement: the month’s money may not all be in yet.');
		expect(jobsCard).not.toMatch(/StatusIcon|StatusTag|StatusBar|var\(--(ok|warn|over)\)/);
		expect(inCard).not.toMatch(/StatusIcon|StatusTag|StatusBar|var\(--(ok|warn|over)\)/);
		// The saving-up bars and the money-in bars are plain amounts: the side's colour, never a status.
		expect(boxesCard).toContain('.track span { display: block; height: 100%; border-radius: 2px; background: var(--data); }');
		expect(inCard).toContain('background: var(--data); }');
		// Where a status colour is used (the boxes), it comes with its icon and its words.
		expect(boxesCard).toContain('<StatusIcon status="ok" size={12} />On track');
		expect(boxesCard).toContain('<StatusIcon status="warn" size={12} />Heading over');
		expect(boxesCard).toContain('<StatusIcon status="over" size={12} />Over');
		expect(boxesCard).toContain('{#if loud(r)}<StatusTag status={r.status} text={statusWord(r)} />{/if}<span>{rowWords(r, year, fmt)}</span>');
		// No part names a side's colour itself, or the app's other alarm colours.
		expect(board).not.toMatch(/var\(--(biz|pers|danger|hot|rank-|level-)/);
	});
	it('every estimate says it is one, and where a figure comes from', () => {
		expect(boxesCard).toContain('(an estimate: the average of {usualOver})');
		expect(boxesCard).toContain('Estimates, from the dates alone: each cost is spread evenly over the months before it falls due. The app doesn’t track which dollar is for what.');
		expect(boxesCard).toContain('Both are estimates.');
		expect(boxesCard).toContain("`${a.from === 'bank' ? 'from the bank' : 'typed by you'}, ${shortDate(a.on, year)}`");
		expect(inCard).toContain('Real money that has landed, not a guess.');
		expect(inCard).toContain('(an estimate: the average of {usualMonths(p.usualIn.months)})');
		expect(jobsCard).toMatch(/An estimate, from the Tax page, on what landed/);
		expect(jobsCard).toContain('(an estimate: the average of {usualMonths(p.usualIn.months)})');
		expect(inLabel('social_security')).toBe('Centrelink');
		expect(inLabel('employee')).toBe('Wages');
		expect(inLabel('untagged')).toBe('Not tagged yet');
	});
	it('sub-categories have a place on Setup, and the dashboard lists them inside their row', () => {
		const setup = workView('accounts');
		expect(setup).toContain('key="money-accounts-categories"');
		expect(setup).toContain('Nothing is rewritten: every transaction keeps the category it has, and taking one out again loses nothing.');
		expect(setup).toContain('<input type="hidden" name="name" value={k} /><input type="hidden" name="parent" value="" />');
		// A category that has sub-categories isn't offered to go under another; a sub-category isn't offered as a parent.
		expect(work).toContain('const canGoUnder = $derived(categories.filter((c) => !nestGroups.some((g) => g.parent.toLowerCase() === c.toLowerCase())));');
		expect(work).toContain('const canHold = $derived(categories.filter((c) => !(c.toLowerCase() in data.catParents) && c.toLowerCase() !== nestName.trim().toLowerCase()));');
		expect(read(`${PARTS_DIR}/BoxRow.svelte`)).toContain('{#each r.children as c (c.key)}');
		expect(boxesCard).toContain('{#each r.children as c (c.key)}');
		// Search knows the place, and it opens at that section.
		expect(findPlaces('sub-categories')[0]).toMatchObject({ name: 'Sub-categories', within: 'Money › Setup' });
		expect(placeHref(findPlaces('sub cat')[0])).toBe('/money/setup?fold=money-accounts-categories');
	});
	it('nothing that was on Money’s screens before is lost', () => {
		const all = moneyScreens();
		for (const k of ['money-budget-dump', 'money-budget-summary', 'money-budget-vs', 'money-budget-lines', 'money-overview-projections', 'money-overview-due', 'money-bills-list', 'money-accounts-list', 'money-accounts-settings', 'money-accounts-doubles', 'money-accounts-rules', 'money-accounts-bank']) expect(all, k).toContain(`key="${k}"`);
		expect(moneyScreenFiles()).toEqual(expect.arrayContaining([`${PARTS_DIR}/PlanJobs.svelte`, `${PARTS_DIR}/PlanBoxes.svelte`, `${PARTS_DIR}/PlanMoneyIn.svelte`]));
	});
});

describe('X-2: the guardrails, as far as the code itself shows them', () => {
	it('the money helper gets no new power: the same actions as before, and none that pays, sends or moves money', () => {
		expect(Object.keys(ACTIONS).filter((a) => a.startsWith('money.')).sort()).toEqual(['money.add_bill', 'money.add_budget_line', 'money.add_rule', 'money.categorise', 'money.connect', 'money.disconnect', 'money.edit_rule', 'money.import', 'money.merge_category', 'money.refresh_brackets', 'money.set_income_type', 'money.set_transfer', 'money.split', 'money.sync', 'money.tidy_up', 'money.undo_budget_line', 'money.undo_rule']);
		expect(Object.keys(ACTIONS).filter((a) => a.startsWith('money.') && /cash|atm|pay|send|move/i.test(a))).toEqual([]);
		// And no helper anywhere gained an action for the plan page: its forms are yours alone.
		expect(Object.keys(ACTIONS).filter((a) => /nest|sub_?categor|job|put_?by|saving|limit/i.test(a))).toEqual([]);
	});
	it('the plan’s own forms change budget lines, the grouping and your answers only: never a transaction, an account or a rule', () => {
		const tables = [...new Set([...planActions.matchAll(/\.from\('([a-z_]+)'\)/g)].map((m) => m[1]))].sort();
		expect(tables).toEqual(['budget_lines', 'money_categories', 'suggestion_dismissals']);
		expect(planActions).not.toMatch(/service_role|adminClient|createGate|fetch\(|\.rpc\(/);
		// They run as you (the page's own database client), so the per-person rules apply.
		expect(actionsCode).toContain("import * as plan from '#lib/server/money/plan-actions.ts';");
	});
	it('no AI, no outside service and nothing kept on the device in the new code', () => {
		for (const f of ['src/lib/money-plan.ts', 'src/lib/server/money/plan.ts', 'src/lib/server/money/plan-actions.ts', `${PARTS_DIR}/PlanJobs.svelte`, `${PARTS_DIR}/PlanBoxes.svelte`, `${PARTS_DIR}/PlanMoneyIn.svelte`]) {
			expect(read(f), f).not.toMatch(/anthropic|\/ai\/|fetch\(|https?:\/\/|localStorage|sessionStorage|remember\(/i);
		}
	});
	it('bank text is shown as text: no part of the board renders it as page code', () => {
		expect(board).not.toMatch(/\{@html/);
		expect(read('src/lib/components/CategoryBox.svelte')).not.toMatch(/\{@html/);
	});
	it('database update 0047 only adds things, and keeps each person to their own rows', () => {
		expect(DB_VERSION).toBe(47);
		expect(sqlCode).toMatch(/create or replace function public\.app_db_version\(\)[\s\S]*?select 47;/);
		expect(sqlCode).toContain('insert into public.db_updates (n) values (47) on conflict (n) do nothing;');
		expect(sqlCode).not.toMatch(/\bdrop\b|\btruncate\b|\bdelete from\b|alter table [a-z_.]+ drop|\bupdate public\./i);
		expect(sqlCode).toContain('alter table public.money_categories enable row level security;');
		expect(sqlCode).toContain('alter table public.money_categories force row level security;');
		expect(sqlCode).toContain('revoke all on public.money_categories from anon, authenticated;');
		expect(sqlCode).toMatch(/create policy "money_categories: own rows" on public\.money_categories\s+for all to authenticated using \(\(select auth\.uid\(\)\) = user_id\) with check \(\(select auth\.uid\(\)\) = user_id\);/);
		// You can never write the owner yourself: only the name and what it sits under.
		expect(sqlCode).toContain('grant insert (name, parent_id), update (name, parent_id) on public.money_categories to authenticated;');
		expect(sqlCode).not.toMatch(/to anon/);
		// It can be run twice, and the way back is written down.
		expect(sqlCode).toContain('create table if not exists public.money_categories (');
		expect(sql).toContain('-- TO UNDO');
	});
	it('the new table is in the backup, so a restore brings the grouping back', () => {
		expect(BACKUP_TABLES.map((t) => t.name)).toContain('money_categories');
		expect(BACKUP_TABLES.find((t) => t.name === 'money_categories')).toEqual({ name: 'money_categories', owner: 'user_id' });
	});
});
