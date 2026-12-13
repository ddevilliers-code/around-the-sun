// Batch Q-1: the Workout tab holds your own workout log (it used to be a fold on Habits).
// Same log, same data, same three actions. No outside service: nothing is connected and
// nothing is sent anywhere. A workout-app connection still needs its own plan and Dave's OK.
import { redirect } from '@sveltejs/kit';
import type { Actions, PageServerLoad } from './$types';
import { todayFor } from '#lib/server/tasks.ts';
import { loadTracker } from '#lib/server/load.ts';
import { formAction } from '#lib/server/form-action.ts';
import * as workouts from '#lib/server/workouts.ts';

export const load: PageServerLoad = async ({ locals }) => {
	if (!locals.user) redirect(303, '/login');
	const db = locals.supabase;
	const today = await todayFor(db);
	const track = loadTracker();
	const fitness = await workouts.loadWorkouts(db, today, track);
	return { today, fitness, couldNotLoad: track.list };
};

export const actions: Actions = {
	logWorkout: formAction(workouts.logWorkout),
	removeWorkout: formAction(workouts.removeWorkout),
	saveTarget: formAction(workouts.saveTarget)
};
