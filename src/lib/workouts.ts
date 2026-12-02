// Workouts (batch H-0, Dave, 3 Dec 2026): the plain logic. Basic mode: log a workout
// and see the week against your targets. Detailed training (weights) comes later from
// Grow State, after the Gate.

export const WORKOUT_TYPES = [
	{ value: 'strength', label: 'Strength' },
	{ value: 'cardio', label: 'Cardio' },
	{ value: 'mobility', label: 'Mobility' },
	{ value: 'sport', label: 'Sport' },
	{ value: 'other', label: 'Other' }
] as const;
export type WorkoutType = (typeof WORKOUT_TYPES)[number]['value'];
export const isWorkoutType = (v: unknown): v is WorkoutType => WORKOUT_TYPES.some((t) => t.value === v);
export const workoutLabel = (v: string) => WORKOUT_TYPES.find((t) => t.value === v)?.label ?? 'Other';

/** How many workouts of each type fall between two days (inclusive). */
export function countByType(workouts: { type: string; day: string }[], from: string, to: string): Record<WorkoutType, number> {
	const out = Object.fromEntries(WORKOUT_TYPES.map((t) => [t.value, 0])) as Record<WorkoutType, number>;
	for (const w of workouts) if (w.day >= from && w.day <= to && isWorkoutType(w.type)) out[w.type]++;
	return out;
}

/** "Strength 2 of 3 · Cardio 1 of 2": each type that has a target, in the usual order. */
export function weekLine(counts: Record<WorkoutType, number>, targets: { type: string; per_week: number }[]): string {
	return WORKOUT_TYPES.filter((t) => targets.some((x) => x.type === t.value))
		.map((t) => `${t.label} ${counts[t.value]} of ${targets.find((x) => x.type === t.value)!.per_week}`)
		.join(' · ');
}
