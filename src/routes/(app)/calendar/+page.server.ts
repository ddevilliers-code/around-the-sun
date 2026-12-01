// Calendar tab (batch C part 1): a month to plan in. Work blocks (with repeats) and events.
// Google Calendar sync, email and notifications come here later, each with its own plan.
import { redirect } from '@sveltejs/kit';
import type { Actions, PageServerLoad } from './$types';
import { addDays, addMonths, weekStart } from '#lib/recurrence.ts';
import { calendarTasks, todayFor } from '#lib/server/tasks.ts';
import { linkableGoals } from '#lib/server/goals.ts';
import { EVENT_COLUMNS, type EventRow } from '#lib/server/plan.ts';
import { loadBlocks } from '#lib/server/work.ts';
import { googleEventsFor } from '#lib/server/google/sync.ts';
import { loadCategories, loadCategoryUse, planActions, taskActions, workActions } from '#lib/server/task-actions.ts';
import { loadTracker } from '#lib/server/load.ts';

const MONTH = /^\d{4}-(0[1-9]|1[0-2])$/;
const DATE = /^\d{4}-\d{2}-\d{2}$/;

export const load: PageServerLoad = async ({ locals, url }) => {
	if (!locals.user) redirect(303, '/login');
	const db = locals.supabase;
	const today = await todayFor(db);
	const m = url.searchParams.get('m') ?? '';
	const month = MONTH.test(m) ? m : today.slice(0, 7);
	const first = `${month}-01`;
	const last = addDays(addMonths(first, 1), -1);
	// The grid shows whole weeks, Monday to Sunday.
	const gridFrom = weekStart(first);
	const gridTo = addDays(weekStart(last), 6);
	const d = url.searchParams.get('d') ?? '';
	const picked = DATE.test(d) ? d : today.slice(0, 7) === month ? today : first;

	const track = loadTracker();
	const [blocks, events, categories, profile, google, tasks, goals, used] = await Promise.all([
		loadBlocks(db, gridFrom, gridTo, today, track),
		db.from('events').select(EVENT_COLUMNS).is('deleted_at', null).gte('day', gridFrom).lte('day', gridTo).order('starts').returns<EventRow[]>(),
		loadCategories(db, track),
		db.from('profiles').select('work_mode').maybeSingle(),
		googleEventsFor(db, gridFrom, gridTo),
		// Every dated task: due dates, planned days and coming repeats (batch D-2).
		calendarTasks(db, gridFrom, gridTo, track),
		linkableGoals(db),
		loadCategoryUse(db)
	]);
	return {
		today,
		month,
		prev: addMonths(first, -1).slice(0, 7),
		next: addMonths(first, 1).slice(0, 7),
		gridFrom,
		gridTo,
		picked,
		blocks,
		events: track.rows(events, 'events'),
		google,
		tasks,
		goals,
		used,
		categories,
		workKind: profile.data?.work_mode === 'self_employed' ? 'own' : profile.data?.work_mode === 'hybrid' ? 'hybrid' : 'shift',
		couldNotLoad: track.list
	};
};

export const actions: Actions = { ...taskActions, ...planActions, ...workActions };
