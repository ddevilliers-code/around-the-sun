import { redirect } from '@sveltejs/kit';
import type { Actions, PageServerLoad } from './$types';
import { sortDay } from '#lib/dump-sort.ts';
import { addDays } from '#lib/recurrence.ts';
import { TASK_COLUMNS, todayFor, type Task } from '#lib/server/tasks.ts';
import { dueRoutines, HABIT_COLUMNS, loadTicks, type Habit } from '#lib/server/habits.ts';
import { habitTickActions, loadCategories, taskActions, workActions } from '#lib/server/task-actions.ts';
import { loadBlocks } from '#lib/server/work.ts';
import { googleEventsFor } from '#lib/server/google/sync.ts';
import { shiftFrog, timedBlocks } from '#lib/work.ts';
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
	const [blocks, google] = await Promise.all([loadBlocks(db, today, today, today), googleEventsFor(db, today, today)]);
	const all = timing.apply((nearby.data ?? []).filter((t) => t.planned_for === today));
	// Work blocks with set times sit alongside events (in the strip and the timeline).
	const events = [
		...(eventsNear.data ?? []).filter((e) => e.day === today),
		...timedBlocks(blocks).map((b) => ({ ...b, title: `${b.title} (work)` })),
		// Google events (read-only copies) count as fixed time too.
		...google.filter((e) => e.starts && e.ends).map((e) => ({ ...e, starts: e.starts as string, ends: e.ends as string, title: `${e.title} (Google)` }))
	];
	const plan = (plansNear.data ?? []).find((p) => p.day === today);
	const wake = (plan?.wake ?? profile.data?.usual_wake ?? '07:00').slice(0, 5);
	const sleep = (plan?.sleep ?? profile.data?.usual_sleep ?? '22:00').slice(0, 5);

	// Habits due today, grouped into morning / midday / night.
	const routines = dueRoutines(habits.data ?? [], ticks, today);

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
		todo: sortDay(all.filter((t) => !t.is_frog && !t.done_at && !t.block_id)),
		blocks,
		nested: all.filter((t) => t.block_id).map((t) => ({ id: t.id, title: t.title, done_at: t.done_at, block_id: t.block_id as string })),
		// No frog picked? The day's shift stands in as the frog (spec: a booked shift is the frog).
		shiftFrog: shiftFrog(blocks, !!frog)?.id ?? null,
		done: all.filter((t) => !t.is_frog && t.done_at && !t.block_id),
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

export const actions: Actions = { ...taskActions, ...habitTickActions, ...workActions };
