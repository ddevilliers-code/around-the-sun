// Money's plan page (batch X-2, Dave's plan of 23 Dec 2026): "every dollar gets a job", limits
// that follow what you really spend, and saving up for later costs. Pure functions only: no
// database, no network, so every rule has a hand-worked test (tests/x2.test.ts). Whole cents.
// Nothing here moves money: a "job" is a note about what money is for, never a transfer.
//
// The rules, as Dave approved them:
//  - Money in is real money that has landed, never a guess. Each side is planned on its own.
//  - Money moved to your other side ("paid yourself") is not a cost, but it is no longer here.
//  - The jobs: tax to put aside, the three boxes' limits, anything already spent outside the
//    plan, and savings you have marked. What is left has no job yet.
//  - Less landed than the plan needs is said plainly, with no colour.
//  - A usual month, what to put by, and what you'd want put by so far are estimates, and say so.
import { addDays, addMonths } from './recurrence.ts';
import { formatMoney, perPeriod, type Area, type Frequency, type LineFrequency } from './money.ts';
import { accountsLookup, lineDueDates, lineRemainder, monthBounds, monthLabel, occurrencesIn, NO_TREE, type BoxId, type CatTree, type Clock, type Fmt, type Ledger, type MoneyIn, type MonthAccount, type MonthBill, type MonthLine, type SideMonth } from './money-month.ts';

const isFrequent = (f: LineFrequency) => f === 'weekly' || f === 'fortnightly' || f === 'monthly';
/** Whole months from one month to another ("2026-12" to "2027-03" is 3). */
export const monthsApart = (from: string, to: string) => (Number(to.slice(0, 4)) - Number(from.slice(0, 4))) * 12 + (Number(to.slice(5, 7)) - Number(from.slice(5, 7)));
const clamp = (v: number, lo: number, hi: number) => Math.min(hi, Math.max(lo, v));

// ---- every dollar gets a job -------------------------------------------------------------------

export interface Jobs {
	/** Real money that has landed this month, plus what moved in from your other side. */
	in: number;
	/** Moved to your other side ("paid yourself"). Not a cost, but no longer here to hand out. */
	movedOut: number;
	/** Tax (and super) to put aside on money that landed this month: an estimate. Null: not worked out for this month. */
	tax: number | null;
	/** Each box's limit this month: what the dashboard calls "budgeted". */
	boxes: Record<BoxId, number>;
	/** Already spent outside the plan: over a limit, or on something that has no limit. */
	outside: number;
	/** Savings and money put by that you have planned for this month. */
	setAside: number;
	/** Everything above, added up. */
	jobs: number;
	/** What has landed and has no job yet. Below zero: less has landed than the plan needs. */
	left: number;
}

/**
 * One side's month as jobs. Each row of each box counts at its limit, or at what has been spent
 * when that is more, so money that has already gone is never shown as still free.
 */
export function monthJobs(i: { moneyIn: MoneyIn; month: SideMonth; tax: number | null; setAside: number }): Jobs {
	const boxes = { bills: 0, everyday: 0, later: 0 } as Record<BoxId, number>;
	let outside = 0;
	for (const b of i.month.boxes) {
		boxes[b.id] = b.limit;
		for (const r of b.rows) outside += Math.max(0, r.spent - r.limit);
	}
	const jobs = i.moneyIn.toOtherSide + (i.tax ?? 0) + boxes.bills + boxes.everyday + boxes.later + outside + i.setAside;
	return { in: i.moneyIn.total, movedOut: i.moneyIn.toOtherSide, tax: i.tax, boxes, outside, setAside: i.setAside, jobs, left: i.moneyIn.total - jobs };
}

/** The card's first line: "$3,200.00 of the $3,760.00 that has landed has a job". Never a colour. */
export function jobsHeadline(j: Jobs, clock: Clock, fmt: Fmt = formatMoney): string {
	if (j.in <= 0) return clock.finished ? 'Nothing landed that month' : clock.day <= 0 ? 'Nothing has landed yet: this month hasn’t started' : 'Nothing has landed yet this month';
	if (j.left < 0) return clock.finished ? `The plan needed ${fmt(-j.left)} more than came in` : `The plan needs ${fmt(-j.left)} more than has landed so far`;
	if (j.left === 0) return clock.finished ? `All ${fmt(j.in)} that landed had a job` : `All ${fmt(j.in)} that has landed has a job`;
	return clock.finished ? `${fmt(j.jobs)} of the ${fmt(j.in)} that landed had a job` : `${fmt(j.jobs)} of the ${fmt(j.in)} that has landed has a job`;
}

