import { fail, redirect } from '@sveltejs/kit';
import type { Actions, PageServerLoad } from './$types';

export const load: PageServerLoad = ({ locals, url }) => {
	if (locals.user) redirect(303, '/');
	return { linkFailed: url.searchParams.has('error') };
};

export const actions: Actions = {
	// Emails a one-time login link (Supabase's standard magic link email).
	// Never creates new accounts: only people added by the owner (or the test
	// script) can log in.
	sendLink: async ({ request, locals, url }) => {
		const email = String((await request.formData()).get('email') ?? '')
			.trim()
			.toLowerCase();
		if (!email.includes('@')) return fail(400, { email, error: 'Please enter an email address.' });

		const { error } = await locals.supabase.auth.signInWithOtp({
			email,
			options: {
				shouldCreateUser: false,
				// Always this app's own callback page, never an address from the request.
				emailRedirectTo: `${url.origin}/auth/callback`
			}
		});
		if (error?.status === 429) {
			return fail(429, { email, error: 'Too many links asked for. Wait a few minutes, then try again.' });
		}
		if (error && (error.status ?? 500) >= 500) {
			return fail(500, { email, error: 'Could not send a link right now. Try again in a few minutes.' });
		}
		// Same reply whether or not the account exists, so the page can't be used
		// to find out who has an account.
		return { email, linkSent: true };
	}
};
