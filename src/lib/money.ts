// The Money section's maths (batch D-1, Dave's plan v2, 9 Dec 2026). Pure functions only:
// no database, no network, so every rule here is tested directly (tests/money-maths.test.ts).
// Money is always whole cents. Outgoing transactions are negative, incoming positive.
import { addDays, addMonths, daysBetween, weekStart } from './recurrence.ts';
import { financialYear, formatMoney } from './invoices.ts';

export { formatMoney, parseMoney, financialYear, fyLabel } from './invoices.ts';

// ---- still to sort -------------------------------------------------------------------

/** How many of the newest transactions Money's screens list. */
export const SHOWN_MAX = 1500;
/**
 * "Still to sort": no category yet, and not a move between your own accounts. The one rule
 * behind the Sort page's list, the count on the Sort door and the quiet number beside Money in
 * the menu (batch Z-1), so the three can't disagree.
 */
export const needsSorting = (t: { category: string; kind: string }): boolean => !t.category && t.kind !== 'transfer';

// ---- accounts ----------------------------------------------------------------------

export type AccountJob = 'business' | 'bills' | 'tax' | 'spending' | 'savings' | 'other' | 'cash';
export const ACCOUNT_JOBS: { value: AccountJob; label: string }[] = [
	{ value: 'business', label: 'Business: income in, business costs out' },
	{ value: 'bills', label: 'Bills and direct debits' },
	{ value: 'tax', label: 'Tax money: can’t touch' },
	{ value: 'spending', label: 'Spending: my allowance' },
	{ value: 'savings', label: 'Savings' },
	{ value: 'other', label: 'Other' },
	// Batch X-1: money in your hand. No bank reads it: you type what you spent and count it.
	{ value: 'cash', label: 'Cash: typed in by you' }
];
/** One word for an account's job, beside its name on the dashboard. */
export const JOB_WORD: Record<AccountJob, string> = { business: 'Business', bills: 'Bills', tax: 'Tax', spending: 'Spending', savings: 'Savings', other: 'Other', cash: 'Cash, typed in by you' };
/**
 * Money in a given currency: Australian dollars as usual ($12.50), anything else with its code
 * (ZAR 21.34, USD 5.00). Amounts are stored as hundredths of the currency, like cents.
 */
export function formatIn(cents: number, currency = 'AUD'): string {
	if (!currency || currency === 'AUD') return formatMoney(cents);
	try {
		return new Intl.NumberFormat('en-AU', { style: 'currency', currency, currencyDisplay: 'code' }).format(cents / 100).replace(/ /g, ' ');
	} catch {
		return `${currency} ${(cents / 100).toFixed(2)}`;
	}
}

/** What an account is called on screen: its nickname if it has one, else its real name. */
export const accountLabel = (a: { name: string; nickname?: string | null }) => (a.nickname ?? '').trim() || a.name;

export const isAccountJob = (v: unknown): v is AccountJob => ACCOUNT_JOBS.some((j) => j.value === v);

/** Dave's five accounts (9 Dec 2026), pre-filled as suggestions. No balances. */
export const STARTER_ACCOUNTS: { name: string; bank: string; job: AccountJob; area: Area }[] = [
	{ name: 'Westpac Business', bank: 'Westpac', job: 'business', area: 'business' },
	{ name: 'Westpac Personal', bank: 'Westpac', job: 'bills', area: 'personal' },
	{ name: 'Westpac Savings', bank: 'Westpac', job: 'tax', area: 'personal' },
	{ name: 'ING Spending', bank: 'ING', job: 'spending', area: 'personal' },
	{ name: 'ING Savings', bank: 'ING', job: 'savings', area: 'personal' }
];

export type Area = 'personal' | 'business';
export const isArea = (v: unknown): v is Area => v === 'personal' || v === 'business';

// ---- how often ---------------------------------------------------------------------

export type Frequency = 'weekly' | 'fortnightly' | 'monthly' | 'quarterly' | 'yearly';
export const FREQUENCIES: { value: Frequency; label: string }[] = [
	{ value: 'weekly', label: 'Weekly' },
	{ value: 'fortnightly', label: 'Fortnightly' },
	{ value: 'monthly', label: 'Monthly' },
	{ value: 'quarterly', label: 'Quarterly' },
	{ value: 'yearly', label: 'Yearly' }
];
export const isFrequency = (v: unknown): v is Frequency => FREQUENCIES.some((f) => f.value === v);

/**
 * How often a budget line comes (batch X-1): the five above, or 'once' for a one-off cost with a
 * date. Bills stay on the five. A one-off is never spread over weeks or months: it counts in the
 * month it falls due, so it stays out of the per-period sums (summary, budget vs actual, projections).
 */
export type LineFrequency = Frequency | 'once';
export const LINE_FREQUENCIES: { value: LineFrequency; label: string }[] = [...FREQUENCIES, { value: 'once', label: 'One-off (on a date)' }];
export const isLineFrequency = (v: unknown): v is LineFrequency => LINE_FREQUENCIES.some((f) => f.value === v);
/** The lines that repeat (everything but a one-off), typed so the per-period sums can use them. */
export const repeating = <L extends { frequency: LineFrequency }>(lines: L[]) => lines.filter((l): l is L & { frequency: Frequency } => l.frequency !== 'once');

/** Times per year (the spreadsheet's own maths: monthly = 12/52 of a week's worth per week). */
export const PER_YEAR: Record<Frequency, number> = { weekly: 52, fortnightly: 26, monthly: 12, quarterly: 4, yearly: 1 };

/** An amount at one frequency, as a weekly, monthly or yearly amount (whole cents). */
export function perPeriod(cents: number, freq: Frequency, period: 'weekly' | 'monthly' | 'yearly'): number {
	const yearly = cents * PER_YEAR[freq];
	return Math.round(period === 'yearly' ? yearly : period === 'monthly' ? yearly / 12 : yearly / 52);
}

/** The next date after `from` for something that repeats at `freq` starting `anchor`. */
export function nextOccurrence(anchor: string, freq: Frequency, from: string): string {
	let d = anchor;
	let i = 0;
	const step = (n: number) =>
		freq === 'weekly' ? addDays(anchor, 7 * n) : freq === 'fortnightly' ? addDays(anchor, 14 * n) : addMonths(anchor, n * (freq === 'monthly' ? 1 : freq === 'quarterly' ? 3 : 12));
	while (d < from && i < 2000) d = step(++i);
	return d;
}

// ---- budget lines ------------------------------------------------------------------

export type Flow = 'income' | 'expense' | 'transfer';
export const isFlow = (v: unknown): v is Flow => v === 'income' || v === 'expense' || v === 'transfer';

export interface BudgetLine {
	area: Area;
	flow: Flow;
	category: string;
	amount_cents: number;
	frequency: Frequency;
	essential: boolean;
}

