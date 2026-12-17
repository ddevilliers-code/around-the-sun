import { redirect } from '@sveltejs/kit';
import type { Actions, PageServerLoad } from './$types';
import { HABIT_LIBRARY, ownHabitFor, ROUTINES } from '#lib/habit-library.ts';
import { addDays, consistency, habitScheduleLabel, weekStart } from '#lib/recurrence.ts';
import { habitHistory } from '#lib/habit-levels.ts';
import { todayFor } from '#lib/server/tasks.ts';
import * as habits from '#lib/server/habits.ts';
import { loadCategories } from '#lib/server/task-actions.ts';
import { linkableGoals } from '#lib/server/goals.ts';
import { loadTracker } from '#lib/server/load.ts';
import { formAction, formId } from '#lib/server/form-action.ts';

export const load: PageServerLoad = async ({ locals }) => {
	if (!locals.user) redirect(303, '/login');
	const db = locals.supabase;
	const today = await todayFor(db);
	const track = loadTracker();
	const [categories, list, ticks, goals, skips] = await Promise.all([
		loadCategories(db, track),
		db.from('habits').select(habits.HABIT_COLUMNS).order('created_at').returns<habits.Habit[]>(),
		habits.loadTicks(db, weekStart(addDays(today, -27)), today, track),
		linkableGoals(db),
		habits.loadSkips(db, weekStart(addDays(today, -27)), addDays(today, habits.SKIP_DAYS), track)
	]);
	const all = habits.inOrder(track.rows(list, 'habits'));

	const withStats = all.map((h) => {
		const mine = ticks.filter((t) => t.habit_id === h.id);
		const days = mine.map((t) => t.day);
		const skipped = skips.filter((s) => s.habit_id === h.id).map((s) => s.day);
		const since = h.created_at.slice(0, 10) > today ? today : h.created_at.slice(0, 10);
		return {
			...h,
			schedule: habitScheduleLabel(h),
			consistency: consistency(h, days, today, since, skipped),
			history: habitHistory(h, mine, today, since, 28, skipped)
		};
	});

	const byKey = new Map(all.filter((h) => h.library_key).map((h) => [h.library_key, h]));
	return {
		categories,
		goals,
		routines: ROUTINES,
		// A starter habit you already made yourself shows as on ("yours") and switches yours.
		library: HABIT_LIBRARY.map((item) => {
			const own = byKey.has(item.key) ? null : ownHabitFor(item, all);
			return { ...item, routine: own?.routine ?? item.routine, on: (byKey.get(item.key) ?? own)?.active ?? false, yours: !!own };
		}),
		active: withStats.filter((h) => h.active),
		inactive: withStats.filter((h) => !h.active),
		today,
		// Batch T-1: the days you can skip, and which of them have a skip.
		skipDays: Array.from({ length: habits.SKIP_DAYS * 2 + 1 }, (_, i) => addDays(today, i - habits.SKIP_DAYS)).map((day) => ({ day, skipped: skips.filter((s) => s.day === day).length })),
		couldNotLoad: track.list
	};
};

const fields = (f: FormData) => ({
	name: f.get('name'),
	category_id: f.get('category_id'),
	routine: f.get('routine'),
	repeat_kind: f.get('repeat_kind'),
	repeat_days: f.getAll('repeat_days'),
	times_per_week: f.get('times_per_week'),
	allowance_minutes: f.get('allowance_minutes'),
	week_day: f.get('week_day'),
	month_day: f.get('month_day'),
	at_time: f.get('at_time') ?? '',
	goal_id: f.has('goal_id') ? f.get('goal_id') : undefined
});

export const actions: Actions = {
	library: formAction((db, f) => habits.setLibraryHabit(db, String(f.get('key') ?? ''), f.get('on') === 'true')),
	add: formAction((db, f) => habits.addHabit(db, fields(f))),
	update: formAction((db, f) => habits.updateHabit(db, formId(f), fields(f))),
	active: formAction((db, f) => habits.setHabitActive(db, formId(f), f.get('on') === 'true')),
	// Batch L-2: habit → repeating task (your tap), the habit switches off.
	toTask: formAction((db, f) => habits.taskFromHabit(db, formId(f))),
	// Batch T-1: your order inside a routine; skip a routine or a day; take it back.
	reorder: formAction((db, f) => habits.reorderHabits(db, f.get('routine'), f.getAll('ids'))),
	routineSkip: formAction((db, f) => habits.skipRoutine(db, f.get('which'), f.get('day'))),
	habitUnskip: formAction((db, f) => habits.unskip(db, f.get('which'), f.get('day'))),
	undo: formAction((db, f) => habits.undoSkips(db, formId(f))),
	// Delete for good (asked twice on screen; the name comes back as a second check).
	delete: formAction((db, f) => habits.deleteHabit(db, formId(f), f.get('confirm_name')))
};
