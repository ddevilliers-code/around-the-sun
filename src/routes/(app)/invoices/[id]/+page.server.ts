// One invoice (batch F-0): edit while it's a draft, mark sent/paid, export, draft the email.
import { error, fail, redirect, type RequestEvent } from '@sveltejs/kit';
import type { Actions, PageServerLoad } from './$types';
import * as inv from '#lib/server/invoices.ts';
import { loadTracker } from '#lib/server/load.ts';
import { todayFor } from '#lib/server/tasks.ts';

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
	if (one.error) return { invoice: null, lines: [], profile, clients, services, today, shifts: null, couldNotLoad: [...track.list, 'invoice'] };
	if (!one.invoice) error(404, 'No such invoice.');

	// "Bill my shifts": the range comes from the little search form (?from=…&to=…).
	const from = url.searchParams.get('from');
	const to = url.searchParams.get('to');
	let shifts: { from: string; to: string; blocks: inv.BillableBlock[] | null } | null = null;
	if (one.invoice.status === 'draft' && from && to) shifts = { from, to, blocks: await inv.billableBlocks(db, from, to) };
	return { invoice: one.invoice, lines: one.lines ?? [], profile, clients, services, today, shifts, couldNotLoad: track.list };
};

async function run(event: RequestEvent, work: (db: App.Locals['supabase'], f: FormData) => Promise<inv.Result>) {
	if (!event.locals.user) redirect(303, '/login');
	const f = await event.request.formData();
	f.set('id', event.params.id ?? '');
	const r = await work(event.locals.supabase, f);
	return r.ok ? { message: r.message } : fail(400, { message: r.message });
}

export const actions: Actions = {
	save: (e) => run(e, inv.saveDraft),
	status: (e) => run(e, inv.setStatus),
	template: (e) => run(e, inv.saveEmailTemplate),
	billShifts: (e) => run(e, inv.billShifts),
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
