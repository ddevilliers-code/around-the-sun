// The Invoices tab (batch F-0): your business details, clients and invoices.
import { fail, redirect } from '@sveltejs/kit';
import type { Actions, PageServerLoad } from './$types';
import * as inv from '#lib/server/invoices.ts';
import { loadTracker } from '#lib/server/load.ts';
import { todayFor } from '#lib/server/tasks.ts';
import { formAction } from '#lib/server/form-action.ts';
import { loadSetAside } from '#lib/server/money/set-aside.ts';

export const load: PageServerLoad = async ({ locals }) => {
	if (!locals.user) redirect(303, '/login');
	const db = locals.supabase;
	const track = loadTracker();
	const [profile, clients, invoices, services, today] = await Promise.all([
		inv.loadProfile(db, track),
		inv.loadClients(db, track),
		inv.listInvoices(db, track),
		inv.loadServices(db, track),
		todayFor(db)
	]);
	// Batch R-1: this financial year's set-aside (ATO estimate, flat %, super). Read-only.
	const aside = await loadSetAside(db, today, { invoices, flatPct: profile?.set_aside_pct ?? 0 });
	return {
		profile,
		clients,
		invoices,
		services,
		today,
		owed: inv.owedCents(invoices),
		setAside: { totals: aside.totals, flatPct: aside.flatPct, superPct: aside.superPct, source: aside.source },
		couldNotLoad: track.list
	};
};

export const actions: Actions = {
	profile: formAction(inv.saveProfile),
	addClient: formAction(inv.addClient),
	updateClient: formAction(inv.updateClient),
	deleteClient: formAction(inv.deleteClient),
	addService: formAction(inv.addService),
	updateService: formAction(inv.updateService),
	deleteService: formAction(inv.deleteService),
	create: async (event) => {
		if (!event.locals.user) redirect(303, '/login');
		const r = await inv.createInvoice(event.locals.supabase, await event.request.formData());
		if (!r.ok) return fail(400, { message: r.message });
		redirect(303, `/invoices/${r.id}`);
	}
};
