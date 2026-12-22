// The Money section (batch D-1, Dave's plan v2, 9 Dec 2026): overview, budget, bills,
// transactions, income and tax, accounts and the bank feed. Personal / Business switch.
// Nothing here moves money: the app records, sorts and shows it.
import { fail, redirect, type RequestEvent } from '@sveltejs/kit';
import type { Actions, PageServerLoad } from './$types';
import { loadTracker } from '#lib/server/load.ts';
import { todayFor } from '#lib/server/tasks.ts';
import { formAction } from '#lib/server/form-action.ts';
import { createGate } from '#lib/server/safety/gate.ts';
import { confirmProposal, rejectProposal } from '#lib/server/safety/user-controls.ts';
import * as m from '#lib/server/money/money.ts';
import * as bank from '#lib/server/money/bank.ts';
import * as inv from '#lib/server/invoices.ts';
import { buildSetAside } from '#lib/server/money/set-aside.ts';
import { taxAccountCheck } from '#lib/tax-set-aside.ts';
import { addDays } from '#lib/recurrence.ts';
import { UUID } from '#lib/checks.ts';
import { sortBudgetDump, MAX_BUDGET_LINES } from '#lib/server/ai/budget-dump.ts';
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
	nextOccurrence,
	nextPayday,
	projections,
	quarterTotals,
	safeToSpend,
	spotBills,
	superSoFar,
	COMMON_CATEGORIES,
	weekFrom,
	type Bill
} from '#lib/money.ts';

/** BankSync allows 10 requests a minute, so reading 5 accounts takes about a minute and a half. */
export const config = { maxDuration: 150 };

