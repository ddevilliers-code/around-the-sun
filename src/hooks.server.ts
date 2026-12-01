import { createServerClient } from '@supabase/ssr';
import type { Handle } from '@sveltejs/kit/hooks';
import { PUBLIC_SUPABASE_URL, PUBLIC_SUPABASE_PUBLISHABLE_KEY } from '$app/env/public';
import { SECURITY_HEADERS } from '#lib/server/security.ts';

// Runs on every request: sets up a Supabase connection that acts as the
// logged-in person (via their login cookie), never as an all-powerful admin.
export const handle: Handle = async ({ event, resolve }) => {
	event.locals.supabase = createServerClient(PUBLIC_SUPABASE_URL, PUBLIC_SUPABASE_PUBLISHABLE_KEY, {
		cookies: {
			getAll: () => event.cookies.getAll(),
			setAll: (cookiesToSet, headers) => {
				for (const { name, value, options } of cookiesToSet) {
					// Batch E-0 (ADD-LATER 44): the login cookie is locked away from page
					// scripts (httpOnly). The app has no browser-side Supabase client, so
					// nothing in the page needs it, and a future bug couldn't leak your login.
					event.cookies.set(name, value, { ...options, path: '/', httpOnly: true, sameSite: 'lax' });
				}
				event.setHeaders(headers);
			}
		}
	});

	// getUser() asks Supabase to confirm the login is real, rather than trusting the cookie.
	const { data } = await event.locals.supabase.auth.getUser();
	event.locals.user = data.user ?? null;

	// Dark or light, from the person's setting (kept in a cookie so the very first
	// paint is already right: no flash of the wrong colours). An old "follow my phone"
	// setting shows as dark (Dave, 30 Nov 2026: four plain choices).
	const theme = event.cookies.get('theme') === 'light' ? 'light' : 'dark';
	const look = event.cookies.get('look') === 'clean' ? 'clean' : 'sci-fi';

	const response = await resolve(event, {
		filterSerializedResponseHeaders: (name) => name === 'content-range' || name === 'x-supabase-api-version',
		transformPageChunk: ({ html }) => html.replace('%around.theme%', theme).replace('%around.look%', look)
	});
	for (const [name, value] of Object.entries(SECURITY_HEADERS)) response.headers.set(name, value);
	return response;
};

