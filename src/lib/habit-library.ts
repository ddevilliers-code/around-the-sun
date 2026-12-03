// Starter habits people can switch on. Plain everyday names, no health claims.
// `category` is matched by name to the person's own categories.

export type Routine = 'morning' | 'midday' | 'night';

export const ROUTINES: { value: Routine; label: string }[] = [
	{ value: 'morning', label: 'Morning' },
	{ value: 'midday', label: 'Midday' },
	{ value: 'night', label: 'Night' }
];

export const isRoutine = (v: unknown): v is Routine => ROUTINES.some((r) => r.value === v);

export interface LibraryHabit {
	key: string;
	name: string;
	routine: Routine;
	category: string;
	allowance: number; // minutes
	/** Only on these weekdays (1 = Monday … 7 = Sunday); empty = every day. */
	days?: number[];
}

/**
 * A habit you made yourself that a starter habit is the same as (batch I-0): same name,
 * ignoring capitals and spaces. For a name the list uses twice ("Brush teeth", morning
 * and night) the routine has to match too. Prefers one that's on.
 */
export function ownHabitFor<H extends { name: string; routine: string; library_key: string | null; active: boolean }>(item: LibraryHabit, mine: H[]): H | null {
	const same = (a: string, b: string) => a.trim().toLowerCase() === b.trim().toLowerCase();
	const twice = HABIT_LIBRARY.filter((x) => same(x.name, item.name)).length > 1;
	const matches = mine.filter((h) => !h.library_key && same(h.name, item.name) && (!twice || h.routine === item.routine));
	return matches.find((h) => h.active) ?? matches[0] ?? null;
}

export const HABIT_LIBRARY: readonly LibraryHabit[] = Object.freeze([
	{ key: 'water-on-waking', name: 'Glass of water on waking', routine: 'morning', category: 'Health', allowance: 1 },
	{ key: 'brush-teeth-am', name: 'Brush teeth', routine: 'morning', category: 'Health', allowance: 3 },
	{ key: 'make-bed', name: 'Make the bed', routine: 'morning', category: 'Home', allowance: 2 },
	{ key: 'stretch', name: 'Stretch', routine: 'morning', category: 'Fitness', allowance: 5 },
	{ key: 'daylight', name: 'Daylight outside', routine: 'morning', category: 'Health', allowance: 10 },
	{ key: 'workout', name: 'Workout', routine: 'morning', category: 'Fitness', allowance: 90, days: [1, 2, 3, 4, 5] },
	{ key: 'walk-10', name: '10-minute walk', routine: 'midday', category: 'Fitness', allowance: 10 },
	{ key: 'tidy-5', name: '5-minute tidy', routine: 'night', category: 'Home', allowance: 5 },
	{ key: 'screens-off', name: 'Screens off before bed', routine: 'night', category: 'Health', allowance: 1 },
	{ key: 'read-10', name: 'Read 10 minutes', routine: 'night', category: 'Growth & learning', allowance: 10 },
	{ key: 'floss', name: 'Floss', routine: 'night', category: 'Health', allowance: 2 },
	{ key: 'brush-teeth-pm', name: 'Brush teeth', routine: 'night', category: 'Health', allowance: 3 }
]);

export const findLibraryHabit = (key: string) => HABIT_LIBRARY.find((h) => h.key === key) ?? null;
