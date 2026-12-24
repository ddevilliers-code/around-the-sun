// Money's shared loader (batch D-1, Dave's plan v2, 9 Dec 2026; moved here in batch X-1,
// 23 Dec 2026, when Money became five screens). The four working screens (Sort, Plan, Tax,
// Setup) all read the same data the single Money page did, so nothing went missing in the move.
// Nothing here moves money: the app records, sorts and shows it.
import { redirect } from '@sveltejs/kit';
import { loadTracker } from '#lib/server/load.ts';
import { todayFor } from '#lib/server/tasks.ts';
import * as m from '#lib/server/money/money.ts';
import * as bank from '#lib/server/money/bank.ts';
import * as inv from '#lib/server/invoices.ts';
import { buildSetAside } from '#lib/server/money/set-aside.ts';
import { taxAccountCheck } from '#lib/tax-set-aside.ts';
import { categoryTree, doubleKey, nearDoubles, pickMonth } from '#lib/money-month.ts';
import { buildPlan, parentNames } from '#lib/server/money/plan.ts';
import { MONTHS_AHEAD } from '#lib/money-screens.ts';
import { DEFAULT_DAY_END, DEFAULT_TIME_ZONE, todayIn } from '#lib/days.ts';
import { addDays } from '#lib/recurrence.ts';
import { budget as aiBudget } from '#lib/server/ai/claude.ts';
import { isPaused } from '#lib/server/safety/shared.ts';
import {
	bankProblems,
	billCheck,
	billsDue,
	findPocketMoves,
	projectionParts,
	financialYear,
	incomeWithSetAside,
	latestRise,
	needsSorting,
	SHOWN_MAX,
	nextOccurrence,
	nextPayday,
	projections,
	quarterTotals,
	safeToSpend,
	spotBills,
	superSoFar,
	weekFrom,
	type Bill
} from '#lib/money.ts';

/**
 * Everything Money's working screens show. The Plan screen also asks for `plan`: the month's
 * jobs, limits and saving up (batch X-2), worked out here from the same things, for the month in
 * the address (`?m=2027-01`) or this month.
 */
