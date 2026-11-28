import { redirect } from '@sveltejs/kit';
import type { Actions, PageServerLoad } from './$types';
import { compareDump } from '#lib/ranking.ts';
import { TASK_COLUMNS, todayFor, type Task } from '#lib/server/tasks.ts';
import { loadCategories, taskActions } from '#lib/server/task-actions.ts';

function utcWindow(now = Date.now()): [string, string] {
	const day = (offset: number) => new Date(now + offset * 86_400_000).toISOString().slice(0, 10);
	return [day(-1), day(1)];
}

export const load: PageServerLoad = async ({ locals }) => {
	if (!locals.user) redirect(303, '/login');
	const db = locals.supabase;
	// All three in one go (one wait instead of two). Wherever the person lives,
	// their "today" is within a day of today's date in UTC, so fetch that
	// 3-day window and keep only their today.
	const [lo, hi] = utcWindow();
	const [today, categories, nearby] = await Promise.all([
		todayFor(db),
		loadCategories(db),
		db
			.from('tasks')
			.select(TASK_COLUMNS)
			.is('deleted_at', null)
			.gte('planned_for', lo)
			.lte('planned_for', hi)
			.returns<Task[]>()
	]);
	const all = (nearby.data ?? []).filter((t) => t.planned_for === today);

	return {
		today,
		categories,
		frog: all.find((t) => t.is_frog) ?? null,
		todo: all.filter((t) => !t.is_frog && !t.done_at).sort(compareDump),
		done: all.filter((t) => !t.is_frog && t.done_at)
	};
};

export const actions: Actions = taskActions;
