// Workouts on the server (batch H-0): weekly targets per type and the workout log.
// Logging a workout also ticks the habit linked to its type for that day, so it counts
// towards the day. Your own rows only (row-level security, 0021_food_workouts.sql); a
// target can only link to one of YOUR OWN habits (the database checks).
import type { SupabaseClient } from '@supabase/supabase-js';
import { isWorkoutType } from '../workouts.ts';
import { addDays, weekStart } from '../recurrence.ts';
import { UUID, isIsoDate } from '../checks.ts';
import { no, ok, type Result } from './result.ts';
import { todayFor } from './tasks.ts';
import type { Tracker } from './load.ts';

export interface WorkoutTarget {
	type: string;
	per_week: number;
	habit_id: string | null;
}
export interface Workout {
	id: string;
	day: string;
	type: string;
	minutes: number | null;
	note: string;
}

export async function loadWorkouts(db: SupabaseClient, today: string, track: Tracker) {
	const from = weekStart(today);
	const [targets, recent, habits] = await Promise.all([
		db.from('workout_targets').select('type, per_week, habit_id'),
		db.from('workouts').select('id, day, type, minutes, note').gte('day', addDays(today, -60)).order('day', { ascending: false }).order('created_at', { ascending: false }).limit(60),
		db.from('habits').select('id, name').eq('active', true).order('name')
	]);
	return {
		week: { from, to: today },
		targets: track.rows(targets, 'workout targets') as WorkoutTarget[],
		workouts: track.rows(recent, 'workouts') as Workout[],
		linkable: track.rows(habits, 'habits') as { id: string; name: string }[]
	};
}

/** Sets a weekly target for one type (blank = no target), and which habit it ticks. */
export async function saveTarget(db: SupabaseClient, f: FormData): Promise<Result> {
	const type = String(f.get('type') ?? '');
	if (!isWorkoutType(type)) return no('Pick a workout type.');
	const raw = String(f.get('per_week') ?? '').trim();
	if (!raw) {
		const { error } = await db.from('workout_targets').delete().eq('type', type);
		return error ? no('Could not save that.') : ok('Target removed.');
	}
	const per_week = Number(raw);
	if (!Number.isInteger(per_week) || per_week < 1 || per_week > 14) return no('A weekly target is 1 to 14.');
	const habit = String(f.get('habit_id') ?? '');
	const habit_id = UUID.test(habit) ? habit : null;

	const changed = await db.from('workout_targets').update({ per_week, habit_id }).eq('type', type).select('type');
	if (changed.error) return no('Could not save that. Is it one of your habits?');
	if (!(changed.data ?? []).length) {
		const { error } = await db.from('workout_targets').insert({ type, per_week, habit_id });
		if (error) return no('Could not save that. Is it one of your habits?');
	}
	return ok('Target saved.');
}

/** Logs a workout. If its type is linked to a habit, that habit is ticked for the day too. */
export async function logWorkout(db: SupabaseClient, f: FormData): Promise<Result> {
	const today = await todayFor(db);
	const day = String(f.get('day') ?? '').trim() || today;
	const type = String(f.get('type') ?? '');
	const rawMinutes = String(f.get('minutes') ?? '').trim();
	const minutes = rawMinutes ? Number(rawMinutes) : null;
	const note = String(f.get('note') ?? '').trim().slice(0, 300);
	if (!isIsoDate(day) || day > today) return no('Pick today or an earlier day.');
	if (!isWorkoutType(type)) return no('Pick a workout type.');
	if (minutes !== null && (!Number.isInteger(minutes) || minutes < 1 || minutes > 600)) return no('Minutes should be 1 to 600.');

	const { error } = await db.from('workouts').insert({ day, type, minutes, note });
	if (error) return no('Could not save the workout. Try again.');

	const { data: target } = await db.from('workout_targets').select('habit_id').eq('type', type).maybeSingle();
	if (target?.habit_id) {
		// "Done" for that day. Already ticked? Then it stays as it is.
		const tick = await db.from('habit_ticks').insert({ habit_id: target.habit_id, day, rating: 3 });
		if (tick.error && tick.error.code !== '23505') return ok('Workout saved (the habit could not be ticked: tick it on Habits).');
		return ok('Workout saved and habit ticked. 💪');
	}
	return ok('Workout saved. 💪');
}

/** Removes a logged workout (the habit tick stays: untick it on the habit itself). */
export async function removeWorkout(db: SupabaseClient, f: FormData): Promise<Result> {
	const { data, error } = await db.from('workouts').delete().eq('id', String(f.get('id') ?? '')).select('id');
	return error || !data?.length ? no('Could not remove that.') : ok('Workout removed.');
}