/** The item name the app gives the "put by for later costs" line, so it can find it again. */
export const PUT_BY_ITEM = 'Put by for later costs';
/** The category those lines are filed under. */
export const SAVINGS_CATEGORY = 'Savings';

export interface AsideLine {
	id: string;
	item: string;
	cents: number;
	/** Only this month (a one-off), or part of every month. */
	once: boolean;
	/** The app's own "put by for later costs" line. */
	putBy: boolean;
}

/**
 * Savings and money set aside that you have planned for one month: budget lines marked
 * "Transfer". A weekly to monthly one counts at its month's worth; a quarterly, yearly or one-off
 * one counts only in the month it falls due. These are notes: nothing is moved.
 */
export function setAsideLines(lines: MonthLine[], side: Area, month: string): { lines: AsideLine[]; total: number } {
	const b = monthBounds(month);
	const out: AsideLine[] = [];
	for (const l of lines) {
		if (l.area !== side || l.flow !== 'transfer' || l.amount_cents <= 0) continue;
		const putBy = l.frequency === 'once' && l.item === PUT_BY_ITEM;
		if (isFrequent(l.frequency)) out.push({ id: l.id, item: l.item, cents: perPeriod(l.amount_cents, l.frequency as Frequency, 'monthly'), once: false, putBy });
		else for (const _due of lineDueDates(l, b.from, b.to)) out.push({ id: l.id, item: l.item, cents: l.amount_cents, once: l.frequency === 'once', putBy });
	}
	return { lines: out, total: out.reduce((a, l) => a + l.cents, 0) };
}

/** One-off costs you added for one month (a raised limit, or a cost by itself): listed so each can be taken back. */
export function oneOffsIn(lines: MonthLine[], side: Area, month: string): { id: string; item: string; category: string; cents: number; due: string }[] {
	const b = monthBounds(month);
	return lines
		.filter((l) => l.area === side && l.flow === 'expense' && l.frequency === 'once' && !!l.next_due && l.next_due >= b.from && l.next_due <= b.to)
		.map((l) => ({ id: l.id, item: l.item, category: l.category.trim(), cents: l.amount_cents, due: l.next_due as string }))
		.sort((x, y) => x.due.localeCompare(y.due) || x.item.localeCompare(y.item));
}

// ---- limits that follow real life ----------------------------------------------------------------

/**
 * What you usually spend under each category in a month: the average over the months given (a
 * month with nothing spent counts as nothing). Bill payments are left out, as they are in a
 * category's "spent" figure; a sub-category counts under its parent. An estimate.
 */
export function usualSpend(i: { side: Area; months: string[]; ledger: Ledger; tree?: CatTree }): Map<string, number> {
	const out = new Map<string, number>();
	if (!i.months.length) return out;
	const tree = i.tree ?? NO_TREE;
	const months = new Set(i.months);
	for (const e of i.ledger.entries) {
		if (e.side !== i.side || e.billId || !e.category || !months.has(e.month)) continue;
		const key = e.category.toLowerCase();
		const top = tree.parentOf.get(key) ?? key;
		out.set(top, (out.get(top) ?? 0) + e.cents);
	}
	for (const [k, v] of out) out.set(k, Math.round(v / i.months.length));
	return out;
}

/** A usual figure is only brought up when it is this far from the limit: 10%, and at least $10. */
export const HINT_PCT = 10;
export const HINT_MIN_CENTS = 1000;

