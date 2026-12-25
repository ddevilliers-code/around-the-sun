import { redirect } from '@sveltejs/kit';
import type { Actions, PageServerLoad } from './$types';
import { compareDump, needsSorting } from '#lib/ranking.ts';
import { TASK_COLUMNS, type Task } from '#lib/server/tasks.ts';
import { todayAndTomorrow } from '#lib/server/plan.ts';
import { habitTickActions, loadCategories, loadCategoryUse, planActions, taskActions, weekActions } from '#lib/server/task-actions.ts';
import { dueRoutines, HABIT_COLUMNS, loadSkips, loadTicks, type Habit } from '#lib/server/habits.ts';
import { weekStart } from '#lib/recurrence.ts';
import { linkableGoals } from '#lib/server/goals.ts';
import { saveCheckin, todaysCheckin } from '#lib/server/review.ts';
import { loadTracker } from '#lib/server/load.ts';
import { formAction } from '#lib/server/form-action.ts';
import { changeWater, clearMeal, loadWater, saveMeal } from '#lib/server/food.ts';
import { moneyGlance } from '#lib/server/money/money.ts';

// Nightly review, step 1: today's leftovers (unfinished tasks on today).
export const load: PageServerLoad = async ({ locals }) => {
	if (!locals.user) redirect(303, '/login');
	const db = locals.supabase;
	const { today, tomorrow } = await todayAndTomorrow(db);
	const track = loadTracker();
	const [categories, leftovers, open, checkin, used, habits, ticks, goals, meals, water, money, lit, skips, tomorrowPlan] = await Promise.all([
		loadCategories(db, track),
		db
			.from('tasks')
			.select(TASK_COLUMNS)
			.is('deleted_at', null)
			.is('done_at', null)
			.eq('planned_for', today)
			.returns<Task[]>(),
		db.from('tasks').select(TASK_COLUMNS).is('deleted_at', null).is('done_at', null).returns<Task[]>(),
		todaysCheckin(db),
		loadCategoryUse(db),
		db.from('habits').select(HABIT_COLUMNS).eq('active', true).order('created_at').returns<Habit[]>(),
		loadTicks(db, weekStart(today), today, track),
		linkableGoals(db),
		db.from('meals').select('day, slot, score, note').eq('day', today),
		loadWater(db, today),
		moneyGlance(db, today).catch(() => null),
		// Batch O-3: what got lit today (tasks on today that are done).
		db.from('tasks').select('id', { count: 'exact', head: true }).is('deleted_at', null).not('done_at', 'is', null).eq('planned_for', today),
		loadSkips(db, today, today, track),
		// Batch Z-2: is tomorrow already confirmed? (Then the review ends with "Tomorrow is set".)
		db.from('day_plans').select('confirmed_at').eq('day', tomorrow).maybeSingle()
	]);
	// Step 1: anything still unsorted (no category or rank), oldest first.
	const unsorted = track.rows(open, 'Dump').filter(needsSorting).sort((a, b) => a.created_at.localeCompare(b.created_at));
	return {
		today,
		litToday: lit.count ?? 0,
		checkin,
		categories,
		used,
		goals,
		// Tick off today's habits before bed (same tap boxes as Today).
		habits: dueRoutines(track.rows(habits, 'habits'), ticks, today, skips),
		unsorted,
		// Batch H-0: log any meal you missed today.
		meals: track.rows(meals, 'meals') as { day: string; slot: string; score: number; note: string }[],
		// Batch L-1: water today, against your goal.
		water,
		leftovers: track.rows(leftovers, 'leftovers').filter((t) => !needsSorting(t)).sort(compareDump),
		// Batch D-1: bills due tomorrow, so nothing surprises you.
		billsTomorrow: money?.billsTomorrow ?? [],
		// If it can't be read, the review still offers "plan tomorrow" (it never says "set" on a guess).
		tomorrowSet: !!tomorrowPlan.data?.confirmed_at,
		couldNotLoad: track.list
	};
};

export const actions: Actions = {
	...taskActions,
	...planActions,
	...weekActions,
	...habitTickActions,
	saveMeal: formAction(saveMeal),
	clearMeal: formAction(clearMeal),
	changeWater: formAction(changeWater),
	checkin: formAction((db, f) =>
		saveCheckin(db, { mood: f.get('mood'), energy: f.get('energy'), sleep_hours: f.get('sleep_hours'), sleep_quality: f.get('sleep_quality') })
	)
};
