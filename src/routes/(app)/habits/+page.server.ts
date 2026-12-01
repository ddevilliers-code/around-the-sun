import { fail, redirect, type RequestEvent } from '@sveltejs/kit';
import type { Actions, PageServerLoad } from './$types';
import { HABIT_LIBRARY, ROUTINES } from '#lib/habit-library.ts';
import { addDays, consistency, habitScheduleLabel, weekStart } from '#lib/recurrence.ts';
import { habitHistory } from '#lib/habit-levels.ts';
import { todayFor } from '#lib/server/tasks.ts';
import * as habits from '#lib/server/habits.ts';
import { loadCategories } from '#lib/server/task-actions.ts';
import { linkableGoals } from '#lib/server/goals.ts';
import { loadTracker } from '#lib/server/load.ts';

export const load: PageServerLoad = async ({ locals }) => {
	if (!locals.user) redirect(303, '/login');
	const db = locals.supabase;
	const today = await todayFor(db);
	const track = loadTracker();
	const [categories, list, ticks, goals] = await Promise.all([
		loadCategories(db, track),
		db.from('habits').select(habits.HABIT_COLUMNS).order('created_at').returns<habits.Habit[]>(),
		habits.loadTicks(db, weekStart(addDays(today, -27)), today, track),
		linkableGoals(db)
	]);
	const all = track.rows(list, 'habits');

	const withStats = all.map((h) => {
		const mine = ticks.filter((t) => t.habit_id === h.id);
		const days = mine.map((t) => t.day);
		const since = h.created_at.slice(0, 10) > today ? today : h.created_at.slice(0, 10);
		return {
			...h,
			schedule: habitScheduleLabel(h),
			consistency: consistency(h, days, today, since),
			history: habitHistory(h, mine, today, since, 28)
		};
	});

	const byKey = new Map(all.filter((h) => h.library_key).map((h) => [h.library_key, h]));
	return {
		categories,
		goals,
		routines: ROUTINES,
		library: HABIT_LIBRARY.map((item) => ({ ...item, on: byKey.get(item.key)?.active ?? false })),
		active: withStats.filter((h) => h.active),
		inactive: withStats.filter((h) => !h.active),
		couldNotLoad: track.list
	};
};

async function run(event: RequestEvent, work: (db: App.Locals['supabase'], f: FormData) => Promise<{ ok: boolean; message: string }>) {
	if (!event.locals.user) redirect(303, '/login');
	const r = await work(event.locals.supabase, await event.request.formData());
	return r.ok ? { message: r.message } : fail(400, { message: r.message });
}

const fields = (f: FormData) => ({
	name: f.get('name'),
	category_id: f.get('category_id'),
	routine: f.get('routine'),
	repeat_kind: f.get('repeat_kind'),
	repeat_days: f.getAll('repeat_days'),
	times_per_week: f.get('times_per_week'),
	allowance_minutes: f.get('allowance_minutes'),
	goal_id: f.has('goal_id') ? f.get('goal_id') : undefined
});

export const actions: Actions = {
	library: (e) => run(e, (db, f) => habits.setLibraryHabit(db, String(f.get('key') ?? ''), f.get('on') === 'true')),
	add: (e) => run(e, (db, f) => habits.addHabit(db, fields(f))),
	update: (e) => run(e, (db, f) => habits.updateHabit(db, String(f.get('id') ?? ''), fields(f))),
	active: (e) => run(e, (db, f) => habits.setHabitActive(db, String(f.get('id') ?? ''), f.get('on') === 'true')),
	// Delete for good (asked twice on screen; the name comes back as a second check).
	delete: (e) => run(e, (db, f) => habits.deleteHabit(db, String(f.get('id') ?? ''), f.get('confirm_name')))
};
