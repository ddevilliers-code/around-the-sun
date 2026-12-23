// The Money dashboard's loader (batch X-1, Dave's plan of 23 Dec 2026). It reads the same things
// the working screens do, but the sums are worked out here on the server and only the results are
// sent: no transaction list goes to the browser. Nothing here moves money; nothing here changes
// anything. Bank text is only ever compared as text.
import { redirect } from '@sveltejs/kit';
import { loadTracker } from '#lib/server/load.ts';
import * as m from '#lib/server/money/money.ts';
import * as bank from '#lib/server/money/bank.ts';
import * as inv from '#lib/server/invoices.ts';
import { buildSetAside } from '#lib/server/money/set-aside.ts';
import { expectedCash } from '#lib/server/money/dash-actions.ts';
import { taxAccountCheck } from '#lib/tax-set-aside.ts';
import { addDays, daysBetween } from '#lib/recurrence.ts';
import { DEFAULT_DAY_END, DEFAULT_TIME_ZONE, todayIn } from '#lib/days.ts';
import { COMMON_CATEGORIES, accountLabel, bankProblems, billCheck, billsDue, financialYear, formatIn, groupByShop, isAccountJob, moneyWeekSteps, nextPayday, safeToSpend, weekFrom, type Area, type Bill } from '#lib/money.ts';
import {
	accountsLookup,
	allowanceWeek,
	buildLedger,
	cashOutOffers,
	comingUp,
	firstTimeChecks,
	isMonth,
	moneyIn,
	monthBounds,
	monthLabel,
	monthOf,
	monthlyInOut,
	paceSeries,
	shareRows,
	shiftMonth,
	sideMonth,
	usualMonthIn,
	weeklyInOutSide,
	type MonthBill,
	type MonthLine
} from '#lib/money-month.ts';
import type { DashSide } from '#lib/money-dash.ts';

/** How far ahead the month stepper goes (to see what falls due). */
export const MONTHS_AHEAD = 12;
/** What the dashboard's screen parts are given. */
export type DashData = Awaited<ReturnType<typeof loadDashboard>>;