/** The summary from Dave's Budget tab: income, Personal costs, Business costs, net, essential vs optional. */
export function budgetSummary(lines: BudgetLine[], period: 'weekly' | 'monthly' | 'yearly') {
	const s = { income: 0, personal: 0, business: 0, costs: 0, net: 0, essential: 0, optional: 0 };
	for (const l of lines) {
		const v = perPeriod(l.amount_cents, l.frequency, period);
		if (l.flow === 'income') s.income += v;
		else if (l.flow === 'expense') {
			s[l.area] += v;
			s.costs += v;
			s[l.essential ? 'essential' : 'optional'] += v;
		}
	}
	s.net = s.income - s.costs;
	return s;
}

// ---- transactions ------------------------------------------------------------------

export interface Tx {
	id: string;
	account_id: string;
	posted_on: string;
	amount_cents: number;
	description: string;
	category: string;
	kind: 'normal' | 'transfer';
	kind_by_hand?: boolean;
	income_type?: IncomeType | null;
	splits?: { category: string; amount_cents: number }[];
}

/** Lower case, numbers and punctuation squeezed out: "WOOLWORTHS 1234 ADELAIDE" → "woolworths adelaide". */
export function cleanPayee(description: string): string {
	return description
		.toLowerCase()
		.replace(/\b(card|eftpos|visa|debit|purchase|pos|value date|ref|receipt)\b/g, ' ')
		.replace(/[^a-z\s]/g, ' ')
		.replace(/\s+/g, ' ')
		.trim();
}

/** The duplicate-check key. A bank id wins; otherwise date + amount + description (+ "#2" for a repeat on the same day). */
export function dedupeKey(t: { bank_id?: string | null; posted_on: string; amount_cents: number; description: string }, nth = 1): string {
	if (t.bank_id) return `bank:${t.bank_id}`.slice(0, 400);
	const base = `h:${t.posted_on}|${t.amount_cents}|${t.description.toLowerCase().replace(/\s+/g, ' ').trim()}`;
	return (nth > 1 ? `${base}#${nth}` : base).slice(0, 400);
}

/** Gives each row in one import its key; identical rows on the same day become #1, #2 … (two coffees at the same price). */
export function keysForImport<T extends { bank_id?: string | null; posted_on: string; amount_cents: number; description: string }>(rows: T[]): (T & { dedupe_key: string })[] {
	const seen = new Map<string, number>();
	return rows.map((r) => {
		const base = dedupeKey(r);
		const n = (seen.get(base) ?? 0) + 1;
		seen.set(base, n);
		return { ...r, dedupe_key: r.bank_id ? base : dedupeKey(r, n) };
	});
}

/**
 * Transfers between your own accounts: money out of one matched with the same amount into
 * another of yours within 3 days. Returns pairs of ids. Rows you set by hand are left alone.
 * So is every row in the accounts named in `leaveOut` (batch X-1: your cash accounts). Cash is
 * typed in by you, so a cash row is never matched by a guess from its amount: a $50 cash
 * purchase and an unrelated $50 coming into a bank account that week are not one move.
 */
export const TRANSFER_DAYS = 3;
export function findTransfers(txs: Tx[], leaveOut: string[] = []): [string, string][] {
	const out = new Set(leaveOut);
	const free = txs.filter((t) => !t.kind_by_hand && t.kind === 'normal' && !out.has(t.account_id));
	const outs = free.filter((t) => t.amount_cents < 0).sort((a, b) => a.posted_on.localeCompare(b.posted_on));
	const ins = free.filter((t) => t.amount_cents > 0);
	const used = new Set<string>();
	const pairs: [string, string][] = [];
	for (const o of outs) {
		const match = ins
			.filter((i) => !used.has(i.id) && i.account_id !== o.account_id && i.amount_cents === -o.amount_cents && Math.abs(daysBetween(o.posted_on, i.posted_on)) <= TRANSFER_DAYS)
			.sort((a, b) => Math.abs(daysBetween(o.posted_on, a.posted_on)) - Math.abs(daysBetween(o.posted_on, b.posted_on)))[0];
		if (match) {
			used.add(match.id);
			pairs.push([o.id, match.id]);
		}
	}
	return pairs;
}

/**
 * Money changing currency inside one card (batch P-2): out of one pocket and into another
 * pocket of the SAME card (Wise, Revolut) within a day, in different currencies. The amounts
 * can't be compared (no exchange rates), so this is only ever a SUGGESTION the screen asks
 * about, and only when there is exactly one candidate each way. Rows set by hand are left alone.
 */
export const POCKET_MOVE_DAYS = 1;
export function findPocketMoves(txs: Tx[], accounts: { id: string; currency: string; parent_id?: string | null }[]): [string, string][] {
	const card = new Map(accounts.map((a) => [a.id, a.parent_id ?? a.id]));
	const currency = new Map(accounts.map((a) => [a.id, a.currency]));
	const free = txs.filter((t) => !t.kind_by_hand && t.kind === 'normal' && card.has(t.account_id));
	const outs = free.filter((t) => t.amount_cents < 0);
	const ins = free.filter((t) => t.amount_cents > 0);
	const fits = (o: Tx, i: Tx) =>
		o.account_id !== i.account_id &&
		card.get(o.account_id) === card.get(i.account_id) &&
		currency.get(o.account_id) !== currency.get(i.account_id) &&
		Math.abs(daysBetween(o.posted_on, i.posted_on)) <= POCKET_MOVE_DAYS;
	const pairs: [string, string][] = [];
	for (const o of outs) {
		const candidates = ins.filter((i) => fits(o, i));
		if (candidates.length !== 1) continue;
		if (outs.filter((x) => fits(x, candidates[0])).length !== 1) continue;
		pairs.push([o.id, candidates[0].id]);
	}
	return pairs;
}

/** The parts of a transaction that count, by category: its splits if it has any, otherwise itself. */
export function partsOf(t: Tx): { category: string; amount_cents: number }[] {
	return t.splits?.length ? t.splits : [{ category: t.category, amount_cents: t.amount_cents }];
}

/** Do the splits add up to the transaction exactly? */
export const splitsAddUp = (total: number, parts: { amount_cents: number }[]) => parts.length >= 2 && parts.reduce((a, p) => a + p.amount_cents, 0) === total && parts.every((p) => Math.sign(p.amount_cents) === Math.sign(total));

/** Spending by category (positive cents), transfers left out. */
export function spendingByCategory(txs: Tx[]): Map<string, number> {
	const m = new Map<string, number>();
	for (const t of txs) {
		if (t.kind === 'transfer') continue;
		for (const p of partsOf(t)) if (p.amount_cents < 0) m.set(p.category || 'To sort', (m.get(p.category || 'To sort') ?? 0) - p.amount_cents);
	}
	return m;
}

/** Total spent (positive cents) and earned, transfers left out. */
export function totals(txs: Tx[]) {
	let spent = 0;
	let earned = 0;
	for (const t of txs) {
		if (t.kind === 'transfer') continue;
		if (t.amount_cents < 0) spent -= t.amount_cents;
		else earned += t.amount_cents;
	}
	return { spent, earned };
}

