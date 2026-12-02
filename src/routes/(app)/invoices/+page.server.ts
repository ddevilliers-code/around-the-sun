// The Invoices tab (batch F-0): your business details, clients and invoices.
import { fail, redirect, type RequestEvent } from '@sveltejs/kit';
import type { Actions, PageServerLoad } from './$types';
import * as inv from '#lib/server/invoices.ts';
import { loadTracker } from '#lib/server/load.ts';

export const load: PageServerLoad = async ({ locals }) => {
	if (!locals.user) redirect(303, '/login');
	const db = locals.supabase;
	const track = loadTracker();
	const [profile, clients, invoices] = await Promise.all([inv.loadProfile(db, track), inv.loadClients(db, track), inv.listInvoices(db, track)]);
	return { profile, clients, invoices, owed: inv.owedCents(invoices), couldNotLoad: track.list };
};

async function run(event: RequestEvent, work: (db: App.Locals['supabase'], f: FormData) => Promise<inv.Result>) {
	if (!event.locals.user) redirect(303, '/login');
	const r = await work(event.locals.supabase, await event.request.formData());
	return r.ok ? { message: r.message } : fail(400, { message: r.message });
}

export const actions: Actions = {
	profile: (e) => run(e, inv.saveProfile),
	addClient: (e) => run(e, inv.addClient),
	updateClient: (e) => run(e, inv.updateClient),
	deleteClient: (e) => run(e, inv.deleteClient),
	create: async (event) => {
		if (!event.locals.user) redirect(303, '/login');
		const r = await inv.createInvoice(event.locals.supabase, await event.request.formData());
		if (!r.ok) return fail(400, { message: r.message });
		redirect(303, `/invoices/${r.id}`);
	}
};
