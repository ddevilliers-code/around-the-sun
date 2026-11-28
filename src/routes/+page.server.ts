import { redirect } from '@sveltejs/kit';
import type { PageServerLoad } from './$types';

export const load: PageServerLoad = async ({ locals }) => {
	if (!locals.user) redirect(303, '/login');

	// Row-level security means this can only ever return the logged-in person's own row.
	const { data: profile } = await locals.supabase
		.from('profiles')
		.select('display_name')
		.maybeSingle();

	return { email: locals.user.email, displayName: profile?.display_name ?? null };
};
