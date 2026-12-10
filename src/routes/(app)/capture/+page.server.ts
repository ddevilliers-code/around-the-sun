// Batch O-3 (Dave, 11 Dec 2026): Capture, the first stage. One box and the mic; what you
// dump lands in To sort with the app's suggestions, and this screen shows only what still
// needs you. The work is done by the same actions as the Plan screen (nothing new can
// happen here that couldn't there).
import { redirect } from '@sveltejs/kit';
import type { PageServerLoad } from './$types';
import { needsSorting } from '#lib/ranking.ts';
import { TASK_COLUMNS, todayFor, type Task } from '#lib/server/tasks.ts';
import { loadCategories, loadCategoryUse } from '#lib/server/task-actions.ts';
import { timingHistory } from '#lib/server/timers.ts';
import { linkableGoals } from '#lib/server/goals.ts';
import { budget } from '#lib/server/ai/claude.ts';
import { loadTracker } from '#lib/server/load.ts';
import { dumpShelf } from '#lib/focus-helpers.ts';
import { captureSummary } from '#lib/capture.ts';

export { actions } from '../plan/+page.server.ts';

export const load: PageServerLoad = async ({ locals }) => {
	if (!locals.user) redirect(303, '/login');
	const db = locals.supabase;
	const track = loadTracker();
	const [today, categories, openRead, timing, goals, ai, used] = await Promise.all([
		todayFor(db),
		loadCategories(db, track),
		db.from('tasks').select(TASK_COLUMNS).is('deleted_at', null).is('done_at', null).returns<Task[]>(),
		timingHistory(db),
		linkableGoals(db),
		budget(db),
		loadCategoryUse(db)
	]);
	const open = track.rows(openRead, 'To sort');
	const unsorted = timing
		.apply(open)
		.filter((t) => (!t.planned_for || t.planned_for < today) && needsSorting(t) && dumpShelf(t) === 'dump')
		.sort((a, b) => a.created_at.localeCompare(b.created_at));
	return {
		today,
		categories,
		used,
		goals,
		ai: { on: ai.capUsd > 0, percent: ai.percent, resetsOn: ai.resetsOn },
		unsorted,
		summary: captureSummary(unsorted),
		backlogCount: open.filter((t) => !needsSorting(t)).length,
		couldNotLoad: track.list
	};
};
