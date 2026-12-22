// Starts Google's sign-in (batch C part 2). A one-time random "state" is kept in a
// short-lived cookie and checked when Google sends you back, so nobody else can
// slip their own Google account into your app.
import { redirect } from '@sveltejs/kit';
import { randomBytes } from 'node:crypto';
import type { RequestHandler } from './$types';
import { authUrl, googleConfig, GOOGLE_SIGN_IN_ORIGIN } from '#lib/server/google/client.ts';

export const GET: RequestHandler = async ({ locals, url, cookies }) => {
	if (!locals.user) redirect(303, '/login');
	const c = await googleConfig();
	if (!c) redirect(303, '/settings?google=not-set-up');
	const state = randomBytes(24).toString('hex');
	cookies.set('g_state', state, { path: '/settings/google', httpOnly: true, secure: url.protocol === 'https:', sameSite: 'lax', maxAge: 600 });
	// SvelteKit refuses to send a browser to an outside address unless it's named here: Google's sign-in, nothing else.
	redirect(303, authUrl(c, `${url.origin}/settings/google/callback`, state), { external: [GOOGLE_SIGN_IN_ORIGIN] });
};
