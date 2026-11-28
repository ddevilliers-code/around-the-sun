import { redirect } from '@sveltejs/kit';
import type { Actions, PageServerLoad } from './$types';
import { compareDump, needsSorting } from '#lib/ranking.ts';
import { TASK_COLUMNS, todayFor, type Task } from '#lib/server/tasks.ts';
import { loadCategories, taskActions } from '#lib/server/task-actions.ts';
import { linkableGoals } from '#lib/server/goals.ts';
import { timingHistory } from '#lib/server/timers.ts';

export const load: PageServerLoad = async ({ locals }) => {
	if (!locals.user) redirect(303, '/login');
	const db = locals.supabase;
	// All three in one go (one wait instead of two).
	const [today, categories, open, goals, timing] = await Promise.all([
		todayFor(db),
		loadCategories(db),
		db.from('tasks').select(TASK_COLUMNS).is('deleted_at', null).is('done_at', null).returns<Task[]>(),
		linkableGoals(db),
		timingHistory(db)
	]);

	// Tasks on today or a later day live on those days. Unfinished tasks from
	// earlier days drop back into the Dump automatically.
	const inDump = timing.apply(open.data ?? []).filter((t) => !t.planned_for || t.planned_for < today);

	return {
		categories,
		goals,
		toSort: inDump.filter(needsSorting).sort((a, b) => a.created_at.localeCompare(b.created_at)),
		ranked: inDump.filter((t) => !needsSorting(t)).sort(compareDump)
	};
};

export const actions: Actions = taskActions;
