import { redirect } from '@sveltejs/kit';
import type { Actions, PageServerLoad } from './$types';
import { sortDay } from '#lib/dump-sort.ts';
import { addDays, weekStart } from '#lib/recurrence.ts';
import { TASK_COLUMNS, todayFor, type Task } from '#lib/server/tasks.ts';
import { dueRoutines, habitDayOf, HABIT_COLUMNS, loadSkips, loadTicks, type Habit } from '#lib/server/habits.ts';
import { habitHistory } from '#lib/habit-levels.ts';
import { awakeHours, dayCount, fixedThings, stripEvents } from '#lib/today.ts';
import { shortDate } from '#lib/days.ts';
import { isWeeklyShop } from '#lib/habit-library.ts';
import { checkinActions, habitTickActions, loadCategories, taskActions, workActions } from '#lib/server/task-actions.ts';
import { loadBlocks } from '#lib/server/work.ts';
import { googleEventsFor, googleState } from '#lib/server/google/sync.ts';
import { shiftFrog } from '#lib/work.ts';
import { EVENT_COLUMNS, type EventRow } from '#lib/server/plan.ts';
import { linkableGoals } from '#lib/server/goals.ts';
import { habitMinutesOn, habitRunsSince, timingHistory } from '#lib/server/timers.ts';
import { DEFAULT_DAY_END, DEFAULT_TIME_ZONE } from '#lib/days.ts';
import { minutesNowIn } from '#lib/day-blocks.ts';
import { checkinDue, clockIn } from '#lib/checkin.ts';
import { compareDump, needsSorting } from '#lib/ranking.ts';
import { habitTimesOf, pastBedtime, timeline } from '#lib/load-check.ts';
import { loadTracker } from '#lib/server/load.ts';
import { purgeOldDeleted } from '#lib/server/deleted.ts';
import { energyFirst, energyToday, headsUp } from '#lib/focus-helpers.ts';
import { moneyGlance } from '#lib/server/money/money.ts';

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
	const track = loadTracker();
	const [today, categories, nearbyRead, habitsRead, ticks, eventsRead, plansRead, profile, goals, timing, habitRuns, earlyRead, checkinRead, weekRead, skips] = await Promise.all([
		todayFor(db),
		loadCategories(db, track),
		db
			.from('tasks')
			.select(TASK_COLUMNS)
			.is('deleted_at', null)
			.gte('planned_for', lo)
			.lte('planned_for', hi)
			.returns<Task[]>(),
		db.from('habits').select(HABIT_COLUMNS).eq('active', true).order('created_at').returns<Habit[]>(),
		loadTicks(db, addDays(lo, -7), hi, track),
		db.from('events').select(EVENT_COLUMNS).is('deleted_at', null).gte('day', lo).lte('day', hi).returns<EventRow[]>(),
		db.from('day_plans').select('day, wake, sleep, confirmed_at').gte('day', lo).lte('day', hi),
		db.from('profiles').select('usual_wake, usual_sleep, time_zone, morning_habits_at, midday_habits_at, night_habits_at, morning_checkin_on, day_ends_at').maybeSingle(),
		linkableGoals(db),
		timingHistory(db),
		habitRunsSince(db, `${addDays(lo, -1)}T00:00:00Z`),
		// Batch L-1: repeats set to show early, and your latest check-in energy.
		db.from('tasks').select(TASK_COLUMNS).is('deleted_at', null).is('done_at', null).gt('show_early_days', 0).gte('due_date', lo).returns<Task[]>(),
		db.from('checkins').select('day, energy').gte('day', addDays(lo, -1)).order('day', { ascending: false }).limit(1).maybeSingle(),
		// Batch O-3: this week's picks, for the morning check-in's "light up your three".
		db.from('tasks').select(TASK_COLUMNS).is('deleted_at', null).is('done_at', null).not('sprint_week', 'is', null).returns<Task[]>(),
		// (Batch Z-2: a week back too, for each habit's last seven days.)
		loadSkips(db, addDays(lo, -7), hi, track)
	]);
	// Batch L-2: once a day, items deleted 90+ days ago are removed for good (after a checked
	// backup, never while paused, logged; the database refuses anything newer).
	const [blocks, google, , money, googleSync] = await Promise.all([loadBlocks(db, today, today, today, track), googleEventsFor(db, today, today), purgeOldDeleted(db, today), moneyGlance(db, today).catch(() => null), googleState(db)]);
	// A failed read is noted (shown as "Couldn't load… nothing is lost"), never just empty.
	const nearby = track.rows(nearbyRead, 'tasks');
	const habitRows = track.rows(habitsRead, 'habits');
	const eventsNear = track.rows(eventsRead, 'events');
	const plansNear = track.rows(plansRead, 'day plan');
	const all = timing.apply(nearby.filter((t) => t.planned_for === today));
	const plan = plansNear.find((p) => p.day === today);
	const { wake, sleep } = awakeHours(plan, profile.data);

	// Habits due today, grouped into morning / midday / night.
	const dueHabits = dueRoutines(habitRows, ticks, today, skips);
	// Batch L-2 (Dave, 7 Dec): the habits as blocks at their set times, in the timeline.
	// A skipped habit takes no time (batch T-1).
	const habitDay = habitDayOf(dueHabits, habitTimesOf(profile.data));
	// Batch Z-2: each habit's last seven days, worked out the way the Habits screen does it.
	const routines = dueHabits.map((r) => ({
		...r,
		habits: r.habits.map((x) => ({
			...x,
			week: habitHistory(
				x.habit,
				ticks.filter((t) => t.habit_id === x.habit.id),
				today,
				x.habit.created_at.slice(0, 10),
				7,
				skips.filter((s) => s.habit_id === x.habit.id).map((s) => s.day)
			).map((c) => ({ day: c.day, state: c.state }))
		}))
	}));
	// What's fixed today: your events, work with set times, Google's read-only copies and the
	// habit blocks (in the strip and the timeline). The top bar's small strip uses the same sum.
	const events = fixedThings({ events: eventsNear.filter((e) => e.day === today), blocks, google, habitBlocks: habitDay.blocks });

	// Batch P-1: on the weekly shop's day, one line with how many things are on the shopping list.
	const shopDue = routines.some((r) => r.habits.some((x) => !x.skipped && isWeeklyShop(x.habit)));
	const shopCount = shopDue ? ((await db.from('shopping_items').select('id', { count: 'exact', head: true }).is('bought_at', null)).count ?? null) : null;

	const frog = all.find((t) => t.is_frog) ?? null;
	// Batch L-1: tasks that match your energy go first (from your latest check-in, if 1–2 or 4–5).
	const energy = energyToday((checkinRead.data?.energy as number | null | undefined) ?? null);
	const habitMinutes = habitMinutesOn(habitRuns, today, profile.data?.time_zone ?? DEFAULT_TIME_ZONE);
	// Batch O-3: the morning check-in shows on the first open after your wake time, once a day.
	const timeZone = profile.data?.time_zone ?? DEFAULT_TIME_ZONE;
	const dayEndsAt = String(profile.data?.day_ends_at ?? DEFAULT_DAY_END).slice(0, 5);
	const due = checkinDue({ lastDone: (profile.data?.morning_checkin_on as string | null | undefined) ?? null, today, now: clockIn(timeZone), wake });
	const week = weekStart(today);
	return {
		today,
		googleDue: !!googleSync?.due,
		checkin: due
			? {
					// This week's picks that aren't on today yet, best first; up to three can be lit.
					// (Batch Z-2: each with its category, time and due date, so you can choose at a glance.)
					picks: timing
						.apply(track.rows(weekRead, 'this week').filter((t) => t.sprint_week === week && t.planned_for !== today && !needsSorting(t)))
						.sort(compareDump)
						.slice(0, 12)
						.map((t) => ({
							id: t.id,
							title: t.title,
							note: [categories.find((c) => c.id === t.category_id)?.name ?? '', t.estimate.label, t.due_date ? `due ${shortDate(t.due_date)}` : ''].filter(Boolean).join(' · ')
						})),
					onToday: all.filter((t) => !t.done_at).length
				}
			: null,
		categories,
		goals,
		// Batch Z-2: done of total today (the menu's count beside Do is the same sum), and the
		// time still to do. A task tucked into a work block adds nothing: the block covers it.
		counts: dayCount(all),
		openMinutes: all.filter((t) => !t.done_at && !t.block_id).reduce((n, t) => n + t.estimate.minutes, 0),
		habitMinutes,
		// Light nudge: the goal today's frog works towards, if any.
		frogGoal: frog?.goal_id ? (goals.find((g) => g.id === frog.goal_id)?.title ?? null) : null,
		frog: all.find((t) => t.is_frog) ?? null,
		todo: energyFirst(sortDay(all.filter((t) => !t.is_frog && !t.done_at && !t.block_id)), energy),
		energy,
		// Batch L-1 (wish list 84): coming up soon, shown early so there's time.
		comingUp: track.rows(earlyRead, 'coming up').filter((t) => headsUp(t, today)).sort((a, b) => (a.due_date ?? '').localeCompare(b.due_date ?? '')),
		blocks,
		nested: all.filter((t) => t.block_id).map((t) => ({ id: t.id, title: t.title, done_at: t.done_at, block_id: t.block_id as string })),
		// No frog picked? The day's shift stands in as the frog (spec: a booked shift is the frog).
		shiftFrog: shiftFrog(blocks, !!frog)?.id ?? null,
		done: all.filter((t) => !t.is_frog && t.done_at && !t.block_id),
		routines,
		weeklyShop: shopDue ? { toBuy: shopCount } : null,
		habitDay,
		pastBed: pastBedtime(habitDay.blocks, wake, sleep),
		hasHabits: habitRows.length > 0,
		couldNotLoad: track.list,
		timeline: events.length ? timeline(wake, sleep, events) : [],
		// For the day-blocks strip.
		wake,
		sleep,
		// The strip's labels are short, so habit blocks just say "Habits" there (batch L-2).
		events: stripEvents(events),
		timeZone,
		dayEndsAt,
		// The time now where you are, in minutes: where the "free time left" number starts from
		// (the screen then keeps it current each minute). After midnight it runs on: 00:30 is 24 h 30.
		nowMinutes: minutesNowIn(timeZone, new Date(), dayEndsAt),
		// Sunday: the weekly review is waiting (a gentle glow, no alert).
		isSunday: new Date(`${today}T00:00:00Z`).getUTCDay() === 0,
		plannedLastNight: !!plan?.confirmed_at,
		// Batch D-1: one quiet line, only once a spending balance is set.
		safeCents: money?.safeCents ?? null,
		// A stopped bank feed shows here until it's fixed (a quiet line, no alert).
		feedProblem: money?.feedProblem ?? null,
		// Batch V-1: a bank that needs you to sign in again (only what you can fix shows here).
		bankFixes: money?.bankFixes ?? [],
		bankSyncDue: money?.syncDue ?? false
	};
};

export const actions: Actions = { ...taskActions, ...habitTickActions, ...workActions, ...checkinActions };