/** What "Keep mine" remembers: this category's usual figure when you said so. */
export const usualKey = (side: Area, key: string, usualCents: number) => `usual:${side}:${key}:${usualCents}`;
/** Kept already, and the usual figure hasn't moved more than 10% since. */
export function usualKept(hidden: string[], side: Area, key: string, usualCents: number): boolean {
	const prefix = `usual:${side}:${key}:`;
	return hidden.some((h) => {
		if (!h.startsWith(prefix) || !/^\d+$/.test(h.slice(prefix.length))) return false;
		const then = Number(h.slice(prefix.length));
		return Math.abs(usualCents - then) * 100 <= then * HINT_PCT;
	});
}

export interface LimitHint {
	/** The row's key ("cat:groceries"). */
	key: string;
	label: string;
	/** What you usually spend in a month (an estimate). */
	usual: number;
	/** Your limit for an ordinary month (one-off costs this month left out). 0 = no limit. */
	limit: number;
	/** more: you usually spend more than the limit. less: less. none: it has no limit at all. */
	kind: 'more' | 'less' | 'none';
}

/**
 * Everyday categories whose limit is some way from what you really spend. Only a suggestion:
 * "Use it" or "Keep mine". Not offered for a finished month, and not again once you kept yours.
 */
export function limitHints(i: { month: SideMonth; usual: Map<string, number>; hidden?: string[] }): LimitHint[] {
	if (i.month.clock.finished) return [];
	const out: LimitHint[] = [];
	for (const r of i.month.boxes.find((b) => b.id === 'everyday')?.rows ?? []) {
		if (r.kind !== 'category' && r.kind !== 'unbudgeted') continue;
		const key = r.key.slice(4);
		const usual = i.usual.get(key) ?? 0;
		const limit = r.limit - (r.lumps ?? []).reduce((a, l) => a + l.cents, 0);
		if (usual < HINT_MIN_CENTS || usualKept(i.hidden ?? [], i.month.side, key, usual)) continue;
		if (limit <= 0) out.push({ key: r.key, label: r.label, usual, limit: 0, kind: 'none' });
		else if (Math.abs(usual - limit) >= Math.max(HINT_MIN_CENTS, (limit * HINT_PCT) / 100)) out.push({ key: r.key, label: r.label, usual, limit, kind: usual > limit ? 'more' : 'less' });
	}
	return out.sort((a, b) => Math.abs(b.usual - b.limit) - Math.abs(a.usual - a.limit) || a.label.localeCompare(b.label));
}

/** A monthly figure as a round amount at a line's own frequency ("about $520 a month" is "$120 a week"). Whole dollars. */
export function roundAt(monthlyCents: number, frequency: Frequency): number {
	const per = frequency === 'weekly' ? (monthlyCents * 12) / 52 : frequency === 'fortnightly' ? (monthlyCents * 12) / 26 : frequency === 'monthly' ? monthlyCents : frequency === 'quarterly' ? monthlyCents * 3 : monthlyCents * 12;
	return Math.max(100, Math.round(per / 100) * 100);
}

// ---- saving up for later costs ---------------------------------------------------------------------

export interface LaterCost {
	kind: 'line' | 'bill';
	id: string;
	label: string;
	cents: number;
	frequency: LineFrequency;
	/** The next date it falls due after the month being planned (null: no date yet). */
	due: string | null;
	/** How many months from the planned month to the month it falls due. */
	monthsAway: number | null;
	/** A suggested amount to put by each month until then: an estimate from the dates. */
	perMonth: number;
	/** Roughly what you'd want put by, by the end of the planned month: an estimate from the dates. */
	soFar: number;
}
export interface SavingUp {
	/** Later costs with a date, soonest first. */
	costs: LaterCost[];
	/** Later costs with no date yet: in no sum until they have one. */
	undated: LaterCost[];
	perMonth: number;
	soFar: number;
}

/**
 * Quarterly, yearly and one-off costs that fall due after the month being planned, each with a
 * suggested amount to put by a month and roughly what you'd want put by so far. Estimates from
 * the dates alone: the app doesn't track which dollar is for what.
 *  - A repeating cost is spread evenly over its own cycle, to be all there by the end of the month
 *    before it falls due: a $780 yearly cost is $65 a month, and three months before it falls due
 *    you'd want ten months' worth ($650) put by. The month it falls due is the first month of
 *    putting by for its next time round, which is why the monthly suggestion includes it then too.
 *  - A one-off cost is spread from the month you added it to the month before it falls due.
 * A cost that falls due in the planned month itself is in Now and then, not here; what shows here
 * for it is its next time round.
 * A cost added after the month being looked at wasn't known then, so looking back at a finished
 * month doesn't list it (`knownBy` is the last month a cost may have been added in to count).
 */
