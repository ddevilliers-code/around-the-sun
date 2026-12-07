import { fail, redirect, type Cookies } from '@sveltejs/kit';
import { PUBLIC_SUPABASE_PUBLISHABLE_KEY, PUBLIC_SUPABASE_URL } from '$app/env/public';
import type { Actions, PageServerLoad } from './$types';
import { cleanEmail, loginWithLink, loginWithTokens, sendLoginLink, pinLocked, pinLogin, readPastedLink, serverPepper as pepper } from '#lib/server/login.ts';

// Batch L-3: the email is remembered on this device so the PIN is all you type.
const EMAIL_COOKIE = 'login_email';
const rememberEmail = (cookies: Cookies, email: string, secure: boolean) =>
	cookies.set(EMAIL_COOKIE, email, { path: '/login', httpOnly: true, secure, sameSite: 'lax', maxAge: 60 * 60 * 24 * 400 });

export const load: PageServerLoad = async ({ locals, url, cookies }) => {
	if (locals.user) redirect(303, '/');
	const email = cookies.get(EMAIL_COOKIE) ?? '';
	const pinOn = !!(await pepper());
	return {
		linkFailed: url.searchParams.has('error'),
		pinOn,
		email,
		locked: pinOn && email ? await pinLocked(locals.supabase, email) : false
	};
};

export const actions: Actions = {
	// Emails a one-time login link (Supabase's standard magic link email).
	// Never creates new accounts: only people added by the owner (or the test
	// script) can log in.
	sendLink: async ({ request, locals, url, cookies }) => {
		const email = cleanEmail((await request.formData()).get('email'));
		if (!email.includes('@')) return fail(400, { email, error: 'Please enter an email address.', locked: false });

		// A link that can be pasted into the installed app (see sendLoginLink). Always this
		// app's own callback page, never an address from the request.
		const { error } = await sendLoginLink(PUBLIC_SUPABASE_URL, PUBLIC_SUPABASE_PUBLISHABLE_KEY, email, `${url.origin}/auth/callback`);
		if (error?.status === 429) {
			// Supabase's free email sending allows only a few emails an hour: nothing was sent.
			return fail(429, { email, error: 'No email sent: too many login emails in the last hour (Supabase’s limit). Paste the link from your newest login email, or try again in an hour.', locked: false });
		}
		if (error && (error.status ?? 500) >= 500) {
			return fail(500, { email, error: 'Could not send a link right now. Try again in a few minutes.', locked: false });
		}
		rememberEmail(cookies, email, url.protocol === 'https:');
		// Same reply whether or not the account exists, so the page can't be used
		// to find out who has an account.
		return { email, linkSent: true };
	},

	// Batch L-3: email + 4-digit PIN. 3 wrong tries lock it until an email link login.
	pin: async ({ request, locals, url, cookies }) => {
		const f = await request.formData();
		const email = cleanEmail(f.get('email'));
		const key = await pepper();
		if (!key) return fail(400, { email, error: 'PIN login isn’t set up yet. Use an email link.', locked: false });
		const r = await pinLogin(locals.supabase, key, email, f.get('pin'));
		if (!r.ok) return fail(400, { email, error: r.message, locked: r.locked });
		rememberEmail(cookies, email, url.protocol === 'https:');
		redirect(303, '/');
	},

	// The emailed link opened in this browser: log this browser in (see loginWithTokens).
	session: async ({ request, locals }) => {
		const f = await request.formData();
		if (!(await loginWithTokens(locals.supabase, f.get('access_token'), f.get('refresh_token')))) {
			return fail(400, { pasteError: 'That link didn’t work. It may be used already or over an hour old. Ask for a new one.' });
		}
		redirect(303, '/');
	},

	// Batch L-3: paste the link from the email, so the installed app logs in (not the browser).
	paste: async ({ request, locals, url }) => {
		const link = readPastedLink((await request.formData()).get('link'), PUBLIC_SUPABASE_URL, url.origin);
		if (!link) return fail(400, { pasteError: 'That doesn’t look like a login link from Around the Sun’s email. Copy the whole link and try again.' });
		if (!(await loginWithLink(locals.supabase, link))) {
			return fail(400, { pasteError: 'That link didn’t work. It may be used already or over an hour old. Ask for a new link from this app, then paste it here.' });
		}
		redirect(303, '/');
	}
};
