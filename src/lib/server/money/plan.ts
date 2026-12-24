// Money's plan page on the server (batch X-2, Dave's plan of 23 Dec 2026). Like the dashboard's
// loader, it works the sums out here from things already loaded and sends only the results.
// Nothing here reads the database, moves money or changes anything: a "job" is a note about
// what money is for. The sums themselves are in src/lib/money-plan.ts (tests/x2.test.ts).
import { accountLabel, financialYear, type Area } from '#lib/money.ts';
import {
	accountsLookup,
	buildLedger,
	categoryTree,
	fullMonthsBefore,
	moneyIn,
	monthBounds,
	monthLabel,
	shiftMonth,
	sideMonth,
	usualMonthIn,
	type CatTree,
	type Ledger,
	type MoneyIn,
	type MonthBill,
	type MonthLine,
	type SideMonth
} from '#lib/money-month.ts';
import { dueFromSavingUp, limitHints, monthJobs, oneOffsIn, savingUp, setAsideLines, usualSpend, type Jobs } from '#lib/money-plan.ts';
import type { AccountRow, BillRow, CategoryRow, LineRow, TxRow } from './money.ts';
import type { SetAsideView } from './set-aside.ts';

/** Budget lines and bills in the shape the month sums take. */
export const monthLines = (rows: LineRow[]): (MonthLine & { created_on: string | null })[] =>
	rows.map((l) => ({ id: l.id, area: l.area, flow: l.flow, category: l.category, item: l.item, amount_cents: l.amount_cents, frequency: l.frequency, next_due: l.next_due ?? null, created_on: l.created_at ? l.created_at.slice(0, 10) : null }));
export const monthBills = (rows: BillRow[]): MonthBill[] => rows.map((b) => ({ ...b, created_on: b.created_at ? b.created_at.slice(0, 10) : null }));

/** Sub-categories for the screens: a sub-category's name in lower case → its parent's name as you wrote it. */
export function parentNames(tree: CatTree): Record<string, string> {
	return Object.fromEntries([...tree.parentOf].map(([child, parent]) => [child, tree.nameOf.get(parent) ?? parent]));
}

/**
 * Tax (and super) to put aside on money that landed in one month, for each side: the same
 * estimate as the Tax screen, added up by the month the money landed. Invoice payments are the
 * business's; a social security top-up belongs to the side its payment landed on. Null for a
 * month outside the financial year the Tax screen works out (it isn't guessed).
 */
export function taxLanded(i: { month: string; aside: Pick<SetAsideView, 'fy' | 'rows' | 'benefits'>; sideOfTx: (txId: string) => Area }): Record<Area, number | null> {
	if (financialYear(`${i.month}-01`) !== i.aside.fy) return { personal: null, business: null };
	const out = { personal: 0, business: 0 };
	for (const r of i.aside.rows) if (r.paid_on.slice(0, 7) === i.month) out.business += r.tax + r.super;
	for (const b of i.aside.benefits) if (b.on.slice(0, 7) === i.month) out[b.id ? i.sideOfTx(b.id) : 'personal'] += b.topUp;
	return out;
}

/** "Every dollar gets a job" for one side: used by the plan page and by the dashboard's "spare" line, so they always agree. */
export function sideJobs(i: { side: Area; month: string; sm: SideMonth; moneyIn: MoneyIn; lines: MonthLine[]; tax: number | null }): { jobs: Jobs; aside: ReturnType<typeof setAsideLines> } {
	const aside = setAsideLines(i.lines, i.side, i.month);
	return { jobs: monthJobs({ moneyIn: i.moneyIn, month: i.sm, tax: i.tax, setAside: aside.total }), aside };
}

export type PlanData = ReturnType<typeof buildPlan>;
export type PlanSide = PlanData['sides'][Area];

/**
 * Everything the plan page shows above the budget lines, for both sides and one month.
 * `dayOf` turns a saved time into the day the app counts it on.
 */
