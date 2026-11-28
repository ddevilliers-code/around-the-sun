import { fail, redirect } from '@sveltejs/kit';
import type { Actions, PageServerLoad } from './$types';

export const load: PageServerLoad = ({ locals }) => {
	if (locals.user) redirect(303, '/');
};

export const actions: Actions = {
	// Step 1: email a one-time code. Never creates new accounts: only people
	// added by the owner (or the test script) can log in.
	sendCode: async ({ request, locals }) => {
		const email = String((await request.formData()).get('email') ?? '').trim().toLowerCase();
		if (!email.includes('@')) return fail(400, { email, error: 'Please enter an email address.' });

		const { error } = await locals.supabase.auth.signInWithOtp({
			email,
			options: { shouldCreateUser: false }
		});
		// Same message whether or not the account exists, so the page can't be used
		// to find out who has an account.
		if (error?.status === 429) {
			return fail(429, { email, error: 'Too many codes asked for. Wait a few minutes, then try again.' });
		}
		if (error && (error.status ?? 500) >= 500) {
			return fail(500, { email, error: 'Could not send a code right now. Try again in a few minutes.' });
		}
		return { email, codeSent: true };
	},

	// Step 2: check the code from the email.
	verifyCode: async ({ request, locals }) => {
		const form = await request.formData();
		const email = String(form.get('email') ?? '').trim().toLowerCase();
		const token = String(form.get('code') ?? '').replace(/\s/g, '');

		const { error } = await locals.supabase.auth.verifyOtp({ email, token, type: 'email' });
		if (error) return fail(400, { email, codeSent: true, error: 'That code didn’t work. Check it, or ask for a new one.' });
		redirect(303, '/');
	}
};
