// Batch Y-1 (Dave, 24 Dec 2026: search "should autofill based on what I'm typing"): the short
// list under the search box. The same lookups as the search screen, as you and yours only
// (the database's per-person rules), cut to a few lines. Read only: it changes nothing,
// keeps nothing you typed, and is never stored by the browser.
import { error, json } from '@sveltejs/kit';
import type { RequestHandler } from './$types';
import { SEARCH_MIN, cleanQuery, suggestFrom } from '#lib/search.ts';
import { searchAll } from '#lib/server/search.ts';

export const GET: RequestHandler = async ({ locals, url }) => {
	if (!locals.user) error(401, 'Not signed in.');
	const q = cleanQuery(url.searchParams.get('q'));
	const found = q.length >= SEARCH_MIN ? await searchAll(locals.supabase, q) : { groups: [] };
	return json({ q, things: suggestFrom(found.groups) }, { headers: { 'cache-control': 'no-store' } });
};