/** Everything the dashboard shows. `?m=2026-11` picks another month; anything else is this month. */
export async function loadDashboard({ locals, url }: { locals: App.Locals; url: URL }) {
	if (!locals.user) redirect(303, '/login');
	const db = locals.supabase;
	const track = loadTracker();
	await m.ensureStarter(db);
	const { data: profile } = await db.from('profiles').select('time_zone, day_ends_at, pay_cycle, pay_anchor').maybeSingle();
	const zone = profile?.time_zone ?? DEFAULT_TIME_ZONE;
	const dayEnd = profile?.day_ends_at ?? DEFAULT_DAY_END;
	/** The day (as the app counts days) a saved time fell on. */
	const dayOf = (iso: string) => todayIn(zone, new Date(iso), dayEnd);
	const today = todayIn(zone, new Date(), dayEnd);
	const from = addDays(today, -m.HISTORY_DAYS);

	const [accounts, lineRows, billRows, txs, settings, brackets, connection, hidden, business, invoices] = await Promise.all([
		m.loadAccounts(db, track),
		m.loadLines(db, track),
		m.loadBills(db, track),
		m.loadTransactions(db, from, track),
		m.loadSettings(db),
		m.loadBrackets(db, today),
		bank.getBankConnection(db),
		m.hiddenBillKeys(db),
		inv.loadProfile(db),
		inv.listInvoices(db)
	]);

	// ---- which month ----
	const thisMonth = monthOf(today);
	const first = shiftMonth(monthOf(from), 1); // the first month the app reads in full
	const last = shiftMonth(thisMonth, MONTHS_AHEAD);
	const asked = url.searchParams.get('m');
	const month = isMonth(asked) && asked >= first && asked <= last ? asked : thisMonth;

	// ---- the sums (src/lib/money-month.ts; hand-worked tests in tests/x1.test.ts) ----
	const look = accountsLookup(accounts);
	const bills: MonthBill[] = billRows.map((b) => ({ ...b, created_on: b.created_at ? b.created_at.slice(0, 10) : null }));
	const lines: MonthLine[] = lineRows.map((l) => ({ id: l.id, area: l.area, flow: l.flow, category: l.category, item: l.item, amount_cents: l.amount_cents, frequency: l.frequency, next_due: l.next_due ?? null }));
	const ledger = buildLedger({ accounts, bills, txs });
	const audTxs = txs.filter((t) => look.inDollars(t.account_id));
	const sideOf = (side: Area, label: string): DashSide => {
		const sm = sideMonth({ side, month, today, accounts, bills, lines, ledger });
		return {
			side,
			label,
			month: sm,
			moneyIn: moneyIn({ side, month, accounts, txs }),
			usual: usualMonthIn({ side, month, accounts, txs }),
			share: shareRows({ side, month, ledger, bills }),
			pace: paceSeries(sm, ledger),
			months: monthlyInOut({ side, month, accounts, txs, ledger }),
			// The eight weeks up to today, or up to the end of a finished month.
			weeks: weeklyInOutSide({ side, today: sm.clock.finished ? sm.clock.to : today, accounts, txs, ledger })
		};
	};
	const payday = nextPayday(profile?.pay_cycle ?? 'fortnightly', profile?.pay_anchor ?? null, today);

	// ---- tax put aside (the same sums as the Tax screen) ----
	const fy = financialYear(today);
	const inFy = (on: string) => financialYear(on) === fy;
	const wages = audTxs.filter((t) => t.income_type === 'employee' && t.kind !== 'transfer' && t.amount_cents > 0 && inFy(t.posted_on)).map((t) => ({ on: t.posted_on, cents: t.amount_cents }));
	const benefits = audTxs.filter((t) => t.income_type === 'social_security' && t.kind !== 'transfer' && t.amount_cents > 0 && inFy(t.posted_on)).map((t) => ({ id: t.id, on: t.posted_on, cents: t.amount_cents, description: t.description }));
	const aside = buildSetAside(fy, invoices, wages, settings, business?.set_aside_pct ?? 0, brackets.active, benefits);
	const taxAccount = accounts.find((a) => a.job === 'tax') ?? null;
	const paidOut = taxAccount ? txs.filter((t) => t.account_id === taxAccount.id && t.amount_cents < 0 && t.kind !== 'transfer' && inFy(t.posted_on)) : [];
	const check = taxAccountCheck({
		account: taxAccount,
		taxCents: aside.totals.tax,
		superCents: aside.totals.super,
		superInAccount: settings.super_in_tax_account,
		openingCents: settings.tax_opening_cents,
		paidOutCents: paidOut.reduce((a, t) => a - t.amount_cents, 0)
	});

	// ---- cash: what should be in your hand since the last count ----
	const cashAccounts = accounts.filter((a) => a.job === 'cash');
	const cash = await Promise.all(
		cashAccounts.map(async (a) => {
			const countedOn = a.balance_cents !== null && a.balance_at ? dayOf(a.balance_at) : null;
			const e = await expectedCash(db, a, dayOf);
			if (e === 'unreadable') track.rows({ data: null, error: e }, 'cash');
			const known = e && e !== 'unreadable' ? e : null;
			return { id: a.id, area: look.side(a.id), countedCents: a.balance_cents, countedOn, since: known?.since ?? 0, expected: known?.expected ?? null, daysSince: countedOn ? Math.max(0, daysBetween(countedOn, today)) : null };
		})
	);
	// The longest-uncounted cash is what the weekly strip goes by.
	const cashStep = cash.length ? { daysSinceCount: cash.some((c) => c.daysSince === null) ? null : Math.max(...cash.map((c) => c.daysSince ?? 0)) } : null;
	// Money out that reads like a cash withdrawal: offered as "cash for my wallet" (the rule, with
	// its hand-worked tests, is cashOutOffers). Only ever a suggestion with a button.
	const cashSince = cashAccounts.length ? cashAccounts.map((a) => (a.created_at ? dayOf(a.created_at) : today)).sort()[0] : null;
	const cashOuts = cashOutOffers({ today, cashSince, cashAccountIds: cashAccounts.map((a) => a.id), txs, inDollars: look.inDollars, hidden }).map((t) => ({
		id: t.id,
		on: t.posted_on,
		cents: -t.amount_cents,
		description: t.description,
		flagged: t.flagged,
		area: look.side(t.account_id),
		// Filed already (by you or a rule): shown, so you can see it is counted as spending for now.
		category: t.category
	}));

	// ---- this week's money ----
	const shown = txs.slice(0, 1500);
	const toSortAll = shown.filter((t) => !t.category && t.kind !== 'transfer').length;
	const weekStart = weekFrom(today);
	const problems = connection?.approved_at ? bankProblems(connection.found, Date.now()).map((p) => ({ bank: p.bank, line: p.line })) : [];
	const feedProblem = connection?.last_result?.startsWith('Problem') ? connection.last_result : null;
	const dueSoon = billsDue(billRows as Bill[], today, addDays(today, 14));
	const asideParts = [...aside.rows.filter((r) => r.paid_on >= weekStart).map((r) => r.tax + r.super), ...aside.benefits.filter((b) => b.on >= weekStart).map((b) => b.topUp)].filter((c) => c > 0);
	const steps = moneyWeekSteps({
		toSort: toSortAll,
		shops: groupByShop(shown, (t) => look.inDollars(t.account_id)).groups.length,
		cash: cashStep,
		bankProblems: problems.length + (feedProblem ? 1 : 0),
		billsToCheck: billRows.filter((b) => {
			const c = billCheck(b, audTxs, today);
			return c.differs || !!c.missing;
		}).length,
		billsDue: dueSoon.length,
		billsDueCents: dueSoon.reduce((a, d) => a + d.bill.amount_cents, 0),
		asideCents: asideParts.reduce((a, c) => a + c, 0),
		asidePayments: asideParts.length,
		shortCents: check.state === 'short' ? Math.abs(check.diff) : 0,
		checkable: check.state === 'short' || check.state === 'ahead' || check.state === 'even'
	});

	// ---- safe to spend and this week's allowance (as before; the personal side) ----
	const spending = accounts.find((a) => a.job === 'spending') ?? null;
	// Cash taken out of it for your wallet still uses up the allowance, as it did before there was a cash account.
	const allowance = allowanceWeek({ spendingId: spending?.id ?? null, weekStart, cashAccountIds: cashAccounts.map((a) => a.id), txs });

	// ---- three short lists to clear, so the totals can be trusted ----
	const earliest = txs.reduce((a, t) => (t.posted_on < a ? t.posted_on : a), today);
	const firstTime = firstTimeChecks({ today, accounts, bills, lines, ledger, historyDays: daysBetween(earliest, today), hidden });

	const bounds = monthBounds(month);
	return {
		today,
		month,
		monthName: monthLabel(month),
		bounds,
		isThisMonth: month === thisMonth,
		before: month > first ? shiftMonth(month, -1) : null,
		after: month < last ? shiftMonth(month, 1) : null,
		toSortAll,
		steps,
		sides: { personal: sideOf('personal', 'Personal'), business: sideOf('business', business?.name || 'Business') },
		coming: comingUp({ today, days: 14, accounts, bills, lines, ledger, payday }),
		firstTime,
		// Accounts: balances with where each came from and when. Pockets sit under their card.
		accounts: accounts.map((a) => ({
			id: a.id,
			label: accountLabel(a),
			real: a.nickname ? a.name : '',
			job: isAccountJob(a.job) ? a.job : ('other' as const),
			area: look.side(a.id),
			parent_id: a.parent_id && look.by.has(a.parent_id) ? a.parent_id : null,
			currency: a.currency,
			balance: a.balance_cents === null ? null : formatIn(a.balance_cents, a.currency),
			from: a.balance_at ? (a.balance_from === 'bank' ? ('bank' as const) : ('typed' as const)) : null,
			on: a.balance_at ? dayOf(a.balance_at) : null
		})),
		cash,
		cashOuts,
		// For the "Spent cash" form's category box: the usual list plus the ones you use.
		categories: [...new Set([...COMMON_CATEGORIES, ...lineRows.map((l) => l.category), ...txs.map((t) => t.category)].filter((c) => c && c !== 'Split'))].sort(),
		safe: safeToSpend(spending, billRows as Bill[], payday, today, settings.set_aside_cents),
		spendingName: spending ? accountLabel(spending) : '',
		week: { start: weekStart, spent: allowance.spent, cashOut: allowance.cashOut, allowance: settings.allowance_cents },
		superMonthly: settings.super_monthly_cents,
		tax: {
			check,
			accountId: taxAccount?.id ?? null,
			yearCents: aside.totals.tax,
			fy
		},
		business: { name: business?.name ?? '', owed: inv.owedCents(invoices), overdue: invoices.filter((i) => i.status === 'sent' && i.due_date < today).length },
		bank: {
			approved: !!connection?.approved_at,
			lastRead: connection?.last_sync_at ? dayOf(connection.last_sync_at) : null,
			feedProblem,
			problems,
			syncDue: await bank.syncIsDue(db, connection)
		},
		payday,
		couldNotLoad: track.list
	};
}
