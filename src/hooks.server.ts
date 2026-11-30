import { createServerClient } from '@supabase/ssr';
import type { Handle } from '@sveltejs/kit/hooks';
import { PUBLIC_SUPABASE_URL, PUBLIC_SUPABASE_PUBLISHABLE_KEY } from '$app/env/public';

// Runs on every request: sets up a Supabase connection that acts as the
// logged-in person (via their login cookie), never as an all-powerful admin.
export const handle: Handle = async ({ event, resolve }) => {
	event.locals.supabase = createServerClient(PUBLIC_SUPABASE_URL, PUBLIC_SUPABASE_PUBLISHABLE_KEY, {
		cookies: {
			getAll: () => event.cookies.getAll(),
			setAll: (cookiesToSet, headers) => {
				for (const { name, value, options } of cookiesToSet) {
					event.cookies.set(name, value, { ...options, path: '/' });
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

	return resolve(event, {
		filterSerializedResponseHeaders: (name) => name === 'content-range' || name === 'x-supabase-api-version',
		transformPageChunk: ({ html }) => html.replace('%around.theme%', theme).replace('%around.look%', look)
	});
};
