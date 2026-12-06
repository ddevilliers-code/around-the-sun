// Settings → Recently deleted (batch L-2): your deleted tasks and events, with Restore.
// After 90 days they're removed for good (src/lib/server/deleted.ts; the database enforces it).
import { redirect } from '@sveltejs/kit';
import type { Actions, PageServerLoad } from './$types';
import { loadDeleted, restoreDeleted } from '#lib/server/deleted.ts';
import { formAction } from '#lib/server/form-action.ts';

export const load: PageServerLoad = async ({ locals }) => {
	if (!locals.user) redirect(303, '/login');
	return { items: await loadDeleted(locals.supabase) };
};

export const actions: Actions = {
	restore: formAction(restoreDeleted)
};