// ---- rules ------------------------------------------------------------------------

/**
 * Employee wages and sole trader income count toward the tax brackets; 'other' (loan repayments,
 * refunds, gifts) never does. 'social_security' (Centrelink, batch U-1) counts too, at its
 * before-tax amount: a set percent was already taken out for tax.
 */
export type IncomeType = 'employee' | 'sole_trader' | 'other' | 'social_security';
export const INCOME_TYPES: readonly { value: IncomeType; label: string }[] = [
	{ value: 'employee', label: 'Employee wages' },
	{ value: 'sole_trader', label: 'Sole trader' },
	{ value: 'other', label: 'Other income (not taxed)' },
	{ value: 'social_security', label: 'Social security (Centrelink)' }
];
export const isIncomeType = (v: unknown): v is IncomeType => INCOME_TYPES.some((t) => t.value === v);

/** Highest "tax Centrelink takes out" percent the app accepts (matches the database check). */
export const SOCIAL_SECURITY_PCT_MAX = 50;
/** The percent Centrelink takes out unless you change it (Dave, 22 Dec 2026: a set 10%). */
export const SOCIAL_SECURITY_PCT_DEFAULT = 10;

/**
 * The before-tax amount of a payment that landed after a set percent was taken out for tax:
 * $900 in the bank at 10% was $1,000. At 0% it's the bank amount.
 */
export function grossFromNet(netCents: number, pct: number): number {
	const p = Math.min(Math.max(Number.isFinite(pct) ? pct : 0, 0), SOCIAL_SECURITY_PCT_MAX);
	return netCents <= 0 ? 0 : Math.round(netCents / (1 - p / 100));
}

export interface Rule {
	match: string;
	category: string;
	income_type?: IncomeType | null;
	/** "Anything with these words is a transfer between my own accounts, not spending" (batch P-2). */
	as_transfer?: boolean;
}

/** Do a rule's words appear in a description (as written, or in its cleaned payee)? */
export function ruleMatches(description: string, match: string): boolean {
	const m = match.trim().toLowerCase();
	return m.length >= 2 && (description.toLowerCase().includes(m) || cleanPayee(description).includes(m));
}

/** The rules that sort (a category or an income tag). A transfer-only rule never hides a shorter sorting rule. */
export const sortingRules = <R extends Rule>(rules: R[]): R[] => rules.filter((r) => r.category || r.income_type);

/** Is this transaction a transfer by one of your "counts as a transfer" rules? */
export const transferByRule = (description: string, rules: Rule[]): boolean => rules.some((r) => r.as_transfer && ruleMatches(description, r.match));
/** The rule for a description: the longest match wins ("woolworths metro" beats "woolworths"). */
export function ruleFor(description: string, rules: Rule[]): Rule | null {
	// Matches the description as written or its cleaned payee ("WOOLWORTHS 1234 ADELAIDE" → "woolworths adelaide").
	const d = description.toLowerCase();
	const payee = cleanPayee(description);
	return rules.filter((r) => r.match && (d.includes(r.match.toLowerCase()) || payee.includes(r.match.toLowerCase()))).sort((a, b) => b.match.length - a.match.length)[0] ?? null;
}

/** The words a new rule would match: the cleaned payee's first two words ("woolworths adelaide" → "woolworths adelaide"). */
export function ruleWordsFor(description: string): string {
	return cleanPayee(description).split(' ').filter((w) => w.length > 1).slice(0, 2).join(' ');
}

// ---- bills ------------------------------------------------------------------------

/** How long a gap usually is, in days, for each frequency (with leeway for weekends and short months). */
const GAP_RANGES: [Frequency, number, number][] = [
	['weekly', 5, 9],
	['fortnightly', 12, 16],
	['monthly', 26, 35],
	['quarterly', 80, 100],
	['yearly', 350, 380]
];

export interface BillSuggestion {
	key: string;
	name: string;
	frequency: Frequency;
	amount_cents: number;
	account_id: string;
	last_on: string;
	times: number;
}

/**
 * Spot regular bills: the same payee, a similar amount (within 10%), at a regular gap,
 * 3 or more times. Only a suggestion: nothing is added without your OK.
 */
export function spotBills(txs: Tx[], known: { match: string; name: string }[], hidden: string[]): BillSuggestion[] {
	const groups = new Map<string, Tx[]>();
	for (const t of txs) {
		if (t.kind === 'transfer' || t.amount_cents >= 0) continue;
		const key = cleanPayee(t.description).split(' ').slice(0, 2).join(' ');
		if (key.length < 3) continue;
		groups.set(key, [...(groups.get(key) ?? []), t]);
	}
	const out: BillSuggestion[] = [];
	for (const [key, list] of groups) {
		if (list.length < 3 || hidden.includes(key)) continue;
		if (known.some((b) => (b.match && key.includes(b.match.toLowerCase())) || (b.match && b.match.toLowerCase().includes(key)) || cleanPayee(b.name).startsWith(key))) continue;
		const sorted = [...list].sort((a, b) => a.posted_on.localeCompare(b.posted_on));
		const amounts = sorted.map((t) => -t.amount_cents).sort((a, b) => a - b);
		const median = amounts[Math.floor(amounts.length / 2)];
		if (!amounts.every((a) => Math.abs(a - median) <= median * 0.1)) continue;
		const gaps = sorted.slice(1).map((t, i) => daysBetween(sorted[i].posted_on, t.posted_on));
		const freq = GAP_RANGES.find(([, lo, hi]) => gaps.every((g) => g >= lo && g <= hi));
		if (!freq) continue;
		const last = sorted[sorted.length - 1];
		out.push({ key, name: titleCase(key), frequency: freq[0], amount_cents: -last.amount_cents, account_id: last.account_id, last_on: last.posted_on, times: list.length });
	}
	return out.sort((a, b) => b.times - a.times);
}

const titleCase = (s: string) => s.replace(/\b[a-z]/g, (c) => c.toUpperCase());

/** Price-rise flag: up 5% or more on the previous amount. */
export const PRICE_RISE = 0.05;
export const isPriceRise = (previous: number, now: number) => previous > 0 && now >= previous * (1 + PRICE_RISE);

/** The transactions that belong to a bill (its match words in the description, money out). */
export function billPayments(bill: { match: string; account_id?: string | null }, txs: Tx[]): Tx[] {
	const m = bill.match.trim().toLowerCase();
	if (!m) return [];
	return txs
		.filter((t) => t.amount_cents < 0 && t.kind !== 'transfer' && t.description.toLowerCase().includes(m))
		.sort((a, b) => a.posted_on.localeCompare(b.posted_on));
}

/** The latest rise for a bill: its last two payments, flagged at 5% or more. */
export function latestRise(bill: { match: string }, txs: Tx[]): { from: number; to: number; on: string } | null {
	const p = billPayments(bill, txs);
	if (p.length < 2) return null;
	const [prev, last] = p.slice(-2);
	return isPriceRise(-prev.amount_cents, -last.amount_cents) ? { from: -prev.amount_cents, to: -last.amount_cents, on: last.posted_on } : null;
}

