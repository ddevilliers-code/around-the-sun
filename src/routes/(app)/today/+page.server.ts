import { redirect } from '@sveltejs/kit';
import type { Actions, PageServerLoad } from './$types';
import { compareDump } from '#lib/ranking.ts';
import { ROUTINES } from '#lib/habit-library.ts';
import { addDays, habitDueOn, weekStart } from '#lib/recurrence.ts';
import { TASK_COLUMNS, todayFor, type Task } from '#lib/server/tasks.ts';
import { HABIT_COLUMNS, loadTicks, type Habit } from '#lib/server/habits.ts';
import { habitTickActions, loadCategories, taskActions } from '#lib/server/task-actions.ts';

function utcWindow(now = Date.now()): [string, string] {
	const day = (offset: number) => new Date(now + offset * 86_400_000).toISOString().slice(0, 10);
	return [day(-1), day(1)];
}

export const load: PageServerLoad = async ({ locals }) => {
	if (!locals.user) redirect(303, '/login');
	const db = locals.supabase;
	// Everything in one go (one wait instead of several). Wherever the person
	// lives, their "today" is within a day of today's date in UTC, so fetch a
	// window around it and keep only their today (and this week for habits).
	const [lo, hi] = utcWindow();
	const [today, categories, nearby, habits, ticks] = await Promise.all([
		todayFor(db),
		loadCategories(db),
		db
			.from('tasks')
			.select(TASK_COLUMNS)
			.is('deleted_at', null)
			.gte('planned_for', lo)
			.lte('planned_for', hi)
			.returns<Task[]>(),
		db.from('habits').select(HABIT_COLUMNS).eq('active', true).order('created_at').returns<Habit[]>(),
		loadTicks(db, addDays(lo, -7), hi)
	]);
	const all = (nearby.data ?? []).filter((t) => t.planned_for === today);

	// Habits due today, grouped into morning / midday / night.
	const ws = weekStart(today);
	const weekTicks = ticks.filter((t) => t.day >= ws && t.day <= today);
	const dueHabits = (habits.data ?? [])
		.map((h) => {
			const mine = weekTicks.filter((t) => t.habit_id === h.id);
			return {
				habit: h,
				rating: mine.find((t) => t.day === today)?.rating ?? null,
				due: habitDueOn(h, today, mine.map((t) => t.day))
			};
		})
		.filter((x) => x.due);
	const routines = ROUTINES.map((r) => ({
		...r,
		habits: dueHabits.filter((x) => x.habit.routine === r.value).map(({ habit, rating }) => ({ habit, rating }))
	})).filter((r) => r.habits.length > 0);

	return {
		today,
		categories,
		frog: all.find((t) => t.is_frog) ?? null,
		todo: all.filter((t) => !t.is_frog && !t.done_at).sort(compareDump),
		done: all.filter((t) => !t.is_frog && t.done_at),
		routines,
		hasHabits: (habits.data ?? []).length > 0
	};
};

export const actions: Actions = { ...taskActions, ...habitTickActions };
