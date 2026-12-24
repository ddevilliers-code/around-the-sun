// Money's month (batch X-1, 23 Dec 2026): what the dashboard shows for one calendar month.
// Pure functions only: no database, no network, so every rule here has a hand-worked test
// (tests/x1.test.ts). Whole cents. A transaction's money out is negative; every figure worked
// out here (spent, limit) is positive.
//
// The rules, as Dave approved them:
//  - Counted once. A payment that matches a bill counts under that bill and nowhere else.
//    Everything else counts under its category.
//  - A bill counts in the month it was due, even when the payment lands a few days either side.
//  - Three boxes. Bills: bills that come monthly or more often. Everyday: categories budgeted
//    weekly, fortnightly or monthly. Now and then: quarterly, yearly and one-off costs, counted
//    only in the month they fall due.
//  - Green, orange and red say one thing only: how spending is going against its limit.
//  - Transfers between your own accounts and money in other currencies are left out, as before.
//  - Sub-categories (batch X-2): a category that sits under another one is added into it. The
//    parent's row carries both; what is inside is listed under it.
import { addDays, addMonths, daysBetween, weekStart } from './recurrence.ts';
import { BILL_EARLY_DAYS, BILL_LATE_DAYS, BILL_LATE_UNTIL, PER_YEAR, formatMoney, partsOf, perPeriod, type Area, type Flow, type Frequency, type IncomeType, type LineFrequency, type Tx } from './money.ts';
import { shortDate } from './days.ts';

export interface MonthAccount {
	id: string;
	area: Area;
	currency: string;
	parent_id?: string | null;
	job?: string;
}
export interface MonthBill {
	id: string;
	name: string;
	match: string;
	account_id: string | null;
	frequency: Frequency;
	amount_cents: number;
	next_due: string | null;
	active: boolean;
	budget_line_id?: string | null;
	/** The day it was added to the app (YYYY-MM-DD). */
	created_on?: string | null;
}
export interface MonthLine {
	id: string;
	area: Area;
	flow: Flow;
	category: string;
	item: string;
	amount_cents: number;
	frequency: LineFrequency;
	/** When a quarterly, yearly or one-off cost falls due (null: no date yet). */
	next_due?: string | null;
}
export interface MonthTx extends Tx {
	/** The other half of a move between your own accounts, when the app found both. */
	transfer_pair?: string | null;
}

// ---- months and dates -------------------------------------------------------------------

/** "2026-12" for a day in December 2026. */
export const monthOf = (day: string) => day.slice(0, 7);
export const isMonth = (v: unknown): v is string => typeof v === 'string' && /^\d{4}-(0[1-9]|1[0-2])$/.test(v);
export const shiftMonth = (month: string, n: number) => addMonths(`${month}-01`, n).slice(0, 7);

/** A month's first and last day, and how many days it has. */
export function monthBounds(month: string): { from: string; to: string; days: number } {
	const from = `${month}-01`;
	const to = addDays(addMonths(from, 1), -1);
	return { from, to, days: Number(to.slice(8)) };
}

/**
 * The month a screen shows: the one asked for (?m=2026-11) when the app reads that month in full
 * and it is no more than `ahead` months away; anything else is the month today is in.
 * `readFrom` is the first day the app reads transactions from.
 */
export function pickMonth(asked: string | null, today: string, readFrom: string, ahead: number): { month: string; first: string; last: string; thisMonth: string } {
	const thisMonth = monthOf(today);
	const first = shiftMonth(monthOf(readFrom), 1);
	const last = shiftMonth(thisMonth, ahead);
	return { month: isMonth(asked) && asked >= first && asked <= last ? asked : thisMonth, first, last, thisMonth };
}

/** "December 2026". */
export function monthLabel(month: string): string {
	const [y, m] = month.split('-').map(Number);
	return new Date(Date.UTC(y, m - 1, 1)).toLocaleDateString('en-AU', { timeZone: 'UTC', month: 'long', year: 'numeric' });
}

/** Where today sits in a month: day 23 of 31. A finished month is on its last day; a month to come is on day 0. */
export interface Clock {
	month: string;
	from: string;
	to: string;
	days: number;
	day: number;
	finished: boolean;
}
export function clockFor(month: string, today: string): Clock {
	const b = monthBounds(month);
	const now = monthOf(today);
	return { month, ...b, day: month < now ? b.days : month === now ? Number(today.slice(8)) : 0, finished: month < now };
}

/**
 * Every date something repeating falls on between two days (inclusive), worked out from one known
 * date of it: backward as well as forward. (A bill's "next due" may already have moved on past the
 * month being looked at.) Monthly steps keep the day of the month ("the 31st" is the last day of
 * a shorter month).
 */
export function occurrencesIn(anchor: string, freq: Frequency, from: string, to: string): string[] {
	const out: string[] = [];
	if (from > to) return out;
	if (freq === 'weekly' || freq === 'fortnightly') {
		const step = freq === 'weekly' ? 7 : 14;
		for (let k = Math.ceil(daysBetween(anchor, from) / step), i = 0; i < 400; k++, i++) {
			const d = addDays(anchor, k * step);
			if (d > to) break;
			out.push(d);
		}
		return out;
	}
	const months = freq === 'monthly' ? 1 : freq === 'quarterly' ? 3 : 12;
	const apart = (Number(from.slice(0, 4)) - Number(anchor.slice(0, 4))) * 12 + (Number(from.slice(5, 7)) - Number(anchor.slice(5, 7)));
	for (let k = Math.floor(apart / months) - 1, i = 0; i < 400; k++, i++) {
		const d = addMonths(anchor, k * months);
		if (d > to) break;
		if (d >= from) out.push(d);
	}
	return out;
}

/** An amount at one frequency as an amount at another ($37 a month is $111 a quarter). */
export const amountAt = (cents: number, from: Frequency, to: Frequency) => Math.round((cents * PER_YEAR[from]) / PER_YEAR[to]);

/**
 * Which side an account's money is on (its own, or its card's for a pocket; personal when a row
 * has no account), and whether it is in dollars (other currencies stay out of every sum).
 */
export function accountsLookup(accounts: MonthAccount[]) {
	const by = new Map(accounts.map((a) => [a.id, a]));
	const side = (id: string | null | undefined): Area => {
		const a = id ? by.get(id) : undefined;
		const main = a?.parent_id ? by.get(a.parent_id) : undefined;
		return (main ?? a)?.area ?? 'personal';
	};
	const inDollars = (id: string | null | undefined) => !id || by.get(id)?.currency === 'AUD';
	return { side, inDollars, by };
}

// ---- the ledger: every dollar out, counted once -----------------------------------------------

/**
 * The bill a payment belongs to, if any: a switched-on bill whose statement words are in the
 * description. When several fit, the longest words win ("netflix premium" beats "netflix"),
 * then the bill whose amount is closest.
 */
