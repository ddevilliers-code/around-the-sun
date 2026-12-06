// Focus mode (batch L-1, wish list 64 c): one task and its timer, nothing else.
// Done ticks it (the usual tick, repeats included) and goes back to Today.
import { error, fail, redirect } from '@sveltejs/kit';
import type { Actions, PageServerLoad } from './$types';
import { TASK_COLUMNS, tick, type Task } from '#lib/server/tasks.ts';
import { UUID } from '#lib/checks.ts';

export const load: PageServerLoad = async ({ locals, params }) => {
	if (!locals.user) redirect(303, '/login');
	if (!UUID.test(params.id)) error(404, 'Task not found.');
	const { data } = await locals.supabase.from('tasks').select(TASK_COLUMNS).eq('id', params.id).is('deleted_at', null).maybeSingle<Task>();
	if (!data) error(404, 'Task not found.');
	return { task: data };
};

export const actions: Actions = {
	// The id always comes from the address bar, never from the form.
	done: async ({ locals, params }) => {
		if (!locals.user) redirect(303, '/login');
		const r = await tick(locals.supabase, params.id ?? '');
		if (!r.ok) return fail(400, { message: r.message });
		redirect(303, '/today');
	}
};