/** A due date this many days old with no payment gets a quiet "not seen yet"; it stops being mentioned after BILL_LATE_UNTIL. */
export const BILL_LATE_DAYS = 4;
export const BILL_LATE_UNTIL = 45;
/** A payment up to this many days before the due date still counts as that payment. */
export const BILL_EARLY_DAYS = 5;

export interface BillCheck {
	/** The last real payment found for this bill. */
	last: { cents: number; on: string } | null;
	/** The last payment isn't what you entered (and you haven't said "keep mine" for that amount). */
	differs: boolean;
	/** A due date that has passed with no payment found: its date. */
	missing: string | null;
}

/**
 * A bill you entered against the real payments (batch P-2). Only tells you; the app never
 * changes a bill itself. Bills marked "changes each time" are never called different.
 */
export function billCheck(
	bill: { match: string; frequency: Frequency; amount_cents: number; next_due: string | null; active: boolean; variable?: boolean; kept_amount_cents?: number | null },
	txs: Tx[],
	today: string
): BillCheck {
	const payments = billPayments(bill, txs);
	const lastTx = payments[payments.length - 1];
	const last = lastTx ? { cents: -lastTx.amount_cents, on: lastTx.posted_on } : null;
	const differs = !!last && !bill.variable && last.cents !== bill.amount_cents && last.cents !== (bill.kept_amount_cents ?? null);
	let missing: string | null = null;
	// Only when its payments have been found before, so a bill whose statement words are wrong isn't called late.
	if (last && bill.active && bill.next_due) {
		const due = dueDates({ id: '', name: '', account_id: null, frequency: bill.frequency, amount_cents: bill.amount_cents, next_due: bill.next_due, active: true }, addDays(today, -BILL_LATE_UNTIL), addDays(today, -BILL_LATE_DAYS)).pop();
		if (due && !payments.some((p) => p.posted_on >= addDays(due, -BILL_EARLY_DAYS))) missing = due;
	}
	return { last, differs, missing };
}

/** "2026 Q3" style label for a date, by calendar quarter. */
export const quarterOf = (d: string) => `${d.slice(0, 4)} Q${Math.floor((Number(d.slice(5, 7)) - 1) / 3) + 1}`;

/** A variable bill's total per quarter, newest first (for the quarterly comparison). */
export function quarterTotals(bill: { match: string }, txs: Tx[]): { quarter: string; cents: number }[] {
	const m = new Map<string, number>();
	for (const t of billPayments(bill, txs)) m.set(quarterOf(t.posted_on), (m.get(quarterOf(t.posted_on)) ?? 0) - t.amount_cents);
	return [...m].map(([quarter, cents]) => ({ quarter, cents })).sort((a, b) => b.quarter.localeCompare(a.quarter));
}

// ---- payday and safe to spend ------------------------------------------------------

export type PayCycle = 'weekly' | 'fortnightly' | 'monthly';

/** The next payday on or after tomorrow, from the pay cycle and a recent payday in Settings (null if not set). */
export function nextPayday(cycle: string, anchor: string | null, today: string): string | null {
	if (!anchor) return null;
	const f: Frequency = cycle === 'weekly' ? 'weekly' : cycle === 'monthly' ? 'monthly' : 'fortnightly';
	if (anchor > today) return anchor;
	return nextOccurrence(anchor, f, addDays(today, 1));
}

export interface Bill {
	id: string;
	name: string;
	account_id: string | null;
	frequency: Frequency;
	amount_cents: number;
	next_due: string | null;
	active: boolean;
}

/** Every due date of a bill from `from` to `to` (inclusive). */
export function dueDates(b: Bill, from: string, to: string): string[] {
	if (!b.active || !b.next_due) return [];
	const out: string[] = [];
	let d = nextOccurrence(b.next_due, b.frequency, from);
	let i = 0;
	while (d <= to && i < 60) {
		out.push(d);
		d = nextOccurrence(b.next_due, b.frequency, addDays(d, 1));
		i++;
	}
	return out;
}

/** Bills due between two days, soonest first. */
export function billsDue(bills: Bill[], from: string, to: string): { bill: Bill; on: string }[] {
	return bills.flatMap((bill) => dueDates(bill, from, to).map((on) => ({ bill, on }))).sort((a, b) => a.on.localeCompare(b.on));
}

export interface SafeToSpend {
	cents: number | null;
	balance: number | null;
	billsCents: number;
	buffer: number;
	setAside: number;
	payday: string | null;
	balanceAt: string | null;
	typed: boolean;
	why: string;
}

/**
 * Safe to spend till payday: the spending account's balance, minus bills due from that
 * account before payday, minus its minimum buffer, minus anything you've set aside.
 */
export function safeToSpend(
	account: { id: string; balance_cents: number | null; balance_at: string | null; balance_from: string; buffer_cents: number } | null,
	bills: Bill[],
	payday: string | null,
	today: string,
	setAside: number
): SafeToSpend {
	const blank = { cents: null, balance: null, billsCents: 0, buffer: 0, setAside, payday, balanceAt: null, typed: true };
	if (!account) return { ...blank, why: 'Give one account the job “Spending” first.' };
	if (account.balance_cents === null) return { ...blank, why: 'Type in the spending account’s balance (or connect the bank).' };
	const to = payday ? addDays(payday, -1) : addDays(today, 13);
	const billsCents = billsDue(bills.filter((b) => b.account_id === account.id), today, to).reduce((a, d) => a + d.bill.amount_cents, 0);
	const cents = account.balance_cents - billsCents - account.buffer_cents - setAside;
	return {
		cents,
		balance: account.balance_cents,
		billsCents,
		buffer: account.buffer_cents,
		setAside,
		payday,
		balanceAt: account.balance_at,
		typed: account.balance_from !== 'bank',
		why: payday ? '' : 'No payday set in Settings, so this looks 2 weeks ahead.'
	};
}

// ---- projections --------------------------------------------------------------------

/**
 * Projections from what you've actually spent and earned (not the budget): the weekly
 * average over the full weeks of data (up to 13), scaled to a week, month, quarter, year.
 * Fewer than 3 full weeks of data → `thin` (the screen says so).
 */
/** The full weeks the projections read: up to 13, ending last week. */
function projectionWindow(txs: Tx[], today: string): { weeks: number; rows: Tx[] } {
	const thisWeek = weekStart(today);
	const dated = txs.filter((t) => t.kind !== 'transfer' && t.posted_on < thisWeek);
	const first = dated.reduce((m, t) => (t.posted_on < m ? t.posted_on : m), thisWeek);
	const weeks = Math.min(13, Math.floor(daysBetween(weekStart(first), thisWeek) / 7));
	if (weeks < 1) return { weeks: 0, rows: [] };
	const from = addDays(thisWeek, -7 * weeks);
	return { weeks, rows: dated.filter((t) => t.posted_on >= from) };
}

