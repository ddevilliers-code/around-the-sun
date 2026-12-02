// The printable invoice (batch F-0): a plain white page, outside the app's menus,
// for "Save as PDF". Uses the details frozen onto a sent invoice; a draft uses today's.
import { error, redirect } from '@sveltejs/kit';
import type { PageServerLoad } from './$types';
import * as inv from '#lib/server/invoices.ts';
import { EMPTY_PROFILE } from '#lib/invoices.ts';

export const load: PageServerLoad = async ({ locals, params }) => {
	if (!locals.user) redirect(303, '/login');
	const db = locals.supabase;
	const [one, profile, clients] = await Promise.all([inv.loadInvoice(db, params.id), inv.loadProfile(db), inv.loadClients(db)]);
	if (one.error) error(503, "Couldn't load this invoice. Nothing is lost: try again in a moment.");
	if (!one.invoice) error(404, 'No such invoice.');
	const i = one.invoice;
	const current = profile ?? EMPTY_PROFILE;
	const business = { ...current, ...(i.snapshot?.business ?? {}) };
	const client = i.snapshot?.client ?? clients.find((c) => c.id === i.client_id) ?? { name: '', email: '', address: '', abn: '' };
	return { invoice: i, lines: one.lines ?? [], business, logo: current.logo, accent: current.accent, client };
};