export function billFor<B extends { match: string; active: boolean; amount_cents: number }>(t: Tx, bills: B[]): B | null {
	if (t.amount_cents >= 0 || t.kind === 'transfer') return null;
	const d = t.description.toLowerCase();
	let best: B | null = null;
	let bestLen = 0;
	for (const b of bills) {
		const m = b.match.trim().toLowerCase();
		if (!b.active || !m || !d.includes(m)) continue;
		if (!best || m.length > bestLen || (m.length === bestLen && Math.abs(b.amount_cents + t.amount_cents) < Math.abs(best.amount_cents + t.amount_cents))) {
			best = b;
			bestLen = m.length;
		}
	}
	return best;
}

/**
 * Which due date each payment of a bill was for: its nearest one, from BILL_EARLY_DAYS before the
 * date to BILL_LATE_UNTIL after it, each due date used once. A payment that fits none gets null
 * and counts in the month it was paid.
 */
export function matchPayments(bill: { frequency: Frequency; next_due: string | null }, payments: { id: string; posted_on: string }[]): Map<string, string | null> {
	const out = new Map<string, string | null>();
	const used = new Set<string>();
	for (const p of [...payments].sort((a, b) => a.posted_on.localeCompare(b.posted_on) || a.id.localeCompare(b.id))) {
		let best: string | null = null;
		if (bill.next_due) {
			for (const d of occurrencesIn(bill.next_due, bill.frequency, addDays(p.posted_on, -BILL_LATE_UNTIL), addDays(p.posted_on, BILL_EARLY_DAYS))) {
				if (used.has(d)) continue;
				if (best === null || Math.abs(daysBetween(d, p.posted_on)) < Math.abs(daysBetween(best, p.posted_on))) best = d;
			}
		}
		if (best) used.add(best);
		out.set(p.id, best);
	}
	return out;
}

/** One amount of money out, placed on a side, in a month, under a bill or a category. */
export interface Entry {
	txId: string;
	side: Area;
	/** The month it counts in: the month its bill was due, otherwise the month it was paid. */
	month: string;
	on: string;
	cents: number;
	billId: string | null;
	/** The due date a bill payment was for (null: none fitted, or not a bill). */
	due: string | null;
	/** As filed on the transaction ('' = not sorted yet). */
	category: string;
}
export interface Ledger {
	entries: Entry[];
	/** For each bill: due date → the payment found for it. */
	paid: Map<string, Map<string, { cents: number; on: string }>>;
}

/**
 * Every dollar out, counted once. A payment that matches a bill is one entry under that bill, on
 * the bill's side, in the month it was due. Anything else is one entry per part (a split counts
 * by its parts) under its category, on its account's side, in the month it was paid.
 */
export function buildLedger(i: { accounts: MonthAccount[]; bills: MonthBill[]; txs: MonthTx[] }): Ledger {
	const { side, inDollars } = accountsLookup(i.accounts);
	const entries: Entry[] = [];
	const paid: Ledger['paid'] = new Map();
	const byBill = new Map<string, MonthTx[]>();
	const claiming = i.bills.filter((b) => b.active && b.match.trim());
	for (const t of i.txs) {
		if (t.kind === 'transfer' || t.amount_cents >= 0 || !inDollars(t.account_id)) continue;
		const bill = billFor(t, claiming);
		if (bill) {
			const list = byBill.get(bill.id);
			if (list) list.push(t);
			else byBill.set(bill.id, [t]);
			continue;
		}
		for (const p of partsOf(t)) if (p.amount_cents < 0) entries.push({ txId: t.id, side: side(t.account_id), month: monthOf(t.posted_on), on: t.posted_on, cents: -p.amount_cents, billId: null, due: null, category: p.category.trim() });
	}
	for (const b of claiming) {
		const list = byBill.get(b.id);
		if (!list) continue;
		const dueOf = matchPayments(b, list);
		const mine = new Map<string, { cents: number; on: string }>();
		for (const t of list) {
			const due = dueOf.get(t.id) ?? null;
			if (due) mine.set(due, { cents: -t.amount_cents, on: t.posted_on });
			entries.push({ txId: t.id, side: side(b.account_id), month: monthOf(due ?? t.posted_on), on: t.posted_on, cents: -t.amount_cents, billId: b.id, due, category: t.category === 'Split' ? '' : t.category.trim() });
		}
		paid.set(b.id, mine);
	}
	return { entries, paid };
}

/** Everything spent on a side in a month. Each box, bar and graph adds up to this. */
export const spentIn = (ledger: Ledger, side: Area, month: string) => ledger.entries.reduce((a, e) => (e.side === side && e.month === month ? a + e.cents : a), 0);

// ---- green, orange, red -----------------------------------------------------------------------

export type Status = 'ok' | 'warn' | 'over' | 'none';
export type Reason = 'none' | 'ok' | 'close' | 'pace' | 'over';
/** Orange from 90% of the limit used. */
export const WARN_AT_PCT = 90;
/** The "on course to finish over" rule waits until day 8, so one early shop isn't called a blow-out. */
export const PACE_FROM_DAY = 8;
/** ... and needs the month to be heading more than 5% over. */
export const PACE_OVER_PCT = 5;

/**
 * How spending is going against a limit.
 *  - No limit: no colour.
 *  - More spent than the limit: red.
 *  - A finished month, or a fixed cost (a bill, a now-and-then cost): otherwise green.
 *  - 90% or more used: orange ("close").
 *  - From day 8, on course to finish more than 5% over at the rate so far: orange ("pace"). An estimate.
 */
export function statusOf(i: { spent: number; limit: number; fixed?: boolean; clock: { day: number; days: number; finished: boolean } }): { status: Status; reason: Reason; projected: number | null } {
	if (i.limit <= 0) return { status: 'none', reason: 'none', projected: null };
	if (i.spent > i.limit) return { status: 'over', reason: 'over', projected: null };
	if (i.clock.finished || i.fixed) return { status: 'ok', reason: 'ok', projected: null };
	if (i.spent * 100 >= i.limit * WARN_AT_PCT) return { status: 'warn', reason: 'close', projected: null };
	if (i.clock.day >= PACE_FROM_DAY) {
		const projected = Math.round((i.spent / i.clock.day) * i.clock.days);
		if (projected * 100 > i.limit * (100 + PACE_OVER_PCT)) return { status: 'warn', reason: 'pace', projected };
	}
	return { status: 'ok', reason: 'ok', projected: null };
}

// ---- the three boxes ---------------------------------------------------------------------------

export type BoxId = 'bills' | 'everyday' | 'later';
export const BOX_TITLES: Record<BoxId, string> = { bills: 'Bills', everyday: 'Everyday', later: 'Now and then' };

