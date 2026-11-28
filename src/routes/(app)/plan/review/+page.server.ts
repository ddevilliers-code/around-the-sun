import { redirect } from '@sveltejs/kit';
import type { Actions, PageServerLoad } from './$types';
import { compareDump } from '#lib/ranking.ts';
import { TASK_COLUMNS, type Task } from '#lib/server/tasks.ts';
import { todayAndTomorrow } from '#lib/server/plan.ts';
import { loadCategories, planActions, taskActions } from '#lib/server/task-actions.ts';

// Nightly review, step 1: today's leftovers (unfinished tasks on today).
export const load: PageServerLoad = async ({ locals }) => {
	if (!locals.user) redirect(303, '/login');
	const db = locals.supabase;
	const { today } = await todayAndTomorrow(db);
	const [categories, leftovers] = await Promise.all([
		loadCategories(db),
		db
			.from('tasks')
			.select(TASK_COLUMNS)
			.is('deleted_at', null)
			.is('done_at', null)
			.eq('planned_for', today)
			.returns<Task[]>()
	]);
	return { today, categories, leftovers: (leftovers.data ?? []).sort(compareDump) };
};

export const actions: Actions = { ...taskActions, ...planActions };