export function projections(txs: Tx[], today: string) {
	const { weeks, rows } = projectionWindow(txs, today);
	if (weeks < 1) return { weeks: 0, thin: true, spend: null, earn: null };
	const { spent, earned } = totals(rows);
	const per = (cents: number, w: number) => Math.round((cents / weeks) * w);
	const scale = (cents: number) => ({ week: per(cents, 1), month: per(cents, 52 / 12), quarter: per(cents, 13), year: per(cents, 52) });
	return { weeks, thin: weeks < 3, spend: scale(spent), earn: scale(earned) };
}

/** Words that say how money moved, not who it went to. */
const HOW_WORDS = new Set(['transfer', 'to', 'from', 'payment', 'pay', 'internet', 'online', 'osko', 'direct', 'bpay', 'banking', 'mobile', 'funds', 'tfr', 'anz', 'app']);
/**
 * The words a projection part is grouped by: the cleaned payee's first two words, plus one more
 * for each of them that only says HOW ("transfer to cardco" rather than "transfer to"), so a
 * "counts as a transfer" rule made from it can't sweep up every bank transfer you make.
 */
export function partWordsFor(description: string): string {
	const words = cleanPayee(description).split(' ').filter((w) => w.length > 1);
	const n = 2 + words.slice(0, 2).filter((w) => HOW_WORDS.has(w)).length;
	return words.slice(0, n).join(' ');
}

export interface ProjectionPart {
	/** The words a "counts as a transfer" rule would match (the cleaned payee's first two words). */
	key: string;
	name: string;
	/** Total over the weeks read, and its share of the weekly figure. */
	cents: number;
	perWeek: number;
	count: number;
	/** Its biggest single payment, so one large one-off is easy to spot. */
	biggest: number;
}

/**
 * "What's in this number" (batch P-2): the spend side of the projection by payee, biggest
 * first, over the very same weeks. The parts add up to the projection's spend exactly
 * (everything past `top` is the last part, "Everything else", with no key).
 */
export function projectionParts(txs: Tx[], today: string, top = 8): ProjectionPart[] {
	const { weeks, rows } = projectionWindow(txs, today);
	if (weeks < 1) return [];
	const groups = new Map<string, ProjectionPart>();
	for (const t of rows) {
		if (t.amount_cents >= 0) continue;
		const key = partWordsFor(t.description);
		const id = key.length >= 2 ? key : '';
		const g = groups.get(id) ?? { key: id, name: id ? titleCase(id) : 'No name on the statement', cents: 0, perWeek: 0, count: 0, biggest: 0 };
		g.cents -= t.amount_cents;
		g.count++;
		g.biggest = Math.max(g.biggest, -t.amount_cents);
		groups.set(id, g);
	}
	const sorted = [...groups.values()].sort((a, b) => b.cents - a.cents);
	const head = sorted.slice(0, top);
	const tail = sorted.slice(top);
	if (tail.length) head.push({ key: '', name: `Everything else (${tail.length} more)`, cents: tail.reduce((a, g) => a + g.cents, 0), perWeek: 0, count: tail.reduce((a, g) => a + g.count, 0), biggest: Math.max(...tail.map((g) => g.biggest)) });
	return head.map((g) => ({ ...g, perWeek: Math.round(g.cents / weeks) }));
}

// ---- tax ----------------------------------------------------------------------------

/** One bracket: income over `over` (whole dollars) is taxed at `rate` (0.15 = 15c in the dollar). */
export interface Bracket {
	over: number;
	rate: number;
}

/**
 * The ATO's resident tax rates for 2026–27, read from the ATO's own page on 9 Dec 2026
 * (page "Last updated 13 August 2026"). They don't include the Medicare levy of 2%.
 */
export const PRESET_BRACKETS = Object.freeze({
	fy: 2026,
	rows: Object.freeze([
		{ over: 18200, rate: 0.15 },
		{ over: 45000, rate: 0.3 },
		{ over: 135000, rate: 0.37 },
		{ over: 190000, rate: 0.45 }
	]) as readonly Bracket[],
	source_url: 'https://www.ato.gov.au/tax-rates-and-codes/tax-rates-australian-residents',
	source_date: 'ATO page updated 13 Aug 2026, read 9 Dec 2026'
});
export const MEDICARE_RATE = 0.02;
export const MEDICARE_SOURCE = PRESET_BRACKETS.source_url;

/** Are these brackets sensible? Thresholds rising, rates between 0 and 60%, 1 to 10 rows. */
export function bracketsLookRight(rows: unknown): rows is Bracket[] {
	if (!Array.isArray(rows) || rows.length < 1 || rows.length > 10) return false;
	let last = -1;
	for (const r of rows) {
		if (!r || typeof r !== 'object') return false;
		const { over, rate } = r as Bracket;
		if (!Number.isFinite(over) || !Number.isFinite(rate) || over <= last || over < 0 || over > 10_000_000 || rate <= 0 || rate > 0.6) return false;
		last = over;
	}
	return true;
}

/** Income tax (cents) on a year's taxable income (cents). */
export function taxOn(incomeCents: number, rows: readonly Bracket[], medicare: boolean): number {
	let tax = 0;
	for (let i = 0; i < rows.length; i++) {
		const lo = rows[i].over * 100;
		const hi = i + 1 < rows.length ? rows[i + 1].over * 100 : Infinity;
		if (incomeCents > lo) tax += (Math.min(incomeCents, hi) - lo) * rows[i].rate;
	}
	if (medicare) tax += Math.max(0, incomeCents) * MEDICARE_RATE;
	return Math.round(tax);
}

export const TAX_BUFFERS = [5, 10, 20] as const;

/**
 * What to put aside for one sole trader payment: the estimated tax on the year's total
 * with the payment, minus without it, plus your safety buffer. Employee income only
 * moves you up the brackets (its tax is already withheld). An estimate, not tax advice.
 */
export function setAsideFor(paymentCents: number, incomeBeforeCents: number, rows: readonly Bracket[], medicare: boolean, bufferPct: number): number {
	if (paymentCents <= 0) return 0;
	const extra = taxOn(incomeBeforeCents + paymentCents, rows, medicare) - taxOn(incomeBeforeCents, rows, medicare);
	return Math.round(extra * (1 + bufferPct / 100));
}

/**
 * Each wage or sole trader bank transaction this financial year, oldest first, with what to put
 * aside (0 for employee income). Social security isn't in this older bank-only view: the year's
 * real sum is `setAsides` in tax-set-aside.ts.
 */