export interface DueItem {
	due: string;
	paid: { cents: number; on: string } | null;
	/** Its date passed more than BILL_LATE_DAYS ago with no payment found. */
	late: boolean;
}
export interface Row {
	key: string;
	label: string;
	kind: 'bill' | 'category' | 'unbudgeted' | 'tosort';
	spent: number;
	limit: number;
	status: Status;
	reason: Reason;
	/** Where an everyday row is heading at the rate so far (only when that made it orange). */
	projected: number | null;
	billId?: string;
	/** A bill: each time it falls due this month. */
	dues?: DueItem[];
	/** A bill: payments this month that fitted no due date. */
	extras?: { on: string; cents: number }[];
	/** A bill with no due date: its limit is its usual month's worth. */
	undated?: boolean;
	/** A category: later costs that fall due this month and raise its limit. */
	lumps?: { item: string; cents: number; due: string }[];
	/** A category with sub-categories: each one's own share of the row (batch X-2). */
	children?: SubRow[];
}
/** One sub-category inside its parent's row, or the parent's own part of it (`self`). */
export interface SubRow {
	key: string;
	label: string;
	spent: number;
	limit: number;
	status: Status;
	reason: Reason;
	projected: number | null;
	self?: boolean;
}

/**
 * Sub-categories (batch X-2): which category sits under which, one level deep. Keys are category
 * names in lower case, as everywhere else here ("Groceries" and "groceries" are one category).
 */
export interface CatTree {
	/** A sub-category → the category it sits under. */
	parentOf: Map<string, string>;
	/** A category you have nested or nested under → its name as you wrote it. */
	nameOf: Map<string, string>;
}
export const NO_TREE: CatTree = { parentOf: new Map(), nameOf: new Map() };

/**
 * The tree from the saved rows. A row only counts as a sub-category when the row it points at is
 * itself at the top, so the sums can never go round in a circle or more than one level down.
 */
export function categoryTree(rows: { id: string; name: string; parent_id: string | null }[]): CatTree {
	const byId = new Map(rows.map((r) => [r.id, r]));
	const tree: CatTree = { parentOf: new Map(), nameOf: new Map() };
	for (const r of rows) {
		const name = r.name.trim();
		if (!name) continue;
		tree.nameOf.set(name.toLowerCase(), name);
		const parent = r.parent_id ? byId.get(r.parent_id) : undefined;
		if (parent && !parent.parent_id && parent.id !== r.id && parent.name.trim() && parent.name.trim().toLowerCase() !== name.toLowerCase()) tree.parentOf.set(name.toLowerCase(), parent.name.trim().toLowerCase());
	}
	return tree;
}
export interface Box {
	id: BoxId;
	title: string;
	spent: number;
	limit: number;
	status: Status;
	reason: Reason;
	projected: number | null;
	rows: Row[];
	/** Rows over their own limit, close to it, and heading over it. */
	over: number;
	close: number;
	pace: number;
}
export type SideReason = 'nobudget' | 'ok' | 'over' | 'box-over' | 'box-close' | 'box-pace';
export interface SideMonth {
	side: Area;
	clock: Clock;
	spent: number;
	limit: number;
	status: Status;
	reason: SideReason;
	/** The box the words point at ("Over in Everyday"). */
	where: BoxId | null;
	boxes: Box[];
}

const isFrequent = (f: LineFrequency) => f === 'weekly' || f === 'fortnightly' || f === 'monthly';
/** Lines with no category are budgeted under "Other", as the budget screens do. */
const lineKey = (category: string) => (category.trim() || 'Other').toLowerCase();

/**
 * What's left of a budget line once the bills linked to it are taken off (never below zero), so
 * a cost in both lists is counted once: a $120 Subscriptions line with $37 of bills linked keeps $83.
 */
export function lineRemainder(line: MonthLine, bills: MonthBill[]): number {
	if (line.frequency === 'once') return line.amount_cents;
	const f = line.frequency;
	const linked = bills.filter((b) => b.active && b.budget_line_id === line.id).reduce((a, b) => a + amountAt(b.amount_cents, b.frequency, f), 0);
	return Math.max(0, line.amount_cents - linked);
}

/** The dates a later cost (quarterly, yearly or one-off line) falls due between two days. */
export function lineDueDates(line: MonthLine, from: string, to: string): string[] {
	if (!line.next_due || isFrequent(line.frequency)) return [];
	if (line.frequency === 'once') return line.next_due >= from && line.next_due <= to ? [line.next_due] : [];
	return occurrencesIn(line.next_due, line.frequency, from, to);
}

