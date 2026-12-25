// Batch O-3 (Dave, 11 Dec 2026): the week board. Backlog · This week · Today · Done.
// You pull tasks across by button. Nothing moves by itself: last week's unfinished tasks
// wait in "Left from last week" until you say keep or backlog.
import { redirect } from '@sveltejs/kit';
import type { Actions, PageServerLoad } from './$types';
import { compareDump, needsSorting } from '#lib/ranking.ts';
import { sortDay } from '#lib/dump-sort.ts';
import { freeMinutes, habitBlocks, habitTimesOf } from '#lib/load-check.ts';
import { HABIT_COLUMNS, inOrder, loadSkips, loadTicks, type Habit } from '#lib/server/habits.ts';
import { addDays, weekStart } from '#lib/recurrence.ts';
import { TASK_COLUMNS, todayFor, type Task } from '#lib/server/tasks.ts';
import { EVENT_COLUMNS, type EventRow } from '#lib/server/plan.ts';
import { loadCategories, taskActions, weekActions } from '#lib/server/task-actions.ts';
import { loadBlocks } from '#lib/server/work.ts';
import { googleEventsFor, googleState } from '#lib/server/google/sync.ts';
import { lengthBlocks, timedBlocks } from '#lib/work.ts';
import { timingHistory } from '#lib/server/timers.ts';
import { loadTracker } from '#lib/server/load.ts';
import { dumpShelf } from '#lib/focus-helpers.ts';
import { boardColumns, habitsByDay, weekHours } from '#lib/week-board.ts';
import { waitsToSort } from '#lib/capture.ts';

export const load: PageServerLoad = async ({ locals }) => {
	if (!locals.user) redirect(303, '/login');
	const db = locals.supabase;
	const today = await todayFor(db);
	const week = weekStart(today);
	const weekEnd = addDays(week, 6);
	const track = loadTracker();

	const [categories, openRead, doneRead, timing, eventsRead, plansRead, profile, blocks, google, habitsRead, ticks, googleSync, skips] = await Promise.all([
		loadCategories(db, track),
		db.from('tasks').select(TASK_COLUMNS).is('deleted_at', null).is('done_at', null).returns<Task[]>(),
		db.from('tasks').select(TASK_COLUMNS).is('deleted_at', null).not('done_at', 'is', null).gte('done_at', `${addDays(week, -1)}T00:00:00Z`).order('done_at', { ascending: false }).limit(200).returns<Task[]>(),
		timingHistory(db),
		db.from('events').select(EVENT_COLUMNS).is('deleted_at', null).gte('day', today).lte('day', weekEnd).returns<EventRow[]>(),
		db.from('day_plans').select('day, wake, sleep').gte('day', today).lte('day', weekEnd),
		db.from('profiles').select('usual_wake, usual_sleep, morning_habits_at, midday_habits_at, night_habits_at').maybeSingle(),
		loadBlocks(db, today, weekEnd, today, track),
		googleEventsFor(db, today, weekEnd),
		db.from('habits').select(HABIT_COLUMNS).eq('active', true).returns<Habit[]>(),
		loadTicks(db, week, weekEnd, track),
		googleState(db),
		loadSkips(db, today, weekEnd, track)
	]);
	const open = timing.apply(track.rows(openRead, 'tasks').filter((t) => dumpShelf(t) === 'dump'));
	const doneRows = track.rows(doneRead, 'done tasks');
	const events = track.rows(eventsRead, 'events');
	const plans = track.rows(plansRead, 'day plans');

	const cols = boardColumns(open, doneRows, today);

	// Free hours from today to Sunday: awake time minus fixed events, timed work blocks and
	// (batch Q-1) the habits due each day: their blocks come out of free time like an event,
	// and a routine with no set time comes off as plain minutes. Each habit is counted once.
	const habitDays = habitsByDay(inOrder(track.rows(habitsRead, 'habits')), ticks, today, weekEnd, skips);
	const habitTimes = habitTimesOf(profile.data);
	let free = 0;
	let habitMinutes = 0;
	for (let day = today; day <= weekEnd; day = addDays(day, 1)) {
		const plan = plans.find((p) => p.day === day);
		const wake = (plan?.wake ?? profile.data?.usual_wake ?? '07:00').slice(0, 5);
		const sleep = (plan?.sleep ?? profile.data?.usual_sleep ?? '22:00').slice(0, 5);
		const dayBlocks = blocks.filter((b) => b.day === day);
		const fixed = [
			...events.filter((e) => e.day === day),
			...timedBlocks(dayBlocks),
			...google.filter((e) => e.day === day && e.starts && e.ends).map((e) => ({ starts: e.starts as string, ends: e.ends as string }))
		];
		const habitDay = habitBlocks(
			(habitDays.get(day) ?? []).map((h) => ({ name: h.name, routine: h.routine, minutes: h.allowance_minutes, ticked: false, at: h.at_time })),
			habitTimes
		);
		const before = freeMinutes(wake, sleep, fixed);
		const after = freeMinutes(wake, sleep, [...fixed, ...habitDay.blocks]) - habitDay.untimedMinutes;
		habitMinutes += before - after;
		free += after - lengthBlocks(dayBlocks).reduce((n, b) => n + (b.estimate_minutes ?? 0), 0);
	}
	const picked = [...cols.week, ...cols.today];

	return {
		today,
		googleDue: !!googleSync?.due,
		week,
		weekEnd,
		categories,
		backlog: cols.backlog.filter((t) => !needsSorting(t)).sort(compareDump),
		toSort: cols.backlog.filter((t) => needsSorting(t)).length,
		// Batch Z-2: everything waiting in Capture's To sort list (the same rule as that list).
		toSortAll: open.filter((t) => waitsToSort(t, today)).length,
		leftover: cols.leftover,
		thisWeek: cols.week,
		onToday: sortDay(cols.today),
		done: cols.done.map((t) => ({ id: t.id, title: t.title })),
		hours: weekHours(picked.map((t) => ({ minutes: t.estimate.minutes, guessed: t.estimate.source === 'default' })), Math.max(0, free)),
		habitMinutes,
		couldNotLoad: track.list
	};
};

export const actions: Actions = { ...taskActions, ...weekActions };
