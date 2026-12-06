// "Download my data" (batch L-1): one area of your data as a CSV file, e.g.
// /settings/export?area=tasks. Only areas on the fixed list in export.ts, only your own
// rows (row-level security, plus an explicit "my rows" filter), read in pages of 1000.
// Made right here; nothing goes to any other service.
import { error, redirect } from '@sveltejs/kit';
import type { RequestHandler } from './$types';
import { exportArea, rowsToCsv } from '#lib/export.ts';
import { todayFor } from '#lib/server/tasks.ts';

const PAGE = 1000;
const MAX_ROWS = 50000;

export const GET: RequestHandler = async ({ locals, url }) => {
	if (!locals.user) redirect(303, '/login');
	const a = exportArea(url.searchParams.get('area'));
	if (!a) error(400, 'Pick an area to download.');
	const rows: Record<string, unknown>[] = [];
	for (let from = 0; from < MAX_ROWS; from += PAGE) {
		const { data, error: e } = await locals.supabase
			.from(a.table)
			.select('*')
			.eq('user_id', locals.user.id)
			.order(a.order)
			.range(from, from + PAGE - 1);
		if (e || !data) error(503, "Couldn't read your data. Nothing is lost: try again in a moment.");
		rows.push(...(data as Record<string, unknown>[]));
		if (data.length < PAGE) break;
	}
	const day = await todayFor(locals.supabase);
	return new Response(rowsToCsv(rows), {
		headers: {
			'content-type': 'text/csv; charset=utf-8',
			'content-disposition': `attachment; filename="around-the-sun-${a.area}-${day}.csv"`,
			'cache-control': 'no-store'
		}
	});
};