/** One side's month: the big two numbers, the three boxes and what is in them. */
export function sideMonth(i: { side: Area; month: string; today: string; accounts: MonthAccount[]; bills: MonthBill[]; lines: MonthLine[]; ledger: Ledger; tree?: CatTree }): SideMonth {
	const clock = clockFor(i.month, i.today);
	const { side: sideOfAccount } = accountsLookup(i.accounts);
	const mine = i.ledger.entries.filter((e) => e.side === i.side && e.month === i.month);
	const rows: Record<BoxId, Row[]> = { bills: [], everyday: [], later: [] };

	// Bills: what falls due this month against the payments found for them.
	for (const b of i.bills) {
		if (!b.active || sideOfAccount(b.account_id) !== i.side) continue;
		const paid = i.ledger.paid.get(b.id);
		// A date from before the bill was added counts only if its payment was found.
		const dues: DueItem[] = (b.next_due ? occurrencesIn(b.next_due, b.frequency, clock.from, clock.to) : [])
			.filter((d) => paid?.has(d) || !b.created_on || d >= b.created_on)
			.map((due) => ({ due, paid: paid?.get(due) ?? null, late: !paid?.has(due) && daysBetween(due, i.today) > BILL_LATE_DAYS }));
		const entries = mine.filter((e) => e.billId === b.id);
		const spent = entries.reduce((a, e) => a + e.cents, 0);
		const undated = !b.next_due;
		const limit = undated ? (isFrequent(b.frequency) ? perPeriod(b.amount_cents, b.frequency, 'monthly') : 0) : dues.length * b.amount_cents;
		if (!limit && !spent) continue;
		rows[isFrequent(b.frequency) ? 'bills' : 'later'].push({
			key: `bill:${b.id}`,
			label: b.name,
			kind: 'bill',
			billId: b.id,
			spent,
			limit,
			...statusOf({ spent, limit, fixed: true, clock }),
			dues,
			extras: entries.filter((e) => !e.due).map((e) => ({ on: e.on, cents: e.cents })),
			undated
		});
	}

	// Categories: a category lives in one box. Everyday if any of its lines is weekly to monthly;
	// otherwise Now and then. A later cost of an everyday category raises its limit in its month.
	// A sub-category is added into the category it sits under, and listed inside that row.
	const tree = i.tree ?? NO_TREE;
	const topOf = (key: string) => tree.parentOf.get(key) ?? key;
	const own = new Map<string, { label: string; lines: MonthLine[] }>();
	for (const l of i.lines) {
		if (l.area !== i.side || l.flow !== 'expense') continue;
		const g = own.get(lineKey(l.category));
		if (g) g.lines.push(l);
		else own.set(lineKey(l.category), { label: l.category.trim() || 'Other', lines: [l] });
	}
	const loose = mine.filter((e) => !e.billId);
	const spentUnder = new Map<string, number>();
	for (const e of loose) spentUnder.set(e.category.toLowerCase(), (spentUnder.get(e.category.toLowerCase()) ?? 0) + e.cents);
	const names = new Map<string, Map<string, number>>();
	for (const e of loose) if (e.category) addSpelling(names, e.category, e.cents);
	const labelOf = (key: string) => tree.nameOf.get(key) ?? own.get(key)?.label ?? bestSpelling(names.get(key) ?? new Map([[key, 0]]));
	/** One set of lines against this month: the limit, and any later costs that fall due in it. */
	const limitOf = (lines: MonthLine[]) => {
		let limit = 0;
		const lumps: NonNullable<Row['lumps']> = [];
		for (const l of lines) {
			const left = lineRemainder(l, i.bills);
			if (isFrequent(l.frequency)) limit += perPeriod(left, l.frequency as Frequency, 'monthly');
			else
				for (const due of lineDueDates(l, clock.from, clock.to)) {
					if (!left) continue;
					lumps.push({ item: l.item, cents: left, due });
					limit += left;
				}
		}
		return { limit, lumps };
	};
	// Which names make up each row: the category itself and whatever sits under it.
	const members = new Map<string, string[]>();
	for (const key of new Set([...own.keys(), ...spentUnder.keys()])) {
		if (!key) continue; // not sorted yet: its own row, below
		const list = members.get(topOf(key));
		if (list) list.push(key);
		else members.set(topOf(key), [key]);
	}
	for (const [top, keys] of members) {
		const lines = keys.flatMap((k) => own.get(k)?.lines ?? []);
		const spent = keys.reduce((a, k) => a + (spentUnder.get(k) ?? 0), 0);
		const everyday = lines.some((l) => isFrequent(l.frequency));
		const { limit, lumps } = limitOf(lines);
		if (!limit && !spent) continue;
		// What is inside, when there is more to say than the row itself.
		let children: SubRow[] | undefined;
		if (keys.some((k) => k !== top)) {
			children = keys
				.map((k): SubRow => {
					const ownLines = own.get(k)?.lines ?? [];
					const part = limitOf(ownLines).limit;
					const partSpent = spentUnder.get(k) ?? 0;
					return { key: `cat:${k}`, label: k === top ? `${labelOf(k)} itself` : labelOf(k), spent: partSpent, limit: part, ...statusOf({ spent: partSpent, limit: part, fixed: !ownLines.some((l) => isFrequent(l.frequency)), clock }), ...(k === top ? { self: true } : {}) };
				})
				.filter((c) => c.limit || c.spent)
				.sort((a, b) => Number(!!b.self) - Number(!!a.self) || b.limit - a.limit || b.spent - a.spent || a.label.localeCompare(b.label));
		}
		// Nothing hidden: spending with no limit still shows, in Everyday, with no colour of its own.
		if (!lines.length) rows.everyday.push({ key: `cat:${top}`, label: labelOf(top), kind: 'unbudgeted', spent, limit: 0, status: 'none', reason: 'none', projected: null, ...(children ? { children } : {}) });
		else rows[everyday ? 'everyday' : 'later'].push({ key: `cat:${top}`, label: labelOf(top), kind: 'category', spent, limit, ...statusOf({ spent, limit, fixed: !everyday, clock }), lumps, ...(children ? { children } : {}) });
	}
	const unsorted = spentUnder.get('') ?? 0;
	if (unsorted) rows.everyday.push({ key: 'tosort', label: 'To sort', kind: 'tosort', spent: unsorted, limit: 0, status: 'none', reason: 'none', projected: null });

	const firstDue = (r: Row) => r.dues?.[0]?.due ?? r.lumps?.[0]?.due ?? '9999';
	const order: Record<Row['kind'], number> = { bill: 0, category: 1, unbudgeted: 2, tosort: 3 };
	const boxes = (['bills', 'everyday', 'later'] as const).map((id): Box => {
		const list = rows[id].sort((a, b) => order[a.kind] - order[b.kind] || (a.kind === 'bill' ? firstDue(a).localeCompare(firstDue(b)) : a.kind === 'category' ? b.limit - a.limit : b.spent - a.spent) || a.label.localeCompare(b.label));
		const spent = list.reduce((a, r) => a + r.spent, 0);
		const limit = list.reduce((a, r) => a + r.limit, 0);
		return {
			id,
			title: BOX_TITLES[id],
			spent,
			limit,
			...statusOf({ spent, limit, fixed: id !== 'everyday', clock }),
			rows: list,
			over: list.filter((r) => r.status === 'over').length,
			close: list.filter((r) => r.reason === 'close').length,
			pace: list.filter((r) => r.reason === 'pace').length
		};
	});

	// The side: red when its total is over. Orange when a box is over, close or heading over while
	// the total is still under. A category over inside a box that's still under is only a flag on
	// that box. A finished month is only ever green or red.
	const spent = boxes.reduce((a, b) => a + b.spent, 0);
	const limit = boxes.reduce((a, b) => a + b.limit, 0);
	const bad = boxes.find((b) => b.status === 'over') ?? boxes.find((b) => b.status === 'warn') ?? null;
	const state: Pick<SideMonth, 'status' | 'reason' | 'where'> =
		limit <= 0
			? { status: 'none', reason: 'nobudget', where: null }
			: spent > limit
				? { status: 'over', reason: 'over', where: null }
				: bad && !clock.finished
					? { status: 'warn', reason: bad.status === 'over' ? 'box-over' : bad.reason === 'pace' ? 'box-pace' : 'box-close', where: bad.id }
					: { status: 'ok', reason: 'ok', where: bad?.status === 'over' ? bad.id : null };
	return { side: i.side, clock, spent, limit, ...state, boxes };
}

// ---- in words (colour is never the only signal) -------------------------------------------------

const n = (count: number, one: string, many = `${one}s`) => `${count} ${count === 1 ? one : many}`;
/** How an amount is written: with cents (the default), or in whole dollars on the dashboard. */
export type Fmt = (cents: number) => string;
const STATUS_WORD: Record<Status, string> = { ok: 'On track', warn: 'Heading over', over: 'Over', none: 'No limit' };
/** The short word beside each colour's icon. */
export const statusWord = (r: { status: Status; reason: Reason | SideReason }) => (r.reason === 'close' || r.reason === 'box-close' ? 'Close' : STATUS_WORD[r.status]);

