import { redirect } from '@sveltejs/kit';
import type { Actions, PageServerLoad } from './$types';
import { compareDump } from '#lib/ranking.ts';
import { TASK_COLUMNS, todayFor, type Task } from '#lib/server/tasks.ts';
import { loadCategories, taskActions } from '#lib/server/task-actions.ts';

export const load: PageServerLoad = async ({ locals }) => {
	if (!locals.user) redirect(303, '/login');
	const db = locals.supabase;
	const today = await todayFor(db);

	const [categories, onToday] = await Promise.all([
		loadCategories(db),
		db.from('tasks').select(TASK_COLUMNS).is('deleted_at', null).eq('planned_for', today).returns<Task[]>()
	]);
	const all = onToday.data ?? [];

	return {
		today,
		categories,
		frog: all.find((t) => t.is_frog) ?? null,
		todo: all.filter((t) => !t.is_frog && !t.done_at).sort(compareDump),
		done: all.filter((t) => !t.is_frog && t.done_at)
	};
};

export const actions: Actions = taskActions;