export function savingUp(i: { side: Area; month: string; accounts: MonthAccount[]; bills: MonthBill[]; lines: (MonthLine & { created_on?: string | null })[]; knownBy?: string }): SavingUp {
	const { side } = accountsLookup(i.accounts);
	const knownBy = i.knownBy ?? i.month;
	const known = (added?: string | null) => !added || added.slice(0, 7) <= knownBy;
	const end = monthBounds(i.month).to;
	const next = addDays(end, 1);
	const costs: LaterCost[] = [];
	const undated: LaterCost[] = [];
	const repeating = (kind: 'line' | 'bill', id: string, label: string, cents: number, frequency: 'quarterly' | 'yearly', anchor: string | null) => {
		const cycle = frequency === 'quarterly' ? 3 : 12;
		const perMonth = Math.round(cents / cycle);
		const due = anchor ? (occurrencesIn(anchor, frequency, next, addMonths(next, cycle))[0] ?? null) : null;
		if (!due) return void undated.push({ kind, id, label, cents, frequency, due: null, monthsAway: null, perMonth, soFar: 0 });
		const monthsAway = clamp(monthsApart(i.month, due.slice(0, 7)), 1, cycle);
		costs.push({ kind, id, label, cents, frequency, due, monthsAway, perMonth, soFar: clamp(Math.round((cents * (cycle - monthsAway + 1)) / cycle), 0, cents) });
	};
	for (const b of i.bills) {
		if (!b.active || isFrequent(b.frequency) || side(b.account_id) !== i.side || b.amount_cents <= 0 || !known(b.created_on)) continue;
		repeating('bill', b.id, b.name, b.amount_cents, b.frequency as 'quarterly' | 'yearly', b.next_due);
	}
	for (const l of i.lines) {
		if (l.area !== i.side || l.flow !== 'expense' || isFrequent(l.frequency) || !known(l.created_on)) continue;
		const cents = lineRemainder(l, i.bills);
		if (cents <= 0) continue;
		if (l.frequency !== 'once') {
			repeating('line', l.id, l.item, cents, l.frequency as 'quarterly' | 'yearly', l.next_due ?? null);
			continue;
		}
		// A one-off cost: gone or due now is not "later"; one with no date has nothing to spread over.
		if (!l.next_due) undated.push({ kind: 'line', id: l.id, label: l.item, cents, frequency: 'once', due: null, monthsAway: null, perMonth: 0, soFar: 0 });
		if (!l.next_due || l.next_due <= end) continue;
		const dueMonth = l.next_due.slice(0, 7);
		const before = addMonths(`${dueMonth}-01`, -1).slice(0, 7);
		const added = l.created_on ? l.created_on.slice(0, 7) : i.month;
		const start = added < before ? added : before;
		const span = Math.max(1, monthsApart(start, dueMonth));
		const done = clamp(monthsApart(start, i.month) + 1, 0, span);
		costs.push({ kind: 'line', id: l.id, label: l.item, cents, frequency: 'once', due: l.next_due, monthsAway: monthsApart(i.month, dueMonth), perMonth: Math.round(cents / span), soFar: clamp(Math.round((cents * done) / span), 0, cents) });
	}
	costs.sort((a, b) => (a.due ?? '').localeCompare(b.due ?? '') || a.label.localeCompare(b.label));
	undated.sort((a, b) => a.label.localeCompare(b.label));
	return { costs, undated, perMonth: costs.reduce((a, c) => a + c.perMonth, 0), soFar: costs.reduce((a, c) => a + c.soFar, 0) };
}

/** A later cost that falls due in the month being planned. */
export interface DueNow {
	label: string;
	cents: number;
	due: string;
}