/** One row in words: "Over by $82.00", "$45.00 left", "Paid Thu 3 Dec", "Due Mon 28 Dec". */
export function rowWords(r: Row, year: number, fmt: Fmt = formatMoney): string {
	const day = (d: string) => shortDate(d, year);
	if (r.kind === 'tosort') return 'Not sorted yet';
	if (r.kind === 'unbudgeted') return 'Not in your budget';
	if (r.kind === 'bill') {
		const dues = r.dues ?? [];
		const paid = dues.filter((d) => d.paid);
		const next = dues.find((d) => !d.paid);
		// With no due date every payment is "outside its dates", so that is only said for a dated bill.
		const extra = !r.undated && r.extras?.length ? n(r.extras.length, 'payment') + ' outside its dates' : '';
		const bits: string[] = [];
		if (r.undated) bits.push(r.spent ? 'Paid this month · no due date set' : 'No due date set');
		else if (dues.length === 1) bits.push(dues[0].paid ? `Paid ${day(dues[0].paid.on)}` : dues[0].late ? `Not seen yet (was due ${day(dues[0].due)})` : `Due ${day(dues[0].due)}`);
		else if (dues.length > 1) bits.push(`${paid.length} of ${dues.length} paid${next ? (next.late ? ` · not seen yet (was due ${day(next.due)})` : ` · next due ${day(next.due)}`) : ''}`);
		else if (!extra) bits.push('Not due this month');
		if (extra) bits.push(extra);
		if (r.status === 'over') bits.push(`${fmt(r.spent - r.limit)} more than you entered`);
		return bits.join(' · ');
	}
	const overInside = r.reason === 'over' ? 0 : (r.children ?? []).filter((c) => !c.self && c.status === 'over').length;
	const lump = (r.lumps?.length ? ` · includes ${r.lumps.map((l) => `${l.item} (${fmt(l.cents)}, due ${day(l.due)})`).join(', ')}` : '') + (overInside ? ` · ${overInside} over inside` : '');
	if (r.reason === 'over') return `Over by ${fmt(r.spent - r.limit)}${lump}`;
	if (r.reason === 'close') return (r.spent === r.limit ? 'At the limit' : `${fmt(r.limit - r.spent)} left · close to the limit`) + lump;
	if (r.reason === 'pace') return `${fmt(r.limit - r.spent)} left · heading for about ${fmt(r.projected ?? 0)} at this rate (estimate)${lump}`;
	if (r.reason === 'ok') return `${fmt(r.limit - r.spent)} left${lump}`;
	return 'Nothing planned this month';
}

/** What a closed box flags about its rows: "1 over · 1 heading over" ('' when nothing to flag). */
export const boxFlag = (b: Box) => [b.over ? `${b.over} over` : '', b.close ? `${b.close} close to the limit` : '', b.pace ? `${b.pace} heading over` : ''].filter(Boolean).join(' · ');

/** One box's total in words. */
export function boxWords(b: Box, fmt: Fmt = formatMoney): string {
	if (!b.limit) return b.spent ? 'No limit this month' : b.id === 'later' ? 'Nothing due this month' : 'Nothing here yet';
	if (b.reason === 'over') return `Over by ${fmt(b.spent - b.limit)}`;
	if (b.reason === 'close') return b.spent === b.limit ? 'At the limit' : `${fmt(b.limit - b.spent)} left · close to the limit`;
	if (b.reason === 'pace') return `${fmt(b.limit - b.spent)} left · heading for about ${fmt(b.projected ?? 0)} at this rate (estimate)`;
	return `${fmt(b.limit - b.spent)} left`;
}

/** A side's state in words: "On track", "Over in Everyday", "Over by $40.00". */
export function sideWords(s: SideMonth, fmt: Fmt = formatMoney): string {
	const where = s.where ? BOX_TITLES[s.where] : '';
	switch (s.reason) {
		case 'nobudget':
			return 'No budget on this side yet';
		case 'over':
			return `Over by ${fmt(s.spent - s.limit)}`;
		case 'box-over':
			return `Over in ${where}`;
		case 'box-close':
			return `Close to the limit in ${where}`;
		case 'box-pace':
			return `Heading over in ${where}`;
		default:
			return s.clock.finished ? (where ? `Finished under · ${where} went over` : 'Finished under') : 'On track';
	}
}

// ---- ways to look at the month ---------------------------------------------------------------

/** Over or under: every row with a limit, the ones that need a look first. */
export function overUnderRows(s: SideMonth): Row[] {
	const rank: Record<Status, number> = { over: 0, warn: 1, ok: 2, none: 3 };
	return s.boxes
		.flatMap((b) => b.rows)
		.filter((r) => r.limit > 0)
		.sort((a, b) => rank[a.status] - rank[b.status] || b.spent / b.limit - a.spent / a.limit || a.label.localeCompare(b.label));
}

/**
 * One name for a category that has been typed more than one way ("Groceries", "groceries"): the
 * spelling that starts with a capital, then the one carrying the most money, then alphabetical.
 * So the name never depends on the order the rows happen to load in.
 */
export function bestSpelling(spellings: Map<string, number>): string {
	const capital = (s: string) => Number(/^\p{Lu}/u.test(s));
	return [...spellings].sort((a, b) => capital(b[0]) - capital(a[0]) || b[1] - a[1] || a[0].localeCompare(b[0]))[0]?.[0] ?? '';
}
/** Adds an amount under one spelling of a name (see bestSpelling). */
function addSpelling(into: Map<string, Map<string, number>>, name: string, cents: number) {
	const key = name.toLowerCase();
	const m = into.get(key) ?? new Map<string, number>();
	m.set(name, (m.get(name) ?? 0) + cents);
	into.set(key, m);
}

/**
 * Where it went: everything spent on a side in a month, bills included, biggest first. A payment
 * counts under its category; a bill payment with no category counts under the bill's name. The
 * top few, then "Everything else". Adds up to the side's spent figure.
 */
export function shareRows(i: { side: Area; month: string; ledger: Ledger; bills: { id: string; name: string }[]; top?: number; tree?: CatTree }): { rows: { label: string; cents: number; rest?: number }[]; total: number } {
	const billName = new Map(i.bills.map((b) => [b.id, b.name]));
	const tree = i.tree ?? NO_TREE;
	// A sub-category's spending is part of its parent's slice.
	const under = (category: string) => {
		const parent = tree.parentOf.get(category.toLowerCase());
		return parent ? (tree.nameOf.get(parent) ?? parent) : category;
	};
	const spellings = new Map<string, Map<string, number>>();
	for (const e of i.ledger.entries) {
		if (e.side !== i.side || e.month !== i.month) continue;
		addSpelling(spellings, e.category ? under(e.category) : e.billId ? (billName.get(e.billId) ?? 'Bills') : 'To sort', e.cents);
	}
	const all = [...spellings.values()].map((m) => ({ label: bestSpelling(m), cents: [...m.values()].reduce((a, c) => a + c, 0) })).sort((a, b) => b.cents - a.cents || a.label.localeCompare(b.label));
	const top = i.top ?? 6;
	const rest = all.slice(top);
	const restCents = rest.reduce((a, r) => a + r.cents, 0);
	return { rows: [...all.slice(0, top), ...(rest.length ? [{ label: `Everything else (${rest.length})`, cents: restCents, rest: rest.length }] : [])], total: all.reduce((a, r) => a + r.cents, 0) };
}

/**
 * Pace: everyday spending day by day against an even pace to the everyday limit. Bills and
 * now-and-then costs are left out, so rent day doesn't look like a blow-out. Days still to come
 * have no spent figure. The last spent figure is the Everyday box's total.
 */
