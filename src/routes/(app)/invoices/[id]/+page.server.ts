// One invoice (batch F-0): edit while it's a draft, mark sent/paid, export, draft the email.
import { error, fail, redirect } from '@sveltejs/kit';
import type { Actions, PageServerLoad } from './$types';
import * as inv from '#lib/server/invoices.ts';
import { loadTracker } from '#lib/server/load.ts';
import { todayFor } from '#lib/server/tasks.ts';
import { formAction, withPageId } from '#lib/server/form-action.ts';
import { justPaidLine, loadSetAside } from '#lib/server/money/set-aside.ts';
import type { Result } from '#lib/server/result.ts';

/** Batch R-1: once the money is recorded, say what to put aside for it (read-only; the app never moves money). */
const thenSetAside = (action: (db: App.Locals['supabase'], f: FormData) => Promise<Result>) => async (db: App.Locals['supabase'], f: FormData): Promise<Result> => {
	const r = await action(db, f);
	if (!r.ok || (action === inv.setStatus && f.get('status') !== 'paid')) return r;
	const line = await justPaidLine(db, String(f.get('id') ?? ''), f);
	return line ? { ...r, message: `${r.message} ${line}` } : r;
};

export const load: PageServerLoad = async ({ locals, params, url }) => {
	if (!locals.user) redirect(303, '/login');
	const db = locals.supabase;
	const track = loadTracker();
	const [one, profile, clients, services, today] = await Promise.all([
		inv.loadInvoice(db, params.id),
		inv.loadProfile(db, track),
		inv.loadClients(db, track),
		inv.loadServices(db, track),
		todayFor(db)
	]);
	if (one.error) return { invoice: null, lines: [], payments: [], setAside: null, profile, clients, services, today, shifts: null, couldNotLoad: [...track.list, 'invoice'] };
	if (!one.invoice) error(404, 'No such invoice.');

	// "Bill my shifts": the range comes from the little search form (?from=…&to=…).
	const from = url.searchParams.get('from');
	const to = url.searchParams.get('to');
	let shifts: { from: string; to: string; blocks: inv.BillableBlock[] | null } | null = null;
	if (one.invoice.status === 'draft' && from && to) shifts = { from, to, blocks: await inv.billableBlocks(db, from, to) };
	const payments = one.invoice.status === 'sent' || one.invoice.status === 'paid' ? await inv.loadPayments(db, one.invoice.id, track) : [];
	// Batch R-1: what to put aside for each payment on this invoice (this financial year only).
	const setAside = payments.length || one.invoice.status === 'paid' ? await loadSetAside(db, today, { flatPct: profile?.set_aside_pct ?? 0 }) : null;
	const mine = setAside?.rows.filter((r) => r.invoice_id === one.invoice.id) ?? [];
	return {
		invoice: one.invoice,
		lines: one.lines ?? [],
		payments,
		setAside: setAside ? { rows: mine.map((r) => ({ key: r.key, paid_on: r.paid_on, cents: r.cents, tax: r.tax, flat: r.flat, super: r.super })), flatPct: setAside.flatPct, superPct: setAside.superPct, source: setAside.source } : null,
		profile,
		clients,
		services,
		today,
		shifts,
		couldNotLoad: track.list
	};
};

export const actions: Actions = {
	save: formAction(withPageId(inv.saveDraft)),
	status: formAction(withPageId(thenSetAside(inv.setStatus))),
	template: formAction(withPageId(inv.saveEmailTemplate)),
	addPayment: formAction(withPageId(thenSetAside(inv.addPayment))),
	removePayment: formAction(withPageId(inv.removePayment)),
	billShifts: formAction(withPageId(inv.billShifts)),
	billAgain: async (event) => {
		if (!event.locals.user) redirect(303, '/login');
		const f = new FormData();
		f.set('id', event.params.id);
		const r = await inv.billAgain(event.locals.supabase, f);
		if (!r.ok) return fail(400, { message: r.message });
		redirect(303, `/invoices/${r.id}`);
	},
	delete: async (event) => {
		if (!event.locals.user) redirect(303, '/login');
		const f = new FormData();
		f.set('id', event.params.id);
		const r = await inv.deleteDraft(event.locals.supabase, f);
		if (!r.ok) return fail(400, { message: r.message });
		redirect(303, '/invoices');
	}
};
