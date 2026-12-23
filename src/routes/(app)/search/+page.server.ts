// Batch Q-2: the search results. Read-only: there are no actions here on purpose.
// Batch Y-1: the app's own places that match come with them (a plain list, matched in code).
import { redirect } from '@sveltejs/kit';
import type { PageServerLoad } from './$types';
import { cleanQuery, SEARCH_MIN } from '#lib/search.ts';
import { findPlaces } from '#lib/search-places.ts';
import { searchAll } from '#lib/server/search.ts';

export const load: PageServerLoad = async ({ locals, url }) => {
	if (!locals.user) redirect(303, '/login');
	const q = cleanQuery(url.searchParams.get('q'));
	const found = q.length >= SEARCH_MIN ? await searchAll(locals.supabase, q) : { groups: [], couldNotLoad: [] };
	return { q, tooShort: q.length > 0 && q.length < SEARCH_MIN, places: findPlaces(q), ...found };
};