export function paceSeries(s: SideMonth, ledger: Ledger, tree: CatTree = NO_TREE): { limit: number; points: { day: number; spent: number | null; even: number }[] } {
	const later = new Set(s.boxes.find((b) => b.id === 'later')?.rows.filter((r) => r.kind === 'category').map((r) => r.key.slice(4)) ?? []);
	const topOf = (key: string) => tree.parentOf.get(key) ?? key;
	const limit = s.boxes.find((b) => b.id === 'everyday')?.limit ?? 0;
	const perDay = new Array<number>(s.clock.days + 1).fill(0);
	for (const e of ledger.entries) {
		if (e.side !== s.side || e.month !== s.clock.month || e.billId || later.has(topOf(e.category.toLowerCase()))) continue;
		perDay[Number(e.on.slice(8))] += e.cents;
	}
	let run = 0;
	return {
		limit,
		points: Array.from({ length: s.clock.days }, (_, k) => {
			const day = k + 1;
			run += perDay[day];
			return { day, spent: day <= s.clock.day ? run : null, even: Math.round((limit * day) / s.clock.days) };
		})
	};
}

// ---- money in --------------------------------------------------------------------------------

export interface MoneyIn {
	/** Money that landed in this side's accounts (transfers between your own accounts left out). */
	landed: number;
	payments: number;
	byType: { type: IncomeType | 'untagged'; cents: number; payments: number }[];
	/** Moved in from your other side ("from your business"), only where both halves were found. */
	fromOtherSide: number;
	/** Moved out to your other side ("paid yourself"): not a cost. */
	toOtherSide: number;
	total: number;
}

/**
 * Money in for one side in one month: real money that has landed, never a guess. A move from a
 * business account to a personal one counts as money in for Personal and as "paid yourself" for
 * the business, and never as a cost. The app only knows that where it found both halves of the move.
 */
export function moneyIn(i: { side: Area; month: string; accounts: MonthAccount[]; txs: MonthTx[] }): MoneyIn {
	const b = monthBounds(i.month);
	return moneyInBetween({ side: i.side, from: b.from, to: b.to, accounts: i.accounts, txs: i.txs });
}

/** The same, between two days (both included). */
export function moneyInBetween(i: { side: Area; from: string; to: string; accounts: MonthAccount[]; txs: MonthTx[] }): MoneyIn {
	const { side, inDollars } = accountsLookup(i.accounts);
	const byId = new Map(i.txs.map((t) => [t.id, t]));
	const types = new Map<IncomeType | 'untagged', { cents: number; payments: number }>();
	const out: MoneyIn = { landed: 0, payments: 0, byType: [], fromOtherSide: 0, toOtherSide: 0, total: 0 };
	for (const t of i.txs) {
		if (t.posted_on < i.from || t.posted_on > i.to || side(t.account_id) !== i.side || !inDollars(t.account_id)) continue;
		if (t.kind === 'transfer') {
			const other = t.transfer_pair ? byId.get(t.transfer_pair) : undefined;
			if (!other || side(other.account_id) === i.side) continue;
			if (t.amount_cents > 0) out.fromOtherSide += t.amount_cents;
			else out.toOtherSide -= t.amount_cents;
		} else if (t.amount_cents > 0) {
			out.landed += t.amount_cents;
			out.payments++;
			const k = t.income_type ?? 'untagged';
			const sum = types.get(k) ?? { cents: 0, payments: 0 };
			types.set(k, { cents: sum.cents + t.amount_cents, payments: sum.payments + 1 });
		}
	}
	out.byType = [...types].map(([type, v]) => ({ type, ...v })).sort((a, b) => b.cents - a.cents);
	out.total = out.landed + out.fromOtherSide;
	return out;
}

/**
 * "A usual month brings in about $X": the average money in over the full months before this one
 * (up to three) that the app has this side's transactions for. An estimate; null with none.
 */
export function usualMonthIn(i: { side: Area; month: string; accounts: MonthAccount[]; txs: MonthTx[]; thisMonth?: string }): { cents: number; months: string[] } | null {
	const months = fullMonthsBefore(i);
	if (!months.length) return null;
	return { cents: Math.round(months.reduce((a, m) => a + moneyIn({ ...i, month: m }).total, 0) / months.length), months };
}

/**
 * The full months before `month` (up to three, oldest first) that the app holds this side's
 * transactions for: what "a usual month" is averaged over. Empty when there is no full month yet.
 * With `thisMonth` (the month today is in), a month that hasn't started yet is worked out from
 * the same months as this one: the month we're in isn't finished, so it is never averaged in
 * (batch X-2: before this, next month's "usual" counted this month's part-month as a whole one).
 */
export function fullMonthsBefore(i: { side: Area; month: string; accounts: MonthAccount[]; txs: { account_id: string; posted_on: string }[]; thisMonth?: string }): string[] {
	const { side } = accountsLookup(i.accounts);
	let earliest = '';
	for (const t of i.txs) if (side(t.account_id) === i.side && (!earliest || t.posted_on < earliest)) earliest = t.posted_on;
	if (!earliest) return [];
	const before = i.thisMonth && i.month > i.thisMonth ? i.thisMonth : i.month;
	return [3, 2, 1].map((k) => shiftMonth(before, -k)).filter((m) => earliest < monthBounds(m).from);
}

/** In and out for each of the last `months` months (oldest first). Out is the side's spent figure for that month. */
export function monthlyInOut(i: { side: Area; month: string; months?: number; accounts: MonthAccount[]; txs: MonthTx[]; ledger: Ledger }): { month: string; inCents: number; outCents: number }[] {
	const count = i.months ?? 6;
	return Array.from({ length: count }, (_, k) => {
		const month = shiftMonth(i.month, k - (count - 1));
		return { month, inCents: moneyIn({ ...i, month }).total, outCents: spentIn(i.ledger, i.side, month) };
	});
}

/**
 * In and out for each of the last `weeks` weeks, Monday to Sunday (oldest first; the last one is
 * the week `today` is in). The same rules as the months, except that a week has no "month it was
 * due": money out counts on the day it was paid.
 */
export function weeklyInOutSide(i: { side: Area; today: string; weeks?: number; accounts: MonthAccount[]; txs: MonthTx[]; ledger: Ledger }): { from: string; inCents: number; outCents: number }[] {
	const count = i.weeks ?? 8;
	const thisWeek = weekStart(i.today);
	return Array.from({ length: count }, (_, k) => {
		const from = addDays(thisWeek, -7 * (count - 1 - k));
		const to = addDays(from, 6);
		return {
			from,
			inCents: moneyInBetween({ side: i.side, from, to, accounts: i.accounts, txs: i.txs }).total,
			outCents: i.ledger.entries.reduce((a, e) => (e.side === i.side && e.on >= from && e.on <= to ? a + e.cents : a), 0)
		};
	});
}

// ---- coming up ----------------------------------------------------------------------------------

