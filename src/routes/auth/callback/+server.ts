import { redirect } from '@sveltejs/kit';
import type { EmailOtpType } from '@supabase/supabase-js';
import type { RequestHandler } from './$types';

const LINK_TYPES: EmailOtpType[] = ['magiclink', 'email', 'signup', 'invite', 'recovery', 'email_change'];

// Where the emailed login link lands. Swaps what's in the link for a login
// session, then ALWAYS ends on '/' (logged in) or '/login?error=link'.
// It never goes to an address taken from the link, so the link can't be used
// to send people somewhere else.
export const GET: RequestHandler = async ({ url, locals }) => {
	const code = url.searchParams.get('code');
	const tokenHash = url.searchParams.get('token_hash');
	const type = url.searchParams.get('type') as EmailOtpType | null;

	// Supabase reports expired or already-used links with ?error=...
	if (!url.searchParams.has('error')) {
		if (code) {
			const { error } = await locals.supabase.auth.exchangeCodeForSession(code);
			if (!error) redirect(303, '/');
		} else if (tokenHash && type && LINK_TYPES.includes(type)) {
			const { error } = await locals.supabase.auth.verifyOtp({ token_hash: tokenHash, type });
			if (!error) redirect(303, '/');
		}
	}

	redirect(303, '/login?error=link');
};
