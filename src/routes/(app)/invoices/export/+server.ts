// Tax-year spreadsheet (batch F-1): one financial year's invoices as a CSV file, made
// right here from your own rows (row-level security). Nothing goes to any other service.
import { error, redirect } from '@sveltejs/kit';
import type { RequestHandler } from './$types';
import { listInvoices } from '#lib/server/invoices.ts';
import { loadTracker } from '#lib/server/load.ts';
import { taxYearCsv } from '#lib/invoices.ts';

export const GET: RequestHandler = async ({ locals, url }) => {
	if (!locals.user) redirect(303, '/login');
	const fy = Number(url.searchParams.get('fy'));
	if (!Number.isInteger(fy) || fy < 2000 || fy > 2100) error(400, 'Pick a tax year.');
	const track = loadTracker();
	const list = await listInvoices(locals.supabase, track);
	if (track.list.length) error(503, "Couldn't load your invoices. Nothing is lost: try again in a moment.");
	const csv = taxYearCsv(list, fy);
	return new Response(csv, {
		headers: {
			'content-type': 'text/csv; charset=utf-8',
			'content-disposition': `attachment; filename="invoices-${fy}-${String((fy + 1) % 100).padStart(2, '0')}.csv"`,
			'cache-control': 'no-store'
		}
	});
};