export interface Upcoming {
	on: string;
	label: string;
	/** No amount for a payday: the app doesn't guess one. */
	cents: number | null;
	kind: 'bill' | 'cost' | 'payday';
	side: Area | null;
}

/** The next `days` days: bills not yet paid, dated later costs, and the next payday. Soonest first. */
export function comingUp(i: { today: string; days?: number; accounts: MonthAccount[]; bills: MonthBill[]; lines: MonthLine[]; ledger: Ledger; payday: string | null }): Upcoming[] {
	const to = addDays(i.today, i.days ?? 14);
	const { side } = accountsLookup(i.accounts);
	const out: Upcoming[] = [];
	for (const b of i.bills) {
		if (!b.active || !b.next_due) continue;
		for (const on of occurrencesIn(b.next_due, b.frequency, i.today, to)) if (!i.ledger.paid.get(b.id)?.has(on)) out.push({ on, label: b.name, cents: b.amount_cents, kind: 'bill', side: side(b.account_id) });
	}
	for (const l of i.lines) {
		if (l.flow !== 'expense') continue;
		const left = lineRemainder(l, i.bills);
		if (left) for (const on of lineDueDates(l, i.today, to)) out.push({ on, label: l.item, cents: left, kind: 'cost', side: l.area });
	}
	if (i.payday && i.payday >= i.today && i.payday <= to) out.push({ on: i.payday, label: 'Payday', cents: null, kind: 'payday', side: null });
	const rank = { payday: 0, bill: 1, cost: 2 };
	return out.sort((a, b) => a.on.localeCompare(b.on) || rank[a.kind] - rank[b.kind] || a.label.localeCompare(b.label));
}

// ---- cash ---------------------------------------------------------------------------------------

/**
 * What should be in your hand: the last count, plus and minus the cash rows since then.
 *  - Dated after the day you counted: taken, in or out.
 *  - Dated that same day: only money OUT typed in after the count is taken off. Money IN dated
 *    that day is taken as already in your hand when you counted. (For cash out of an ATM the
 *    bank gives a day, not a time, and the usual order is: take it out, count that evening,
 *    press the button when the bank's row arrives. Adding it then would count it twice.)
 *  - Dated before that day, or typed in before the count: already gone from your hand, or in it.
 * So on the day of a count the app only ever takes cash off, never adds it. When that guess is
 * wrong, the next count finds MORE than expected (only a message), never a shortfall that could
 * be recorded as spending that didn't happen. Without the times, only rows dated after the
 * count day are taken.
 */
export function cashExpected(i: {
	accountId: string;
	countedCents: number | null;
	countedOn: string | null;
	/** When the count was typed in (a full timestamp). */
	countedAt?: string | null;
	txs: { account_id: string; posted_on: string; amount_cents: number; created_at?: string | null }[];
}): { counted: number; countedOn: string; since: number; expected: number } | null {
	if (i.countedCents === null || !i.countedOn) return null;
	const on = i.countedOn;
	const at = i.countedAt ? Date.parse(i.countedAt) : NaN;
	const after = (t: { posted_on: string; amount_cents: number; created_at?: string | null }) =>
		t.posted_on > on || (t.posted_on === on && t.amount_cents < 0 && !Number.isNaN(at) && !!t.created_at && Date.parse(t.created_at) > at);
	const since = i.txs.reduce((a, t) => (t.account_id === i.accountId && after(t) ? a + t.amount_cents : a), 0);
	return { counted: i.countedCents, countedOn: on, since, expected: i.countedCents + since };
}

/**
 * Bank text that reads like cash taken out ("ATM WITHDRAWAL", "CASH OUT", "Cash withdrawal").
 * Only ever a suggestion with a button. The plain word "withdrawal" is not enough by itself: some
 * banks write it on ordinary online payments and transfers ("WITHDRAWAL ONLINE … PYMT"), so it
 * only counts with "cash" somewhere in the same text.
 */
export const looksLikeCashOut = (description: string) =>
	/\b(atm|cash ?out|wdl)\b/i.test(description) || (/\bwithdrawals?\b/i.test(description) && /\bcash\b/i.test(description));

/** How far back a withdrawal is still offered as "cash for my wallet", and how many at a time. */
export const CASH_OUT_DAYS = 60;
export const CASH_OUT_MAX = 5;
/** What "Not cash" remembers, so that withdrawal isn't offered again. */
export const notCashKey = (txId: string) => `notcash:${txId}`;

/**
 * The mark the app writes on a cash record made by "This was cash for my wallet": a short piece
 * of the bank row's own id. It keeps two same-day, same-amount withdrawals apart.
 */
export const cashRef = (txId: string) => `ref ${txId.slice(0, 8)}`;

/**
 * This week against your allowance: money out of the account you spend from, moves between your
 * own accounts left out. Cash is kept out of it altogether (Dave, 24 Dec 2026: "let's just keep
 * the cash out of it"): cash you took out for your wallet is a move between your own accounts,
 * so it is left out like any other move, and what that cash buys comes out of Cash, not out of
 * this account. A withdrawal nobody has pressed "This was cash for my wallet" on is still an
 * ordinary payment to sort, so it counts until it is.
 */
export function allowanceWeek<T extends { account_id: string; posted_on: string; amount_cents: number; kind: string }>(i: { spendingId: string | null; weekStart: string; txs: T[] }): { spent: number } {
	if (!i.spendingId) return { spent: 0 };
	let spent = 0;
	for (const t of i.txs) if (t.account_id === i.spendingId && t.posted_on >= i.weekStart && t.amount_cents < 0 && t.kind !== 'transfer') spent -= t.amount_cents;
	return { spent };
}

/**
 * Money out that reads like cash taken out, offered as "This was cash for my wallet". Only ever
 * a suggestion with two buttons (that, or "Not cash"); the bank's text is only compared as text.
 *  - Not sorted yet: any from the last 60 days.
 *  - Already filed under a category (by you, or by one of your rules as it arrived): only from
 *    the day you added your first cash account. From then on what the cash bought is recorded
 *    too, so a withdrawal left as spending would be counted twice.
 * Never offered: moves between your own accounts, cash records themselves, splits (you divided
 * those yourself), money in another currency, and any you answered "Not cash". Newest first.
 */
export function cashOutOffers<T extends { id: string; account_id: string; posted_on: string; amount_cents: number; description: string; category: string; kind: string }>(i: {
	today: string;
	/** The day the first cash account was added. Null: there is no cash account, so nothing is offered. */
	cashSince: string | null;
	cashAccountIds: string[];
	txs: T[];
	inDollars: (accountId: string) => boolean;
	hidden?: string[];
	max?: number;
}): T[] {
	if (!i.cashSince) return [];
	const since = i.cashSince;
	const cash = new Set(i.cashAccountIds);
	const hidden = new Set(i.hidden ?? []);
	const from = addDays(i.today, -CASH_OUT_DAYS);
	return i.txs
		.filter((t) => t.amount_cents < 0 && t.kind !== 'transfer' && t.category !== 'Split' && !cash.has(t.account_id) && i.inDollars(t.account_id))
		.filter((t) => t.posted_on >= from && (!t.category || t.posted_on >= since) && looksLikeCashOut(t.description) && !hidden.has(notCashKey(t.id)))
		.sort((a, b) => b.posted_on.localeCompare(a.posted_on) || a.description.localeCompare(b.description) || a.id.localeCompare(b.id))
		.slice(0, i.max ?? CASH_OUT_MAX);
}

