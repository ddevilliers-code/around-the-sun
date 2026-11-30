import { redirect } from '@sveltejs/kit';
import type { Actions, PageServerLoad } from './$types';
import { sortDay } from '#lib/dump-sort.ts';
import { ROUTINES } from '#lib/habit-library.ts';
import { addDays, habitDueOn, weekStart } from '#lib/recurrence.ts';
import { TASK_COLUMNS, todayFor, type Task } from '#lib/server/tasks.ts';
import { HABIT_COLUMNS, loadTicks, type Habit } from '#lib/server/habits.ts';
import { habitTickActions, loadCategories, taskActions } from '#lib/server/task-actions.ts';
import { EVENT_COLUMNS, type EventRow } from '#lib/server/plan.ts';
import { linkableGoals } from '#lib/server/goals.ts';
import { habitMinutesOn, habitRunsSince, timingHistory } from '#lib/server/timers.ts';
import { DEFAULT_TIME_ZONE } from '#lib/days.ts';
import { timeline } from '#lib/load-check.ts';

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
	const [today, categories, nearby, habits, ticks, eventsNear, plansNear, profile, goals, timing, habitRuns] = await Promise.all([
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
		loadTicks(db, addDays(lo, -7), hi),
		db.from('events').select(EVENT_COLUMNS).is('deleted_at', null).gte('day', lo).lte('day', hi).returns<EventRow[]>(),
		db.from('day_plans').select('day, wake, sleep, confirmed_at').gte('day', lo).lte('day', hi),
		db.from('profiles').select('usual_wake, usual_sleep, time_zone').maybeSingle(),
		linkableGoals(db),
		timingHistory(db),
		habitRunsSince(db, `${addDays(lo, -1)}T00:00:00Z`)
	]);
	const all = timing.apply((nearby.data ?? []).filter((t) => t.planned_for === today));
	const events = (eventsNear.data ?? []).filter((e) => e.day === today);
	const plan = (plansNear.data ?? []).find((p) => p.day === today);
	const wake = (plan?.wake ?? profile.data?.usual_wake ?? '07:00').slice(0, 5);
	const sleep = (plan?.sleep ?? profile.data?.usual_sleep ?? '22:00').slice(0, 5);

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

	const frog = all.find((t) => t.is_frog) ?? null;
	const habitMinutes = habitMinutesOn(habitRuns, today, profile.data?.time_zone ?? DEFAULT_TIME_ZONE);
	return {
		today,
		categories,
		goals,
		habitMinutes,
		// Light nudge: the goal today's frog works towards, if any.
		frogGoal: frog?.goal_id ? (goals.find((g) => g.id === frog.goal_id)?.title ?? null) : null,
		frog: all.find((t) => t.is_frog) ?? null,
		todo: sortDay(all.filter((t) => !t.is_frog && !t.done_at)),
		done: all.filter((t) => !t.is_frog && t.done_at),
		routines,
		hasHabits: (habits.data ?? []).length > 0,
		timeline: events.length ? timeline(wake, sleep, events) : [],
		// For the day-blocks strip.
		wake,
		sleep,
		events: events.map((e) => ({ title: e.title, starts: e.starts, ends: e.ends })),
		timeZone: profile.data?.time_zone ?? DEFAULT_TIME_ZONE,
		// Sunday: the weekly review is waiting (a gentle glow, no alert).
		isSunday: new Date(`${today}T00:00:00Z`).getUTCDay() === 0,
		plannedLastNight: !!plan?.confirmed_at
	};
};

export const actions: Actions = { ...taskActions, ...habitTickActions };
