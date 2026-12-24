// Money's form actions (batch D-1; moved here in batch X-1, 23 Dec 2026). Every Money screen
// offers the same actions, so a form works wherever it sits. Nothing here moves money.
import { fail, redirect, type Actions, type RequestEvent } from '@sveltejs/kit';
import { formAction } from '#lib/server/form-action.ts';
import { createGate } from '#lib/server/safety/gate.ts';
import { confirmProposal, rejectProposal } from '#lib/server/safety/user-controls.ts';
import * as m from '#lib/server/money/money.ts';
import * as bank from '#lib/server/money/bank.ts';
import * as dash from '#lib/server/money/dash-actions.ts';
import * as plan from '#lib/server/money/plan-actions.ts';
import { UUID } from '#lib/checks.ts';
import { sortBudgetDump, MAX_BUDGET_LINES } from '#lib/server/ai/budget-dump.ts';
import { COMMON_CATEGORIES } from '#lib/money.ts';

const gate = (e: RequestEvent) => createGate(e.locals.supabase, 'money');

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

/** A cash action: its rows go in through the money helper's gate (checked, logged, stopped by the pause switch). */
function cashAction(work: (db: RequestEvent['locals']['supabase'], run: dash.RunAction, f: FormData) => Promise<{ ok: boolean; message: string }>) {
	return async (e: RequestEvent) => {
		if (!e.locals.user) redirect(303, '/login');
		const r = await work(e.locals.supabase, gate(e).run, await e.request.formData());
		return r.ok ? { message: r.message, undo: null } : fail(400, { message: r.message, undo: null });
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

export const moneyActions: Actions = {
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

	// ---- batch X-1: cash in your hand (typed records; the money helper's existing actions only) ----
	cashSpent: cashAction(dash.spendCash),
	cashCount: cashAction(dash.countCash),
	cashFromAtm: cashAction(dash.cashFromAtm),
	// ---- batch X-1: the dashboard's three quick checks ----
	linkBill: formAction(dash.linkBillToLine),
	billDue: formAction(dash.setBillDue),
	lineDue: formAction(dash.setLineDue),
	// ---- batch X-2: the plan page (a limit changed where it is shown; one category under another) ----
	lineAmount: formAction(plan.setLineAmount),
	nestCategory: formAction(plan.nestCategory),
	keepLimit: formAction(plan.keepLimit),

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