export const load = (async ({ locals }) => {
	if (!locals.user) redirect(303, '/login');
	const db = locals.supabase;
	const track = loadTracker();
	await m.ensureStarter(db);
	const today = await todayFor(db);
	const [accounts, lines, bills, txs, rules, settings, brackets, connection, hidden, pay, business, invoices, proposals] = await Promise.all([
		m.loadAccounts(db, track),
		m.loadLines(db, track),
		m.loadBills(db, track),
		m.loadTransactions(db, addDays(today, -m.HISTORY_DAYS), track),
		m.loadRules(db),
		m.loadSettings(db),
		m.loadBrackets(db, today),
		bank.getBankConnection(db),
		m.hiddenBillKeys(db),
		db.from('profiles').select('pay_cycle, pay_anchor').maybeSingle(),
		inv.loadProfile(db),
		inv.listInvoices(db),
		db.from('proposals').select('id, action, params, confirmations_needed, confirmations_given').eq('agent', 'money').eq('status', 'pending').order('created_at', { ascending: false })
	]);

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

	return {
		today,
		fy,
		accounts,
		lines,
		// Each bill against its real payments (batch P-2): the app only tells you, it never changes a bill itself.
		bills: bills.map((b) => ({ ...b, rise: latestRise(b, audTxs), check: billCheck(b, audTxs, today), quarters: b.variable ? quarterTotals(b, audTxs).slice(0, 5) : [] })),
		txs: txs.slice(0, 1500),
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
}) satisfies PageServerLoad;

const gate = (e: RequestEvent) => createGate(e.locals.supabase, 'money');

/** Is the AI on for the word dump? (Paused, or the monthly cap reached, shows why instead.) */
async function aiState(db: App.Locals['supabase']): Promise<{ on: boolean; percent: number }> {
	if (await isPaused(db)) return { on: false, percent: 0 };
	const b = await aiBudget(db);
	return { on: b.readable && b.capUsd > 0 && b.spentUsd < b.capUsd, percent: Math.round(b.percent) };
}

/** Runs one money-agent action from a form, answering like every other form in the app. */
function agentAction(action: string, params: (f: FormData) => Record<string, unknown>) {
	return async (e: RequestEvent) => {
		if (!e.locals.user) redirect(303, '/login');
		const r = await gate(e).run(action, params(await e.request.formData()));
		if (r.status === 'done') return { message: r.message, undo: null };
		if (r.status === 'proposed') return { message: 'Check it below, then press Yes.', undo: null };
		return fail(400, { message: r.reason, undo: null });
	};
}

const str = (f: FormData, k: string) => String(f.get(k) ?? '');
const json = (f: FormData, k: string) => {
	try {
		return JSON.parse(str(f, k));
	} catch {
		return null;
	}
};

export const actions: Actions = {
	saveAccount: formAction(m.saveAccount),
	deleteAccount: formAction(m.deleteAccount),
	saveLine: formAction(m.saveLine),
	deleteLine: formAction(m.deleteLine),
	saveBill: formAction(m.saveBill),
	deleteBill: formAction(m.deleteBill),
	hideBill: formAction(m.hideBillSuggestion),
	billAmount: formAction(m.setBillAmount),
	billKeep: formAction(m.keepBillAmount),
	deleteRule: formAction(m.deleteRule),
	deleteTx: formAction(m.deleteTransaction),
	settings: formAction(m.saveSettings),
	decideBrackets: formAction(m.decideBrackets),

	// ---- money agent: in-app, undoable, logged ----
	acceptBill: agentAction('money.add_bill', (f) => Object.fromEntries(['name', 'payee', 'match', 'frequency', 'amount', 'account_id', 'next_due'].map((k) => [k, str(f, k)]))),
	categorise: async (e) => {
		if (!e.locals.user) redirect(303, '/login');
		const f = await e.request.formData();
		const r = await gate(e).run('money.categorise', { id: str(f, 'id'), category: str(f, 'category') });
		if (r.status !== 'done') return fail(400, { message: r.status === 'blocked' || r.status === 'failed' ? r.reason : 'Not done.', undo: null });
		// "Always put WOOLWORTHS in Food?" — only when you ticked it.
		if (f.get('rule') === 'on' && str(f, 'match') && str(f, 'category')) {
			const rr = await gate(e).run('money.add_rule', { match: str(f, 'match'), category: str(f, 'category'), tx_id: str(f, 'id') });
			return rr.status === 'done' ? { message: rr.message, undo: null, ruleUndo: rr.id ? { id: rr.id, text: rr.message } : null } : fail(400, { message: rr.status === 'blocked' || rr.status === 'failed' ? rr.reason : 'Not done.', undo: null });
		}
		return { message: r.message, undo: null };
	},
	// Batch W-1: file a whole shop's waiting transactions in one press. The same action as one
	// row, run and logged once per row; Undo puts them back in To sort.
	categoriseMany: async (e) => {
		if (!e.locals.user) redirect(303, '/login');
		const f = await e.request.formData();
		try {
			const r = await m.categoriseMany(e.locals.supabase, gate(e).run, { ids: json(f, 'ids') ?? [], category: str(f, 'category'), match: str(f, 'match'), rule: f.get('rule') === 'on' });
			return { message: r.note, undo: null, ruleUndo: r.ruleId ? { id: r.ruleId, text: r.note } : null, manyUndo: r.filed.length ? { ids: r.filed } : null };
		} catch (err) {
			return fail(400, { message: err instanceof Error ? err.message : 'Not done.', undo: null });
		}
	},
	undoCategoriseMany: async (e) => {
		if (!e.locals.user) redirect(303, '/login');
		const f = await e.request.formData();
		try {
			return { message: await m.undoCategoriseMany(gate(e).run, { ids: json(f, 'ids') ?? [] }), undo: null };
		} catch (err) {
			return fail(400, { message: err instanceof Error ? err.message : 'Not done.', undo: null });
		}
	},
	transfer: agentAction('money.set_transfer', (f) => ({ id: str(f, 'id'), on: f.get('on') === 'yes' })),
	// "That's a transfer, don't count it" from the projection breakdown: a rule, with Undo.
	transferRule: async (e) => {
		if (!e.locals.user) redirect(303, '/login');
		const f = await e.request.formData();
		const r = await gate(e).run('money.add_rule', { match: str(f, 'match'), as_transfer: true });
		return r.status === 'done' ? { message: r.message, undo: null, ruleUndo: r.id ? { id: r.id, text: r.message } : null } : fail(400, { message: r.status === 'blocked' || r.status === 'failed' ? r.reason : 'Not done.', undo: null });
	},
	// A currency move inside one card: yes marks both sides as a transfer, no leaves both as they are for good.
	pocketMove: async (e) => {
		if (!e.locals.user) redirect(303, '/login');
		const f = await e.request.formData();
		const on = f.get('on') === 'yes';
		for (const id of [str(f, 'out'), str(f, 'into')]) {
			const r = await gate(e).run('money.set_transfer', { id, on });
			if (r.status !== 'done') return fail(400, { message: r.status === 'blocked' || r.status === 'failed' ? r.reason : 'Not done.', undo: null });
		}
		return { message: on ? 'Counted as a transfer between your own pockets (not spending, not income).' : 'Left as they are. It won’t be asked again.', undo: null };
	},
	incomeType: agentAction('money.set_income_type', (f) => ({ id: str(f, 'id'), type: str(f, 'type') })),
	split: agentAction('money.split', (f) => ({ id: str(f, 'id'), parts: json(f, 'parts') ?? [] })),
	// Rules (batch N-1): the answer carries the rule's id so the screen can offer Undo.
	addRule: async (e) => {
		if (!e.locals.user) redirect(303, '/login');
		const f = await e.request.formData();
		const r = await gate(e).run('money.add_rule', { match: str(f, 'match'), category: str(f, 'category'), income_type: str(f, 'income_type') || null });
		return r.status === 'done' ? { message: r.message, undo: null, ruleUndo: r.id ? { id: r.id, text: r.message } : null } : fail(400, { message: r.status === 'blocked' || r.status === 'failed' ? r.reason : 'Not done.', undo: null });
	},
	editRule: agentAction('money.edit_rule', (f) => ({ id: str(f, 'id'), category: str(f, 'category'), income_type: str(f, 'income_type') || null })),
	undoRule: agentAction('money.undo_rule', (f) => ({ id: str(f, 'id') })),
	tidyUp: agentAction('money.tidy_up', () => ({})),
	moveCategory: agentAction('money.merge_category', (f) => ({ from: str(f, 'from'), to: str(f, 'category') })),
	importRows: agentAction('money.import', (f) => ({ account_id: str(f, 'account_id'), rows: json(f, 'rows') ?? [], source: str(f, 'source') === 'typed' ? 'typed' : 'csv' })),
	addTx: async (e) => {
		if (!e.locals.user) redirect(303, '/login');
		const f = await e.request.formData();
		const { parseMoney } = await import('#lib/money.ts');
		const cents = parseMoney(str(f, 'amount'));
		if (!cents) return fail(400, { message: 'The amount doesn’t look right.', undo: null });
		const row = { posted_on: str(f, 'posted_on'), amount_cents: f.get('direction') === 'in' ? cents : -cents, description: str(f, 'description').slice(0, 300) };
		const r = await gate(e).run('money.import', { account_id: str(f, 'account_id'), rows: [row], source: 'typed' });
		return r.status === 'done' ? { message: r.message.includes('Imported 0') ? 'That one is already there.' : 'Added.', undo: null } : fail(400, { message: r.status === 'blocked' || r.status === 'failed' ? r.reason : 'Not done.', undo: null });
	},
	refreshBrackets: agentAction('money.refresh_brackets', () => ({})),

	// ---- the budget word dump (batch N-0): the AI suggests, you OK each line ----
	budgetDump: async (e) => {
		if (!e.locals.user) redirect(303, '/login');
		const db = e.locals.supabase;
		const text = str(await e.request.formData(), 'text');
		const lines = await m.loadLines(db);
		const categories = [...new Set([...COMMON_CATEGORIES, ...lines.map((l) => l.category)].filter(Boolean))];
		const r = await sortBudgetDump(db, { text, categories });
		if (!r.ok) return fail(400, { message: r.reason, undo: null, dump: null });
		return {
			message: r.lines.length ? `${r.lines.length} line${r.lines.length === 1 ? '' : 's'} to check below. Nothing is saved until you press OK.` : 'No incomes or costs found in that. Try “Netflix 23 a month”.',
			undo: null,
			dump: { lines: r.lines, containedInstructions: r.containedInstructions }
		};
	},
	budgetDumpApply: async (e) => {
		if (!e.locals.user) redirect(303, '/login');
		const list = json(await e.request.formData(), 'lines');
		if (!Array.isArray(list) || !list.length || list.length > MAX_BUDGET_LINES) return fail(400, { message: 'Nothing to add.', undo: null, added: null });
		const added: { key: string; id: string }[] = [];
		const problems: string[] = [];
		for (const l of list) {
			if (!l || typeof l !== 'object') continue;
			const p = l as Record<string, unknown>;
			const r = await gate(e).run('money.add_budget_line', { item: p.item, area: p.area, flow: p.flow, frequency: p.frequency, amount: p.amount, category: p.category, essential: p.essential === true });
			if (r.status === 'done' && r.id) added.push({ key: String(p.key ?? ''), id: r.id });
			else problems.push(`${String(p.item ?? '?').slice(0, 80)}: ${r.status === 'blocked' || r.status === 'failed' ? r.reason : 'not added'}`);
		}
		if (!added.length) return fail(400, { message: problems[0] ?? 'Nothing was added.', undo: null, added: null });
		return { message: `Added ${added.length} line${added.length === 1 ? '' : 's'}.${problems.length ? ` Not added: ${problems.join('; ')}.` : ''}`, undo: null, added };
	},
	budgetDumpUndo: async (e) => {
		if (!e.locals.user) redirect(303, '/login');
		const ids = json(await e.request.formData(), 'ids');
		if (!Array.isArray(ids) || !ids.length || ids.length > MAX_BUDGET_LINES || !ids.every((i) => typeof i === 'string' && UUID.test(i))) return fail(400, { message: 'Nothing to undo.', undo: null, undone: null });
		let n = 0;
		for (const id of ids) if ((await gate(e).run('money.undo_budget_line', { id })).status === 'done') n++;
		return { message: n ? `Took back ${n} line${n === 1 ? '' : 's'}.` : 'Those lines were already gone.', undo: null, undone: ids };
	},

	// ---- the bank feed ----
	connect: async (e) => {
		if (!e.locals.user) redirect(303, '/login');
		const provider = str(await e.request.formData(), 'provider');
		const avail = bank.availableProviders(process.env);
		if (provider === 'banksync' && !avail.banksync) return fail(400, { message: 'Not set up yet: BankSync needs its read-only key added in Vercel first.', undo: null });
		if (provider === 'pretend' && !avail.pretend) return fail(400, { message: 'The pretend bank only runs on test versions.', undo: null });
		for (const p of (await e.locals.supabase.from('proposals').select('id').eq('agent', 'money').eq('action', 'money.connect').eq('status', 'pending')).data ?? []) await rejectProposal(e.locals.supabase, p.id);
		const r = await gate(e).run('money.connect', { provider });
		return r.status === 'proposed' ? { message: 'Check what it will do, then press “Yes, start reading”.', undo: null } : fail(400, { message: r.status === 'blocked' || r.status === 'failed' ? r.reason : 'Not done.', undo: null });
	},
	confirm: async (e) => {
		if (!e.locals.user) redirect(303, '/login');
		const f = await e.request.formData();
		const r = await confirmProposal(e.locals.supabase, str(f, 'id'), Number(f.get('step') ?? 1));
		if (r.ok && f.get('then') === 'sync') await bank.syncIfDue(e.locals.supabase, gate(e), true);
		return r.ok ? { message: r.message, undo: null } : fail(400, { message: r.message, undo: null });
	},
	cancel: async (e) => {
		if (!e.locals.user) redirect(303, '/login');
		const r = await rejectProposal(e.locals.supabase, str(await e.request.formData(), 'id'));
		return r.ok ? { message: 'Cancelled. Nothing was done.', undo: null } : fail(400, { message: r.message, undo: null });
	},
	syncNow: async (e) => {
		if (!e.locals.user) redirect(303, '/login');
		const r = await bank.syncIfDue(e.locals.supabase, gate(e), true);
		const c = await bank.getBankConnection(e.locals.supabase);
		if (c?.last_result.startsWith('Problem')) return fail(400, { message: c.last_result, undo: null });
		// Batch N-1: always say what happened (Dave: "it shouldn't just sit there").
		if (r === null) return { message: c?.approved_at ? 'Nothing was read: everything is paused (Safety → pause switch).' : 'Nothing to read: approve the bank feed first.', undo: null };
		return { message: `Finished reading. ${r}`, undo: null };
	},
	disconnect: async (e) => {
		if (!e.locals.user) redirect(303, '/login');
		const r = await gate(e).run('money.disconnect');
		return r.status === 'proposed' ? { message: 'Disconnecting needs two OKs: press both buttons below.', undo: null } : fail(400, { message: r.status === 'blocked' || r.status === 'failed' ? r.reason : 'Not done.', undo: null });
	},
	link: async (e) => {
		if (!e.locals.user) redirect(303, '/login');
		const f = await e.request.formData();
		const id = str(f, 'account_id');
		const ref = str(f, 'ref');
		if (id === 'card') {
			try {
				return { message: await bank.linkAsCard(e.locals.supabase, str(f, 'bank')), undo: null };
			} catch (err) {
				return fail(400, { message: err instanceof Error ? err.message : 'Could not add that card.', undo: null });
			}
		}
		if (id === 'new') {
			try {
				return { message: await bank.linkAsNew(e.locals.supabase, ref), undo: null };
			} catch (err) {
				return fail(400, { message: err instanceof Error ? err.message : 'Could not add that.', undo: null });
			}
		}
		if (!UUID.test(id)) return fail(400, { message: 'Pick one of your accounts.', undo: null });
		try {
			return { message: await bank.linkAccount(e.locals.supabase, id, ref), undo: null };
		} catch (err) {
			return fail(400, { message: err instanceof Error ? err.message : 'Could not link that.', undo: null });
		}
	}
};