export function incomeWithSetAside(txs: Tx[], fy: number, rows: readonly Bracket[], medicare: boolean, bufferPct: number) {
	const income = txs.filter((t) => t.kind !== 'transfer' && t.amount_cents > 0 && (t.income_type === 'employee' || t.income_type === 'sole_trader') && financialYear(t.posted_on) === fy).sort((a, b) => a.posted_on.localeCompare(b.posted_on));
	let running = 0;
	return income.map((t) => {
		const setAside = t.income_type === 'sole_trader' ? setAsideFor(t.amount_cents, running, rows, medicare, bufferPct) : 0;
		running += t.amount_cents;
		return { tx: t, setAside, runningAfter: running };
	});
}

/**
 * Super put aside so far this financial year (batch N-0): the monthly amount × months from July
 * up to and including this month. 1 July → 1 month; 15 Dec → 6; 30 June → 12. An estimate,
 * not advice: it only counts what you said you'd put aside.
 */
export function superSoFar(monthlyCents: number, today: string): { cents: number; months: number } {
	const m = Number(today.slice(5, 7));
	const months = m >= 7 ? m - 6 : m + 6;
	return { cents: Math.max(0, Math.round(monthlyCents)) * months, months };
}

// ---- statement CSV files ----------------------------------------------------------------

/** Reads CSV text into rows (handles quotes, commas inside quotes, CRLF). */
export function parseCsv(text: string): string[][] {
	const rows: string[][] = [];
	let row: string[] = [];
	let cell = '';
	let quoted = false;
	const s = text.replace(/^﻿/, '');
	for (let i = 0; i < s.length; i++) {
		const c = s[i];
		if (quoted) {
			if (c === '"' && s[i + 1] === '"') {
				cell += '"';
				i++;
			} else if (c === '"') quoted = false;
			else cell += c;
		} else if (c === '"') quoted = true;
		else if (c === ',') {
			row.push(cell);
			cell = '';
		} else if (c === '\n' || c === '\r') {
			if (c === '\r' && s[i + 1] === '\n') i++;
			row.push(cell);
			if (row.some((x) => x.trim())) rows.push(row);
			row = [];
			cell = '';
		} else cell += c;
	}
	row.push(cell);
	if (row.some((x) => x.trim())) rows.push(row);
	return rows;
}

export interface CsvColumns {
	date: number;
	description: number;
	amount: number | null;
	debit: number | null;
	credit: number | null;
	/** True when the file has no heading row (ING often has none). */
	noHeader?: boolean;
}

/**
 * Finds the columns from the heading row (Westpac: Date, Narrative, Debit Amount, Credit
 * Amount; ING: Date, Description, Credit, Debit; others: Date, Description, Amount).
 * Null when the headings aren't recognised: then you match the columns by hand.
 */
export function guessColumns(header: string[]): CsvColumns | null {
	const h = header.map((x) => x.trim().toLowerCase());
	const find = (...words: string[]) => h.findIndex((x) => words.some((w) => x === w || x.startsWith(`${w} `)));
	const date = find('date', 'transaction date', 'posted date', 'effective date');
	const description = find('narrative', 'description', 'details', 'transaction details', 'memo', 'payee');
	const amount = find('amount');
	const debit = find('debit', 'debit amount', 'withdrawal', 'withdrawals');
	const credit = find('credit', 'credit amount', 'deposit', 'deposits');
	if (date < 0 || description < 0) return null;
	if (amount >= 0 && debit < 0) return { date, description, amount, debit: null, credit: null };
	if (debit >= 0 && credit >= 0) return { date, description, amount: null, debit, credit };
	return null;
}

/** "25/11/2026", "25/11/26", "2026-11-25" → "2026-11-25" (Australian day-first). Null if not a real date. */
export function parseBankDate(raw: string): string | null {
	const s = raw.trim();
	let y: number, m: number, d: number;
	let match = /^(\d{4})-(\d{1,2})-(\d{1,2})/.exec(s);
	if (match) [y, m, d] = [Number(match[1]), Number(match[2]), Number(match[3])];
	else if ((match = /^(\d{1,2})[/.-](\d{1,2})[/.-](\d{2}|\d{4})$/.exec(s))) {
		[d, m, y] = [Number(match[1]), Number(match[2]), Number(match[3])];
		if (y < 100) y += 2000;
	} else return null;
	const iso = `${y}-${String(m).padStart(2, '0')}-${String(d).padStart(2, '0')}`;
	const dt = new Date(`${iso}T00:00:00Z`);
	return dt.getUTCFullYear() === y && dt.getUTCMonth() + 1 === m && dt.getUTCDate() === d ? iso : null;
}

/** "-84.20", "$1,234.56", "(12.00)", "12.00 DR" → signed cents. Null if not money. */
export function parseSignedMoney(raw: string): number | null {
	let s = raw.trim().replace(/[$\s,]/g, '');
	if (!s) return null;
	let neg = false;
	if (/^\(.*\)$/.test(s)) {
		neg = true;
		s = s.slice(1, -1);
	}
	if (/dr$/i.test(s)) {
		neg = true;
		s = s.slice(0, -2);
	} else if (/cr$/i.test(s)) s = s.slice(0, -2);
	if (s.startsWith('-')) {
		neg = !neg;
		s = s.slice(1);
	} else if (s.startsWith('+')) s = s.slice(1);
	if (!/^\d{1,11}(\.\d{1,2})?$/.test(s)) return null;
	const [whole, frac = ''] = s.split('.');
	const cents = Number(whole) * 100 + Number(frac.padEnd(2, '0'));
	return neg ? -cents : cents;
}

export interface CsvRow {
	posted_on: string;
	amount_cents: number;
	description: string;
}

/** Turns a statement's rows into transactions. Rows that can't be read are counted, not guessed. */
export function rowsFromCsv(rows: string[][], cols: CsvColumns): { rows: CsvRow[]; skipped: number } {
	const out: CsvRow[] = [];
	let skipped = 0;
	for (const r of cols.noHeader ? rows : rows.slice(1)) {
		const posted_on = parseBankDate(r[cols.date] ?? '');
		const description = (r[cols.description] ?? '').trim().replace(/\s+/g, ' ').slice(0, 300);
		let amount: number | null = null;
		if (cols.amount !== null) amount = parseSignedMoney(r[cols.amount] ?? '');
		else {
			const debit = parseSignedMoney(r[cols.debit ?? -1] ?? '');
			const credit = parseSignedMoney(r[cols.credit ?? -1] ?? '');
			if (debit) amount = -Math.abs(debit);
			else if (credit) amount = Math.abs(credit);
		}
		if (!posted_on || !amount) skipped++;
		else out.push({ posted_on, amount_cents: amount, description });
	}
	return { rows: out, skipped };
}

/** Week (Monday) to date, for "this week's spending". */
export const weekFrom = (today: string) => weekStart(today);

/** The category list from Dave's spreadsheet ("Lists & Settings"), offered in every category box. You can type new ones. */
export const COMMON_CATEGORIES = [
	'Income', 'Housing', 'Utilities', 'Subscriptions', 'Health & Fitness', 'Vehicle', 'Food', 'Lifestyle',
	// Batch N-1 (Dave): friends and loans, and the bits of Lifestyle he wanted apart.
	'Friends & family', 'Loan out', 'Loan in', 'Booze', 'Events', 'Restaurants & bars', 'Clothes & grooming',
	'Bank Fees', 'Music', 'Software', 'Hosting', 'Communications', 'Fees & Licences', 'E-commerce', 'Services', 'Savings', 'Other'
] as const;