export async function loadMoney({ locals, url }: { locals: App.Locals; url?: URL }, opts: { plan?: boolean } = {}) {
	if (!locals.user) redirect(303, '/login');
	const db = locals.supabase;
	const track = loadTracker();
	await m.ensureStarter(db);
	const today = await todayFor(db);
	const [accounts, lines, bills, txs, rules, settings, brackets, connection, hidden, pay, business, invoices, proposals, categories] = await Promise.all([
		m.loadAccounts(db, track),
		m.loadLines(db, track),
		m.loadBills(db, track),
		m.loadTransactions(db, addDays(today, -m.HISTORY_DAYS), track),
		m.loadRules(db),
		m.loadSettings(db),
		m.loadBrackets(db, today),
		bank.getBankConnection(db),
		m.hiddenBillKeys(db),
		db.from('profiles').select('pay_cycle, pay_anchor, time_zone, day_ends_at').maybeSingle(),
		inv.loadProfile(db),
		inv.listInvoices(db),
		db.from('proposals').select('id, action, params, confirmations_needed, confirmations_given').eq('agent', 'money').eq('status', 'pending').order('created_at', { ascending: false }),
		m.loadCategories(db, track)
	]);
	// Batch X-2: sub-categories. Only a grouping: every transaction keeps the category it has.
	const tree = categoryTree(categories);
	const nested = (a: string, b: string) => tree.parentOf.get(a.toLowerCase()) === b.toLowerCase() || tree.parentOf.get(b.toLowerCase()) === a.toLowerCase();

	const payday = nextPayday(pay.data?.pay_cycle ?? 'fortnightly', pay.data?.pay_anchor ?? null, today);
	const spending = accounts.find((a) => a.job === 'spending') ?? null;
	const billList = bills as Bill[];
	const fy = financialYear(today);
	// Totals, tax and projections are in Australian dollars, so money in other currencies
	// (Wise and Revolut pockets) is shown but left out of them (no exchange rates: Dave, 10 Dec 2026).
	const audIds = new Set(accounts.filter((a) => a.currency === 'AUD').map((a) => a.id));
	const audTxs = txs.filter((t) => audIds.has(t.account_id));
	const income = incomeWithSetAside(audTxs, fy, brackets.active.rows, settings.medicare, settings.tax_buffer_pct);
	// Batch R-1: sole trader income is what arrived on invoices (Dave: all of it is invoiced here);
	// wages tagged on the bank feed only move the brackets. Read-only: nothing here moves money.
	const inFy = (on: string) => financialYear(on) === fy;
	const wages = audTxs.filter((t) => t.income_type === 'employee' && t.kind !== 'transfer' && t.amount_cents > 0 && inFy(t.posted_on)).map((t) => ({ on: t.posted_on, cents: t.amount_cents }));
	// Batch U-1: social security (Centrelink) counts at its before-tax amount, with a top-up.
	const benefits = audTxs.filter((t) => t.income_type === 'social_security' && t.kind !== 'transfer' && t.amount_cents > 0 && inFy(t.posted_on)).map((t) => ({ id: t.id, on: t.posted_on, cents: t.amount_cents, description: t.description }));
	const aside = buildSetAside(fy, invoices, wages, settings, business?.set_aside_pct ?? 0, brackets.active, benefits);
	const taxAccount = accounts.find((a) => a.job === 'tax') ?? null;
	const paidOut = taxAccount ? txs.filter((t) => t.account_id === taxAccount.id && t.amount_cents < 0 && t.kind !== 'transfer' && inFy(t.posted_on)) : [];
	const accountCheck = taxAccountCheck({
		account: taxAccount,
		taxCents: aside.totals.tax,
		superCents: aside.totals.super,
		superInAccount: settings.super_in_tax_account,
		openingCents: settings.tax_opening_cents,
		paidOutCents: paidOut.reduce((a, t) => a - t.amount_cents, 0)
	});
	const env = process.env;
	const providers = bank.availableProviders(env);
	// Batch X-2: the plan page's month (the same range as the dashboard's month stepper).
	const planFor = () => {
		const zone = pay.data?.time_zone ?? DEFAULT_TIME_ZONE;
		const dayEnd = pay.data?.day_ends_at ?? DEFAULT_DAY_END;
		const picked = pickMonth(url?.searchParams.get('m') ?? null, today, addDays(today, -m.HISTORY_DAYS), MONTHS_AHEAD);
		return buildPlan({ today, ...picked, accounts, lineRows: lines, billRows: bills, txs, categories, aside, hidden, businessName: business?.name ?? '', dayOf: (iso) => todayIn(zone, new Date(iso), dayEnd) });
	};
	// What the screens list (the newest 1,500). The count is for the Sort door on every Money screen
	// (and, batch Z-1, the same number sits beside Money in the menu: m.countToSort).
	const shown = txs.slice(0, SHOWN_MAX);

	return {
		today,
		fy,
		accounts,
		lines,
		// Each bill against its real payments (batch P-2): the app only tells you, it never changes a bill itself.
		bills: bills.map((b) => ({ ...b, rise: latestRise(b, audTxs), check: billCheck(b, audTxs, today), quarters: b.variable ? quarterTotals(b, audTxs).slice(0, 5) : [] })),
		txs: shown,
		toSortAll: shown.filter(needsSorting).length,
		rules,
		// Batch Q-1: what each transfer rule marked (read-only).
		ruleMarked: await m.markedByTransferRules(db, rules),
		settings,
		brackets,
		payday,
		safe: safeToSpend(spending, billList, payday, today, settings.set_aside_cents),
		weekStart: weekFrom(today),
		// The next 90 days; the page shows 7, 30 or 90 of them (batch N-0).
		due: billsDue(billList, today, addDays(today, 90)).map((d) => ({ id: d.bill.id, name: d.bill.name, on: d.on, cents: d.bill.amount_cents, account_id: d.bill.account_id })),
		superSoFar: superSoFar(settings.super_monthly_cents, today),
		ai: await aiState(db),
		// Batch X-1: category names in use that look like the same thing twice (Setup). Suggestions
		// only: a merge is "Move one category into another", and "Not doubles" keeps a pair away.
		// (Batch X-2: a category and its own sub-category are not doubles: you put one under the other.)
		nearDoubles: nearDoubles([...lines.map((l) => l.category), ...rules.map((r) => r.category), ...txs.map((t) => t.category)].filter((c) => c && c !== 'Split')).filter(([a, b]) => !hidden.includes(doubleKey(a, b)) && !nested(a, b)),
		// Batch X-2: a sub-category's name (lower case) → the category it sits under, for the pickers and Setup.
		catParents: parentNames(tree),
		// Every name saved in the grouping, as you wrote it: one that nothing is filed under yet still shows in the pickers.
		catNames: categories.map((c) => c.name),
		plan: opts.plan ? planFor() : null,
		// Each spotted bill comes with its next due date, worked out from the last payment.
		suggestions: spotBills(audTxs, bills, hidden).slice(0, 8).map((x) => ({ ...x, next_due: nextOccurrence(x.last_on, x.frequency, addDays(today, 1)) })),
		// Personal and business apart (batch P-2), each with "what's in this number".
		projections: Object.fromEntries(
			(['personal', 'business'] as const).map((area) => {
				const ids = new Set(accounts.filter((a) => a.area === area).map((a) => a.id));
				const rows = audTxs.filter((t) => ids.has(t.account_id));
				return [area, { ...projections(rows, today), parts: projectionParts(rows, today) }];
			})
		) as Record<'personal' | 'business', ReturnType<typeof projections> & { parts: ReturnType<typeof projectionParts> }>,
		// Money that looks like it changed currency inside one card: only asked about, never assumed.
		pocketMoves: findPocketMoves(txs, accounts)
			.slice(0, 6)
			.map(([o, i]) => ({ out: txs.find((t) => t.id === o)!, into: txs.find((t) => t.id === i)! }))
			.map(({ out, into }) => ({ out: { id: out.id, on: out.posted_on, cents: out.amount_cents, description: out.description, account_id: out.account_id }, into: { id: into.id, on: into.posted_on, cents: into.amount_cents, description: into.description, account_id: into.account_id } })),
		income: income.map((i) => ({ id: i.tx.id, on: i.tx.posted_on, cents: i.tx.amount_cents, description: i.tx.description, type: i.tx.income_type, setAside: i.setAside, runningAfter: i.runningAfter })),
		taxAside: {
			rows: aside.rows.map((r) => ({ key: r.key, invoice_id: r.invoice_id, number: r.number, client: r.client, on: r.paid_on, cents: r.cents, incomeCents: r.incomeCents, tax: r.tax, flat: r.flat, super: r.super })),
			totals: aside.totals,
			benefits: aside.benefits.map((b) => ({ id: b.id ?? `${b.on}:${b.cents}`, on: b.on, cents: b.cents, description: b.description ?? '', gross: b.gross, withheld: b.withheld, topUp: b.topUp })),
			socialSecurityPct: aside.socialSecurityPct,
			flatPct: aside.flatPct,
			superPct: aside.superPct,
			// The same money seen on the bank feed, to catch a payment not recorded on its invoice.
			bankSoleTrader: audTxs.filter((t) => t.income_type === 'sole_trader' && t.kind !== 'transfer' && t.amount_cents > 0 && inFy(t.posted_on)).reduce((a, t) => a + t.amount_cents, 0),
			check: accountCheck,
			accountId: taxAccount?.id ?? null,
			balanceAt: taxAccount?.balance_at ?? null,
			balanceTyped: taxAccount ? taxAccount.balance_from !== 'bank' : true,
			paidOut: paidOut.slice(0, 30).map((t) => ({ id: t.id, on: t.posted_on, cents: -t.amount_cents, description: t.description }))
		},
		untagged: audTxs.filter((t) => t.amount_cents > 0 && t.kind !== 'transfer' && !t.income_type).slice(0, 50).map((t) => ({ id: t.id, on: t.posted_on, cents: t.amount_cents, description: t.description, account_id: t.account_id })),
		business: { name: business?.name ?? '', setAsidePct: business?.set_aside_pct ?? 0, gst: business?.gst_registered ?? false, owed: inv.owedCents(invoices), overdue: invoices.filter((i) => i.status === 'sent' && i.due_date < today).length },
		bank: {
			connection,
			// Batch V-1: banks the last read found flagged, or not sending fresh data (quiet lines).
			problems: connection?.approved_at ? bankProblems(connection.found, Date.now()).map((p) => ({ bank: p.bank, line: p.line })) : [],
			providers,
			syncDue: await bank.syncIsDue(db, connection),
			pendingConnect: (proposals.data ?? []).find((p) => p.action === 'money.connect') ?? null,
			pendingDisconnect: (proposals.data ?? []).find((p) => p.action === 'money.disconnect') ?? null
		},
		couldNotLoad: track.list
	};
}

/** Is the AI on for the word dump? (Paused, or the monthly cap reached, shows why instead.) */
async function aiState(db: App.Locals['supabase']): Promise<{ on: boolean; percent: number }> {
	if (await isPaused(db)) return { on: false, percent: 0 };
	const b = await aiBudget(db);
	return { on: b.readable && b.capUsd > 0 && b.spentUsd < b.capUsd, percent: Math.round(b.percent) };
}