// ---- the first-time check -------------------------------------------------------------------------

/** "No payment found" is only said once the app holds about two months of transactions. */
export const FIRST_TIME_HISTORY_DAYS = 62;

const words = (s: string) => s.toLowerCase().replace(/&/g, ' and ').replace(/[^a-z0-9]+/g, ' ').trim();
/** What "Not the same" and "It's paid another way" remember, so a suggestion you turned down stays away. */
export const sameKey = (lineId: string, billId: string) => `same:${lineId}:${billId}`;
export const noPayKey = (billId: string) => `nopay:${billId}`;
/** ... and "Not doubles" for a pair of category names. */
export const doubleKey = (a: string, b: string) => `double:${[a.trim().toLowerCase(), b.trim().toLowerCase()].sort().join('|')}`;

export interface FirstTime {
	/** Budget lines that look like a bill you already have: link them, so nothing is counted twice. */
	looksLikeBills: { lineId: string; item: string; lineCents: number; frequency: LineFrequency; billId: string; billName: string; billCents: number }[];
	/** Later costs with no date: until they have one they sit in no month's limit. */
	undated: { kind: 'line' | 'bill'; id: string; label: string; cents: number; frequency: LineFrequency }[];
	/** Bills the app can't match to payments. */
	unmatched: { billId: string; name: string; why: 'nowords' | 'nopayments' }[];
	count: number;
}

/**
 * Three short lists to clear so the dashboard's totals can be trusted. Suggestions only: nothing
 * is linked or changed until you press.
 */
export function firstTimeChecks(i: { today: string; accounts: MonthAccount[]; bills: MonthBill[]; lines: MonthLine[]; ledger: Ledger; historyDays: number; hidden?: string[] }): FirstTime {
	const { side } = accountsLookup(i.accounts);
	const hidden = new Set(i.hidden ?? []);
	const active = i.bills.filter((b) => b.active);
	const linkedLines = new Set(active.map((b) => b.budget_line_id).filter(Boolean));
	const looksLikeBills: FirstTime['looksLikeBills'] = [];
	for (const l of i.lines) {
		if (l.flow !== 'expense' || l.frequency === 'once' || linkedLines.has(l.id)) continue;
		const item = words(l.item);
		const f = l.frequency;
		const bill = active.find((b) => {
			if (b.budget_line_id || side(b.account_id) !== l.area || hidden.has(sameKey(l.id, b.id))) return false;
			const name = words(b.name);
			const sameName = item.length >= 3 && name.length >= 3 && (item === name || item.includes(name) || name.includes(item));
			return sameName || (b.frequency === f && b.amount_cents === l.amount_cents);
		});
		if (bill && !hidden.has(sameKey(l.id, bill.id))) looksLikeBills.push({ lineId: l.id, item: l.item, lineCents: l.amount_cents, frequency: l.frequency, billId: bill.id, billName: bill.name, billCents: bill.amount_cents });
	}
	const undated: FirstTime['undated'] = [];
	for (const l of i.lines) if (l.flow === 'expense' && !isFrequent(l.frequency) && !l.next_due && lineRemainder(l, i.bills) > 0) undated.push({ kind: 'line', id: l.id, label: l.item, cents: lineRemainder(l, i.bills), frequency: l.frequency });
	for (const b of active) if (!isFrequent(b.frequency) && !b.next_due) undated.push({ kind: 'bill', id: b.id, label: b.name, cents: b.amount_cents, frequency: b.frequency });
	const unmatched: FirstTime['unmatched'] = [];
	for (const b of active) {
		// "It's paid another way" (in cash, say): you've said the app won't see its payments.
		if (hidden.has(noPayKey(b.id))) continue;
		if (!b.match.trim()) unmatched.push({ billId: b.id, name: b.name, why: 'nowords' });
		// Words set, but not one payment in the history the app holds: only said for a bill that
		// has been in the app long enough to have come out by now.
		else if (isFrequent(b.frequency) && i.historyDays >= FIRST_TIME_HISTORY_DAYS && (!b.created_on || daysBetween(b.created_on, i.today) > BILL_LATE_UNTIL) && !i.ledger.entries.some((e) => e.billId === b.id))
			unmatched.push({ billId: b.id, name: b.name, why: 'nopayments' });
	}
	return { looksLikeBills, undated, unmatched, count: looksLikeBills.length + undated.length + unmatched.length };
}

/** Words that mean the same thing in a category name (from Dave's own list of doubles, 22 Dec 2026). */
const SAME_WORD: Record<string, string> = { misc: 'other', miscellaneous: 'other', transport: 'vehicle' };
/** Words that add nothing to a category name ("Vehicle Expenses" is "Vehicle"). */
const FILLER = new Set(['and', 'expense', 'cost']);

/**
 * Names that look like the same category twice: "Bank Fees" and "Bank/Card Fees", "Fitness" and
 * "Health & Fitness", "Other" and "Miscellaneous". Suggestions only: a merge is "Move one category
 * into another", one at a time, and you pick which name wins.
 */
export function nearDoubles(names: string[]): [string, string][] {
	const stem = (w: string) => {
		const base = w.length > 4 && w.endsWith('ies') ? `${w.slice(0, -3)}y` : w.length > 3 && w.endsWith('s') && !w.endsWith('ss') ? w.slice(0, -1) : w.length > 5 && w.endsWith('ing') ? w.slice(0, -3) : w;
		return SAME_WORD[w] ?? SAME_WORD[base] ?? base;
	};
	const list = [...new Set(names.map((s) => s.trim()).filter(Boolean))].sort((a, b) => a.localeCompare(b));
	const sets = list.map((s) => new Set(words(s).split(' ').map(stem).filter((w) => w && !FILLER.has(w))));
	const pairs: [string, string][] = [];
	for (let a = 0; a < list.length; a++) {
		for (let b = a + 1; b < list.length; b++) {
			const [small, big] = sets[a].size <= sets[b].size ? [sets[a], sets[b]] : [sets[b], sets[a]];
			if (!small.size || [...small].join('').length < 3) continue;
			// Every word of the shorter name is in the longer one, and the longer one adds at most one
			// word to a one-word name ("Hosting" and "Hosting & Domains", but not "Subscriptions" and
			// "Subscriptions AI tools", which reads as a sub-category).
			if ([...small].every((w) => big.has(w)) && (small.size > 1 || big.size <= 2)) pairs.push([list[a], list[b]]);
		}
	}
	return pairs;
}