// ---- bank feed health --------------------------------------------------------------

/** After this long without a good read, the feed counts as stopped (it normally reads once a day). */
export const FEED_STALE_HOURS = 48;

/** Batch V-1: a bank whose balances haven't been refreshed for this many days counts as not sending fresh data. */
export const BANK_STALE_DAYS = 3;

export interface BankProblem {
	/** The bank's id in the feed (the part of an account ref before the first colon). */
	bank: string;
	name: string;
	kind: 'signin' | 'stalled' | 'stale' | 'problem';
	since: string | null;
	/** The full quiet line, in the app's own words. */
	line: string;
	/** A few words for the weekly review. */
	short: string;
	/** Can you fix it yourself? Only these show on Today. */
	fixable: boolean;
}

const dayMonth = (iso: string) => new Date(Date.parse(iso)).toLocaleDateString('en-AU', { day: 'numeric', month: 'short', timeZone: 'Australia/Sydney' });

/**
 * Batch V-1: which banks in the feed need attention, from what the last read kept. Pure:
 * BankSync's flag for the bank (a known code only), or, if it sent no flag, balances that the
 * bank's side hasn't refreshed for BANK_STALE_DAYS. The wording is the app's own. Never a push
 * alert: quiet lines on Money, Today (only what you can fix) and the weekly review.
 */
export function bankProblems(
	found: { ref: string; name?: string; bank_name?: string; bank_state?: string; bank_since?: string | null; fresh_at?: string }[] | null | undefined,
	now: number
): BankProblem[] {
	const groups = new Map<string, NonNullable<typeof found>>();
	for (const f of found ?? []) {
		if (!f || typeof f.ref !== 'string') continue;
		const i = f.ref.indexOf(':');
		const b = i < 0 ? f.ref : f.ref.slice(0, i);
		groups.set(b, [...(groups.get(b) ?? []), f]);
	}
	const out: BankProblem[] = [];
	for (const [bank, accounts] of groups) {
		const flaggedAcc = accounts.find((a) => a.bank_state === 'signin' || a.bank_state === 'stalled' || a.bank_state === 'problem');
		const clean = (v: unknown) => (typeof v === 'string' ? v : '').replace(/[^\p{L}\p{N} .&-]/gu, '').trim().slice(0, 40);
		const name = clean(flaggedAcc?.bank_name) || clean((accounts[0]?.name ?? '').trim().split(/\s+/)[0]) || 'A bank';
		const sinceRaw = flaggedAcc?.bank_since;
		const since = typeof sinceRaw === 'string' && !Number.isNaN(Date.parse(sinceRaw)) ? sinceRaw : null;
		const when = since ? dayMonth(since) : '';
		if (flaggedAcc?.bank_state === 'signin') {
			out.push({ bank, name, kind: 'signin', since, short: 'sign in again', fixable: true, line: `${name}: sign in again in BankSync${when ? ` (since ${when})` : ''}.` });
		} else if (flaggedAcc?.bank_state === 'stalled') {
			out.push({ bank, name, kind: 'stalled', since, short: 'stalled', fixable: false, line: `${name}: BankSync’s refresh has stalled${when ? ` since ${when}` : ''}. Nothing for you to do yet; if it lasts a week, ask BankSync’s support.` });
		} else if (flaggedAcc) {
			out.push({ bank, name, kind: 'problem', since, short: 'check it in BankSync', fixable: false, line: `${name}: has a problem BankSync didn’t explain${when ? ` (since ${when})` : ''}. Have a look at it in BankSync.` });
		} else {
			const fresh = accounts.map((a) => (typeof a.fresh_at === 'string' ? Date.parse(a.fresh_at) : NaN)).filter((n) => !Number.isNaN(n));
			if (!fresh.length) continue;
			const newest = Math.max(...fresh);
			if (now - newest > BANK_STALE_DAYS * 86_400_000) {
				const iso = new Date(newest).toISOString();
				out.push({ bank, name, kind: 'stale', since: iso, short: 'no fresh data', fixable: false, line: `${name}: no fresh data since ${dayMonth(iso)}.` });
			}
		}
	}
	return out;
}

/**
 * Is the approved bank feed in trouble? Returns a short reason (shown on Today and in the
 * weekly review) or null when it's fine or not set up. Never a push alert: a quiet line.
 */
export function feedProblem(c: { approved_at: string | null; last_sync_at: string | null; last_result: string } | null, now: number): string | null {
	if (!c?.approved_at) return null;
	if (c.last_result.startsWith('Problem')) return c.last_result.replace(/^Problem:\s*/, '');
	const since = c.last_sync_at ?? c.approved_at;
	if (now - Date.parse(since) > FEED_STALE_HOURS * 3_600_000) return `not read since ${since.slice(0, 10)}`;
	return null;
}

// ---- batch W-1 (Dave, 22 Dec 2026): sort by shop, graphs, this week's money -------------

/** How many transactions one "file all" press may take (a slow press is worse than two presses). */
export const SHOP_BATCH_MAX = 100;

/** "woolworths adelaide" → "Woolworths Adelaide" (the cleaned words only: letters and spaces). */
export const shopName = (key: string) => key.replace(/\b[a-z]/g, (c) => c.toUpperCase());

export interface ShopSuggestion {
	category: string;
	/** How many of this shop's sorted transactions are in that category… */
	used: number;
	/** …out of how many sorted ones there are. */
	of: number;
}

/**
 * The category you've used most for a shop before: a count of your own past choices, never an
 * AI guess. Splits and transfers don't count. A tie goes to the one used most recently. No
 * history → null (no suggestion).
 */
export function suggestCategory(key: string, txs: Tx[]): ShopSuggestion | null {
	if (!key) return null;
	const counts = new Map<string, { n: number; last: string }>();
	let of = 0;
	for (const t of txs) {
		if (!t.category || t.category === 'Split' || t.kind === 'transfer' || t.splits?.length) continue;
		if (ruleWordsFor(t.description) !== key) continue;
		of++;
		const c = counts.get(t.category) ?? { n: 0, last: '' };
		counts.set(t.category, { n: c.n + 1, last: t.posted_on > c.last ? t.posted_on : c.last });
	}
	const best = [...counts].sort((a, b) => b[1].n - a[1].n || (a[1].last < b[1].last ? 1 : -1))[0];
	return best ? { category: best[0], used: best[1].n, of } : null;
}

export interface ShopGroup<T extends Tx = Tx> {
	/** The words a rule for this shop would match (the cleaned payee's first two words). */
	key: string;
	name: string;
	rows: T[];
	/** Spent minus received, in cents, over the rows that count toward totals. */
	outCents: number;
	inCents: number;
	/** Rows left out of the two totals (another currency). */
	uncounted: number;
	suggestion: ShopSuggestion | null;
}

