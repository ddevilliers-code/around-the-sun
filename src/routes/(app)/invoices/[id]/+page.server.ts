// One invoice (batch F-0): edit while it's a draft, mark sent/paid, export, draft the email.
import { error, fail, redirect, type RequestEvent } from '@sveltejs/kit';
import type { Actions, PageServerLoad } from './$types';
import * as inv from '#lib/server/invoices.ts';
import { loadTracker } from '#lib/server/load.ts';

export const load: PageServerLoad = async ({ locals, params }) => {
	if (!locals.user) redirect(303, '/login');
	const db = locals.supabase;
	const track = loadTracker();
	const [one, profile, clients] = await Promise.all([inv.loadInvoice(db, params.id), inv.loadProfile(db, track), inv.loadClients(db, track)]);
	if (one.error) return { invoice: null, lines: [], profile, clients, couldNotLoad: [...track.list, 'invoice'] };
	if (!one.invoice) error(404, 'No such invoice.');
	return { invoice: one.invoice, lines: one.lines ?? [], profile, clients, couldNotLoad: track.list };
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
	delete: async (event) => {
		if (!event.locals.user) redirect(303, '/login');
		const f = new FormData();
		f.set('id', event.params.id);
		const r = await inv.deleteDraft(event.locals.supabase, f);
		if (!r.ok) return fail(400, { message: r.message });
		redirect(303, '/invoices');
	}
};
