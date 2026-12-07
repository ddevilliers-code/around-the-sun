// Settings → Recently deleted (batch L-2): your deleted tasks and events, with Restore.
// After 90 days they're removed for good (src/lib/server/deleted.ts; the database enforces it).
import { redirect } from '@sveltejs/kit';
import type { Actions, PageServerLoad } from './$types';
import { loadDeleted, restoreDeleted } from '#lib/server/deleted.ts';
import { formAction } from '#lib/server/form-action.ts';
import { DEFAULT_TIME_ZONE } from '#lib/days.ts';

export const load: PageServerLoad = async ({ locals }) => {
	if (!locals.user) redirect(303, '/login');
	// Batch M-0: dates in your own time zone.
	const [items, prof] = await Promise.all([loadDeleted(locals.supabase), locals.supabase.from('profiles').select('time_zone').maybeSingle()]);
	return { items, timeZone: (prof.data?.time_zone as string | undefined) ?? DEFAULT_TIME_ZONE };
};

export const actions: Actions = {
	restore: formAction(restoreDeleted)
};