/**
 * Transactions still to sort, grouped by shop, the biggest group first. The shop is the same
 * cleaned text a rule uses, so the bank's text is only ever compared, never acted on. Transfers,
 * split and already-sorted rows stay out. Rows with no readable shop name come back apart, to be
 * sorted one by one.
 */
export function groupByShop<T extends Tx>(txs: T[], countsInTotals: (t: T) => boolean = () => true): { groups: ShopGroup<T>[]; unnamed: T[] } {
	const by = new Map<string, T[]>();
	const unnamed: T[] = [];
	for (const t of txs) {
		if (t.category || t.kind === 'transfer' || t.splits?.length) continue;
		const key = ruleWordsFor(t.description);
		if (key.length < 2) unnamed.push(t);
		else by.set(key, [...(by.get(key) ?? []), t]);
	}
	const groups = [...by].map(([key, rows]) => {
		const counted = rows.filter(countsInTotals);
		return {
			key,
			name: shopName(key),
			rows,
			outCents: counted.reduce((a, t) => (t.amount_cents < 0 ? a - t.amount_cents : a), 0),
			inCents: counted.reduce((a, t) => (t.amount_cents > 0 ? a + t.amount_cents : a), 0),
			uncounted: rows.length - counted.length,
			suggestion: suggestCategory(key, txs)
		};
	});
	groups.sort((a, b) => b.rows.length - a.rows.length || b.outCents + b.inCents - (a.outCents + a.inCents) || (a.key < b.key ? -1 : 1));
	return { groups, unnamed };
}

/** Money in and money out for each of the last `weeks` weeks (oldest first), transfers left out. The last one is this week so far. */
export function weeklyInOut(txs: Tx[], today: string, weeks = 8): { from: string; inCents: number; outCents: number }[] {
	const thisWeek = weekStart(today);
	return Array.from({ length: weeks }, (_, i) => {
		const from = addDays(thisWeek, -7 * (weeks - 1 - i));
		const to = addDays(from, 7);
		const { spent, earned } = totals(txs.filter((t) => t.posted_on >= from && t.posted_on < to));
		return { from, inCents: earned, outCents: spent };
	});
}

/**
 * This month against the budget, one row per category: what the budget lines allow in a month
 * and what was really spent since `monthStart` (transfers left out, splits counted by part).
 */
export function budgetVsActual(lines: BudgetLine[], txs: Tx[], monthStart: string): { category: string; budget: number; actual: number }[] {
	const actual = spendingByCategory(txs.filter((t) => t.posted_on >= monthStart));
	const budget = new Map<string, number>();
	for (const l of lines) if (l.flow === 'expense') budget.set(l.category || 'Other', (budget.get(l.category || 'Other') ?? 0) + perPeriod(l.amount_cents, l.frequency, 'monthly'));
	return [...new Set([...budget.keys(), ...actual.keys()])].sort().map((c) => ({ category: c, budget: budget.get(c) ?? 0, actual: actual.get(c) ?? 0 }));
}

export interface WeekStep {
	id: 'sort' | 'cash' | 'check' | 'aside';
	title: string;
	/** What's left in this step. Zero is the only thing that makes it read "done". */
	count: number;
	line: string;
	/** The Money screen where that work is done. */
	href: string;
	/** Nothing to count yet (no cash account): shown as "Not set up", never as "Done". */
	off?: boolean;
}

/** A cash count older than this is due again (Dave: he goes through his receipts once a week). */
export const CASH_COUNT_DAYS = 7;

/**
 * "This week's money": four steps (Sort, Cash, Check, Set aside), each counted from what's
 * recorded. Nothing is ticked by hand, so a step can't say done when it isn't. (Batch X-1: the
 * old fourth step, "Look", went when the dashboard itself became the look.)
 */
export function moneyWeekSteps(i: {
	toSort: number;
	shops: number;
	/** Is there a cash account, and how many days since it was last counted (null: never)? */
	cash: { daysSinceCount: number | null } | null;
	bankProblems: number;
	billsToCheck: number;
	billsDue: number;
	billsDueCents: number;
	/** Tax, super and Centrelink top-ups worked out on payments that arrived this week. */
	asideCents: number;
	asidePayments: number;
	/** Short in the tax account (0 when even or ahead). */
	shortCents: number;
	/** Is there a tax account with a balance to check against? Then "done" means it holds enough. */
	checkable: boolean;
}): WeekStep[] {
	const n = (count: number, one: string, many = `${one}s`) => `${count} ${count === 1 ? one : many}`;
	const checkBits = [i.bankProblems ? n(i.bankProblems, 'bank problem') : '', i.billsToCheck ? n(i.billsToCheck, 'bill') + ' to check' : ''].filter(Boolean);
	const due = i.billsDue ? `${n(i.billsDue, 'bill')} due in 14 days (${formatMoney(i.billsDueCents)})` : 'No bills due in 14 days';
	const fresh = i.asidePayments > 0 && i.asideCents > 0;
	// With a tax account to check, the step is done when the account holds enough (the app can't
	// see you move money any other way). Without one, this week's payments are all it can go by.
	const asideCount = i.checkable ? (i.shortCents > 0 ? 1 : 0) : fresh ? i.asidePayments : 0;
	const asideBits = [
		fresh ? `${formatMoney(i.asideCents)} worked out on ${n(i.asidePayments, 'payment')} this week (estimate)` : '',
		i.shortCents > 0 ? `tax account short by ${formatMoney(i.shortCents)}` : i.checkable && fresh ? 'your tax account holds enough' : ''
	].filter(Boolean);
	const days = i.cash?.daysSinceCount ?? null;
	const cashDue = !!i.cash && (days === null || days >= CASH_COUNT_DAYS);
	const cashLine = !i.cash ? 'No cash account yet' : days === null ? 'Not counted yet' : days === 0 ? 'Counted today' : `Last counted ${n(days, 'day')} ago`;
	return [
		{ id: 'sort', title: 'Sort', count: i.toSort, line: i.toSort ? `${i.toSort} to sort${i.shops ? `, from ${n(i.shops, 'shop')}` : ''}` : 'Nothing to sort', href: '/money/sort' },
		{ id: 'cash', title: 'Cash', count: cashDue ? 1 : 0, line: cashLine, href: '/money#cash', off: !i.cash },
		{ id: 'check', title: 'Check', count: i.bankProblems + i.billsToCheck, line: checkBits.length ? `${checkBits.join(', ')} · ${due}` : `Nothing to check · ${due}`, href: i.bankProblems && !i.billsToCheck ? '/money/setup' : '/money/plan?tab=bills' },
		{ id: 'aside', title: 'Set aside', count: asideCount, line: asideBits.length ? asideBits.join(' · ') : 'Nothing new to put aside this week', href: '/money/tax' }
	];
}