/**
 * The later costs (quarterly, yearly, one-off) that fall due in the month being planned: the ones
 * last month's saving-up list was counting down to. They sit in the boxes at their full amount and
 * the plan counts them in full, because the app doesn't track which dollar is for what. Naming
 * them lets the plan say where money put by for them would be: in your savings.
 * A one-off cost added in the planned month itself is left out: there was no earlier month to put
 * anything by in. (A yearly or quarterly one added this month is kept: it explains a big month.)
 */
export function dueFromSavingUp(i: Parameters<typeof savingUp>[0]): DueNow[] {
	const addedIn = (id: string) => (i.lines.find((l) => l.id === id)?.created_on ?? '').slice(0, 7);
	return savingUp({ ...i, month: addMonths(`${i.month}-01`, -1).slice(0, 7), knownBy: i.month })
		.costs.filter((c) => (c.due as string).slice(0, 7) === i.month && !(c.kind === 'line' && c.frequency === 'once' && addedIn(c.id) >= i.month))
		.map((c) => ({ label: c.label, cents: c.cents, due: c.due as string }));
}

/** "Car rego ($850)" or "Car rego ($850) and Water ($210)": the costs falling due, named with their amounts. */
export function dueNowWords(due: DueNow[], fmt: Fmt = formatMoney): string {
	const named = due.map((d) => `${d.label} (${fmt(d.cents)})`);
	return named.length <= 1 ? (named[0] ?? '') : `${named.slice(0, -1).join(', ')} and ${named[named.length - 1]}`;
}

/** "March" or "March 2028": the month a later cost falls due, the year only when it isn't the planned month's. */
export function dueMonthWords(due: string, plannedMonth: string): string {
	const [name, year] = monthLabel(due.slice(0, 7)).split(' ');
	return year === plannedMonth.slice(0, 4) ? name : `${name} ${year}`;
}

/** The suggestion under the jobs: "put by $159.00 for later costs (Car rego in March, Insurance in June and 2 more)". */
export function putByWords(s: SavingUp, plannedMonth: string, fmt: Fmt = formatMoney): string {
	if (!s.costs.length || s.perMonth <= 0) return '';
	const named = s.costs.slice(0, 2).map((c) => `${c.label} in ${dueMonthWords(c.due as string, plannedMonth)}`);
	const more = s.costs.length - named.length;
	return `put by ${fmt(putByAmount(s.perMonth))} for later costs (${named.join(', ')}${more > 0 ? ` and ${more} more` : ''})`;
}

/**
 * The amount the put-by suggestion names, and the amount its button adds: the same figure, so
 * what you are offered is what you get. A round dollar ($295.83 is offered as $296); under $10
 * it is left exact, so a small one isn't rounded into something else ($2.50 stays $2.50).
 */
export const putByAmount = (perMonthCents: number) => (perMonthCents < 1000 ? perMonthCents : Math.round(perMonthCents / 100) * 100);

// ---- sub-categories ----------------------------------------------------------------------------------

/** "Subscriptions › AI tools" for a sub-category, the plain name for anything else. */
export function categoryPath(name: string, parents: Record<string, string>): string {
	const parent = parents[name.trim().toLowerCase()];
	return parent ? `${parent} › ${name}` : name;
}

/**
 * Why one category can't be put under another (null: it can). One level deep: a sub-category has
 * none of its own, and a category that has some sits under nothing.
 */
export function nestProblem(name: string, parent: string, tree: CatTree): string | null {
	const key = name.trim().toLowerCase();
	const over = parent.trim().toLowerCase();
	if (!key) return 'Pick the category to move.';
	if (key === 'split') return '“Split” is the app’s own word for a payment divided between categories.';
	if (!over) return null;
	if (over === 'split') return '“Split” is the app’s own word for a payment divided between categories.';
	if (key === over) return 'A category can’t sit under itself.';
	if (tree.parentOf.has(over)) return `“${tree.nameOf.get(over) ?? parent}” is a sub-category itself. Sub-categories go one level deep.`;
	if ([...tree.parentOf.values()].includes(key)) return `“${tree.nameOf.get(key) ?? name}” has sub-categories of its own. Move those out first.`;
	return null;
}
