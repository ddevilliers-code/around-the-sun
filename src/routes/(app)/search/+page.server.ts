// Batch Q-2: the search results. Read-only: there are no actions here on purpose.
import { redirect } from '@sveltejs/kit';
import type { PageServerLoad } from './$types';
import { cleanQuery, SEARCH_MIN } from '#lib/search.ts';
import { searchAll } from '#lib/server/search.ts';

export const load: PageServerLoad = async ({ locals, url }) => {
	if (!locals.user) redirect(303, '/login');
	const q = cleanQuery(url.searchParams.get('q'));
	const found = q.length >= SEARCH_MIN ? await searchAll(locals.supabase, q) : { groups: [], couldNotLoad: [] };
	return { q, tooShort: q.length > 0 && q.length < SEARCH_MIN, ...found };
};
