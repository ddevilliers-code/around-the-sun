import { createServerClient } from '@supabase/ssr';
import type { Handle } from '@sveltejs/kit/hooks';
import { PUBLIC_SUPABASE_URL, PUBLIC_SUPABASE_PUBLISHABLE_KEY } from '$app/env/public';
import { SECURITY_HEADERS } from '#lib/server/security.ts';
import { PARTS, parseParts, partsAttributes, partsFromOld } from '#lib/appearance.ts';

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

	// The look (batch O-1): the person's mix of parts, kept in a cookie so the very first
	// paint is already right (no flash of the wrong colours). Only known choices ever reach
	// the page: anything else in the cookie falls back to the default mix. Someone who has
	// never picked gets Lumen (or its light twin if their old look was a light one).
	const parts = parseParts(event.cookies.get('parts'), partsFromOld(event.cookies.get('theme')));
	const look = Object.entries(partsAttributes(parts))
		.map(([k, v]) => `data-${k}="${v}"`)
		.join(' ');
	const bg = PARTS.base.options.find((o) => o.value === parts.base)?.bg ?? '#070d0a';

	const response = await resolve(event, {
		filterSerializedResponseHeaders: (name) => name === 'content-range' || name === 'x-supabase-api-version',
		transformPageChunk: ({ html }) => html.replace('%around.look%', look).replace('%around.bg%', bg)
	});
	for (const [name, value] of Object.entries(SECURITY_HEADERS)) response.headers.set(name, value);
	return response;
};

