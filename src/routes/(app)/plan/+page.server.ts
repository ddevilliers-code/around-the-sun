import { redirect } from '@sveltejs/kit';
import type { Actions, PageServerLoad } from './$types';
import { compareDump, needsSorting } from '#lib/ranking.ts';
import { freeMinutes, loadCheck } from '#lib/load-check.ts';
import { addDays, habitDueOn, weekStart } from '#lib/recurrence.ts';
import { TASK_COLUMNS, type Task } from '#lib/server/tasks.ts';
import { HABIT_COLUMNS, loadTicks, type Habit } from '#lib/server/habits.ts';
import { dayInfo, eventsOn, todayAndTomorrow } from '#lib/server/plan.ts';
import { loadCategories, planActions, taskActions } from '#lib/server/task-actions.ts';
import { timingHistory } from '#lib/server/timers.ts';

export const load: PageServerLoad = async ({ locals, url }) => {
	if (!locals.user) redirect(303, '/login');
	const db = locals.supabase;
	const { today, tomorrow } = await todayAndTomorrow(db);
	const which = url.searchParams.get('day') === 'tomorrow' ? 'tomorrow' : 'today';
	const day = which === 'today' ? today : tomorrow;

	const [categories, info, events, onDay, open, habits, ticks, timing] = await Promise.all([
		loadCategories(db),
		dayInfo(db, day),
		eventsOn(db, day),
		db.from('tasks').select(TASK_COLUMNS).is('deleted_at', null).eq('planned_for', day).returns<Task[]>(),
		db.from('tasks').select(TASK_COLUMNS).is('deleted_at', null).is('done_at', null).returns<Task[]>(),
		db.from('habits').select(HABIT_COLUMNS).eq('active', true).returns<Habit[]>(),
		loadTicks(db, weekStart(day), day),
		timingHistory(db)
	]);

	const dayTasks = timing.apply(onDay.data ?? []);
	// The Dump: same as the Dump screen's ranked list (sorted items not on today or later).
	const dump = timing.apply(open.data ?? [])
		.filter((t) => (!t.planned_for || t.planned_for < today) && !needsSorting(t))
		.sort(compareDump);
	// Unsorted items show in the Dump column too, marked "needs sorting": the ← asks two quick questions first.
	const unsorted = (open.data ?? [])
		.filter((t) => (!t.planned_for || t.planned_for < today) && needsSorting(t))
		.sort((a, b) => a.created_at.localeCompare(b.created_at));

	// Load check: unfinished tasks on the day + time allowances of habits due that day.
	const dueHabits = (habits.data ?? []).filter((h) =>
		habitDueOn(h, day, ticks.filter((t) => t.habit_id === h.id && t.day >= weekStart(day)).map((t) => t.day))
	);
	const free = freeMinutes(info.wake, info.sleep, events);
	const check = loadCheck(
		free,
		// Uses the best estimate for each: you set → learned → 30-min default (still labelled).
		dayTasks.filter((t) => !t.done_at).map((t) => ({ estimate_minutes: t.estimate.source === 'default' ? null : t.estimate.minutes })),
		dueHabits.map((h) => h.allowance_minutes ?? 0)
	);

	return {
		which,
		day,
		today,
		tomorrow,
		yesterdayOfDay: addDays(day, -1),
		categories,
		info,
		events,
		dayTasks: dayTasks.filter((t) => !t.done_at).sort(compareDump),
		doneCount: dayTasks.filter((t) => t.done_at).length,
		dump,
		unsorted,
		habitCount: dueHabits.length,
		check
	};
};

export const actions: Actions = { ...taskActions, ...planActions };
