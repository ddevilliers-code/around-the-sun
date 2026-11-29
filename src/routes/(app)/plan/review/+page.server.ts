import { redirect } from '@sveltejs/kit';
import type { Actions, PageServerLoad } from './$types';
import { compareDump, needsSorting } from '#lib/ranking.ts';
import { TASK_COLUMNS, type Task } from '#lib/server/tasks.ts';
import { todayAndTomorrow } from '#lib/server/plan.ts';
import { loadCategories, planActions, taskActions } from '#lib/server/task-actions.ts';

// Nightly review, step 1: today's leftovers (unfinished tasks on today).
export const load: PageServerLoad = async ({ locals }) => {
	if (!locals.user) redirect(303, '/login');
	const db = locals.supabase;
	const { today } = await todayAndTomorrow(db);
	const [categories, leftovers, open] = await Promise.all([
		loadCategories(db),
		db
			.from('tasks')
			.select(TASK_COLUMNS)
			.is('deleted_at', null)
			.is('done_at', null)
			.eq('planned_for', today)
			.returns<Task[]>(),
		db.from('tasks').select(TASK_COLUMNS).is('deleted_at', null).is('done_at', null).returns<Task[]>()
	]);
	// Step 1: anything still unsorted (no category or rank), oldest first.
	const unsorted = (open.data ?? []).filter(needsSorting).sort((a, b) => a.created_at.localeCompare(b.created_at));
	return {
		today,
		categories,
		unsorted,
		leftovers: (leftovers.data ?? []).filter((t) => !needsSorting(t)).sort(compareDump)
	};
};

export const actions: Actions = { ...taskActions, ...planActions };
