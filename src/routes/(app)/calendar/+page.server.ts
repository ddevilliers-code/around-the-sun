// Calendar tab (batch C part 1): a month to plan in. Work blocks (with repeats) and events.
// Google Calendar sync, email and notifications come here later, each with its own plan.
import { redirect } from '@sveltejs/kit';
import type { Actions, PageServerLoad } from './$types';
import { addDays, addMonths, weekStart } from '#lib/recurrence.ts';
import { calendarTasks, todayFor } from '#lib/server/tasks.ts';
import { linkableGoals } from '#lib/server/goals.ts';
import { EVENT_COLUMNS, type EventRow } from '#lib/server/plan.ts';
import { loadBlocks } from '#lib/server/work.ts';
import { googleEventsFor, googleState } from '#lib/server/google/sync.ts';
import { loadCategories, loadCategoryUse, planActions, taskActions, workActions } from '#lib/server/task-actions.ts';
import { loadTracker } from '#lib/server/load.ts';
import { DATE } from '#lib/checks.ts';
import { HABIT_COLUMNS, type Habit } from '#lib/server/habits.ts';

const MONTH = /^\d{4}-(0[1-9]|1[0-2])$/;

export const load: PageServerLoad = async ({ locals, url }) => {
	if (!locals.user) redirect(303, '/login');
	const db = locals.supabase;
	const today = await todayFor(db);
	// Batch L-1: a Week | Month switch (?v=week shows the 7 days around the picked day).
	const view: 'week' | 'month' = url.searchParams.get('v') === 'week' ? 'week' : 'month';
	const m = url.searchParams.get('m') ?? '';
	const d = url.searchParams.get('d') ?? '';
	const month = view === 'week' && DATE.test(d) ? d.slice(0, 7) : MONTH.test(m) ? m : today.slice(0, 7);
	const first = `${month}-01`;
	const last = addDays(addMonths(first, 1), -1);
	const picked = DATE.test(d) ? d : today.slice(0, 7) === month ? today : first;
	// The month grid shows whole weeks, Monday to Sunday; the week view one of them.
	const gridFrom = view === 'week' ? weekStart(picked) : weekStart(first);
	const gridTo = view === 'week' ? addDays(gridFrom, 6) : addDays(weekStart(last), 6);

	const track = loadTracker();
	const [blocks, events, categories, profile, google, tasks, goals, used, timedHabits, googleSync] = await Promise.all([
		loadBlocks(db, gridFrom, gridTo, today, track),
		db.from('events').select(EVENT_COLUMNS).is('deleted_at', null).gte('day', gridFrom).lte('day', gridTo).order('starts').returns<EventRow[]>(),
		loadCategories(db, track),
		db.from('profiles').select('work_mode').maybeSingle(),
		googleEventsFor(db, gridFrom, gridTo),
		// Every dated task: due dates, planned days and coming repeats (batch D-2).
		calendarTasks(db, gridFrom, gridTo, track),
		linkableGoals(db),
		loadCategoryUse(db),
		// Batch P-1: habits with a set time show on their days (the weekly shop, Sunday 15:00).
		db.from('habits').select(HABIT_COLUMNS).eq('active', true).not('at_time', 'is', null).order('at_time').returns<Habit[]>(),
		googleState(db)
	]);
	return {
		today,
		month,
		view,
		prev: addMonths(first, -1).slice(0, 7),
		next: addMonths(first, 1).slice(0, 7),
		gridFrom,
		gridTo,
		picked,
		blocks,
		events: track.rows(events, 'events'),
		google,
		googleSync,
		tasks,
		timedHabits: track.rows(timedHabits, 'habits').map((h) => ({ id: h.id, name: h.name, at: (h.at_time ?? '').slice(0, 5), minutes: h.allowance_minutes, repeat_kind: h.repeat_kind, repeat_days: h.repeat_days, times_per_week: h.times_per_week, month_day: h.month_day })),
		goals,
		used,
		categories,
		workKind: profile.data?.work_mode === 'self_employed' ? 'own' : profile.data?.work_mode === 'hybrid' ? 'hybrid' : 'shift',
		couldNotLoad: track.list
	};
};

export const actions: Actions = { ...taskActions, ...planActions, ...workActions };
