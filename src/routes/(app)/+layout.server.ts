import { redirect } from '@sveltejs/kit';
import type { LayoutServerLoad } from './$types';
import { runningTimer } from '#lib/server/timers.ts';

// Every screen inside the menu needs a logged-in person.
// (Each page's own load and actions also check, so nothing relies on this alone.)
// Also loads the running timer for the bar at the top of every screen.
export const load: LayoutServerLoad = async ({ locals }) => {
	if (!locals.user) redirect(303, '/login');
	return { timer: await runningTimer(locals.supabase) };
};
