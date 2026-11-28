import { redirect } from '@sveltejs/kit';
import type { RequestHandler } from './$types';

// Where the emailed login link lands. Swaps the one-time code in the link for a
// login session, then always goes to the home page (never to an address taken
// from the link, so the link can't be used to send people elsewhere).
export const GET: RequestHandler = async ({ url, locals }) => {
	const code = url.searchParams.get('code');
	if (code) {
		const { error } = await locals.supabase.auth.exchangeCodeForSession(code);
		if (!error) redirect(303, '/');
	}
	redirect(303, '/login?error=link');
};