export function buildPlan(i: {
	today: string;
	month: string;
	first: string;
	last: string;
	thisMonth: string;
	accounts: AccountRow[];
	lineRows: LineRow[];
	billRows: BillRow[];
	txs: TxRow[];
	categories: CategoryRow[];
	aside: Pick<SetAsideView, 'fy' | 'rows' | 'benefits'>;
	hidden: string[];
	businessName: string;
	dayOf: (iso: string) => string;
	ledger?: Ledger;
}) {
	const { accounts, txs, month, today } = i;
	const look = accountsLookup(accounts);
	const tree = categoryTree(i.categories);
	const bills = monthBills(i.billRows);
	const lines = monthLines(i.lineRows);
	const ledger = i.ledger ?? buildLedger({ accounts, bills, txs });
	const txSide = new Map(txs.map((t) => [t.id, look.side(t.account_id)]));
	const tax = taxLanded({ month, aside: i.aside, sideOfTx: (id) => txSide.get(id) ?? 'personal' });
	const topOf = (category: string) => {
		const key = (category.trim() || 'Other').toLowerCase();
		return tree.parentOf.get(key) ?? key;
	};

	const sideOf = (side: Area, label: string) => {
		const sm = sideMonth({ side, month, today, accounts, bills, lines, ledger, tree });
		const inn = moneyIn({ side, month, accounts, txs });
		const { jobs, aside } = sideJobs({ side, month, sm, moneyIn: inn, lines, tax: tax[side] });
		const months = fullMonthsBefore({ side, month, accounts, txs, thisMonth: i.thisMonth });
		const usual = usualSpend({ side, months, ledger, tree });
		const saving = savingUp({ side, month, accounts, bills, lines });
		// Each category row's own budget lines, so a limit can be changed where it is shown.
		const rowLines: Record<string, { id: string; item: string; category: string; cents: number; frequency: LineRow['frequency']; next_due: string | null; linked: number }[]> = {};
		for (const l of i.lineRows) {
			if (l.area !== side || l.flow !== 'expense') continue;
			const linked = l.frequency === 'once' ? 0 : i.billRows.filter((b) => b.active && b.budget_line_id === l.id).length;
			(rowLines[`cat:${topOf(l.category)}`] ??= []).push({ id: l.id, item: l.item, category: l.category.trim(), cents: l.amount_cents, frequency: l.frequency, next_due: l.next_due ?? null, linked });
		}
		const held = accounts.filter((a) => a.job === 'savings' && look.side(a.id) === side && a.currency === 'AUD');
		const known = held.filter((a) => a.balance_cents !== null);
		return {
			side,
			label,
			month: sm,
			moneyIn: inn,
			/** "A usual month brings in about …": an estimate, or null without a full month of history. */
			usualIn: usualMonthIn({ side, month, accounts, txs, thisMonth: i.thisMonth }),
			jobs,
			aside: aside.lines,
			extras: oneOffsIn(lines, side, month),
			/** The months a usual figure is averaged over. */
			usualMonths: months,
			hints: limitHints({ month: sm, usual, hidden: i.hidden }).map((h) => {
				// "Use it" is one press only when the category has exactly one weekly-to-monthly line.
				const regular = (rowLines[h.key] ?? []).filter((l) => l.frequency === 'weekly' || l.frequency === 'fortnightly' || l.frequency === 'monthly');
				return { ...h, line: regular.length === 1 && !regular[0].linked ? { id: regular[0].id, frequency: regular[0].frequency as 'weekly' | 'fortnightly' | 'monthly', cents: regular[0].cents } : null, lines: regular.length };
			}),
			saving,
			/** Later costs that fall due this month: in the boxes at their full amount. Money put by for them would be in savings. */
			dueNow: dueFromSavingUp({ side, month, accounts, bills, lines }),
			/**
			 * What this side's savings accounts hold (dollars only), beside what you'd want put by. Null: no savings
			 * account on this side. `cents` is null while none of them has a balance: that is said in words, never shown as $0.
			 */
			savings: held.length
				? {
						cents: known.length ? known.reduce((a, acc) => a + (acc.balance_cents ?? 0), 0) : null,
						accounts: held.map((a) => ({ label: accountLabel(a), cents: a.balance_cents, from: a.balance_at ? (a.balance_from === 'bank' ? ('bank' as const) : ('typed' as const)) : null, on: a.balance_at ? i.dayOf(a.balance_at) : null }))
					}
				: null,
			rowLines
		};
	};

	return {
		month,
		monthName: monthLabel(month),
		bounds: monthBounds(month),
		isThisMonth: month === i.thisMonth,
		before: month > i.first ? shiftMonth(month, -1) : null,
		after: month < i.last ? shiftMonth(month, 1) : null,
		/** The financial year tax is worked out for ("2026" is July 2026 to June 2027). */
		taxYear: i.aside.fy,
		sides: { personal: sideOf('personal', 'Personal'), business: sideOf('business', i.businessName || 'Business') }
	};
}
