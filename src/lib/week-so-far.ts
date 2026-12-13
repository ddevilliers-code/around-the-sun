// Batch Q-1: the week so far, day by day, from what your days already recorded (tasks
// finished, habits ticked, the nightly check-in, meals logged). It opens the weekly review
// so Sunday is a look-over, not a redo. Pure and read-only: it counts, it never stores.
import { addDays } from './recurrence.ts';

export interface DaySoFar {
	day: string;
	done: number;
	habits: number;
	meals: number;
	checkedIn: boolean;
	/** Nothing at all was recorded that day. */
	empty: boolean;
}

export function weekSoFar(
	start: string,
	end: string,
	today: string,
	seen: { doneDays: string[]; tickDays: string[]; mealDays: string[]; checkinDays: string[] }
): DaySoFar[] {
	const count = (days: string[], day: string) => days.filter((d) => d === day).length;
	const out: DaySoFar[] = [];
	for (let day = start; day <= end && day <= today; day = addDays(day, 1)) {
		const done = count(seen.doneDays, day);
		const habits = count(seen.tickDays, day);
		const meals = count(seen.mealDays, day);
		const checkedIn = seen.checkinDays.includes(day);
		out.push({ day, done, habits, meals, checkedIn, empty: !done && !habits && !meals && !checkedIn });
	}
	return out;
}

/** "3 done · 4 habits · check-in ✓ · 2 meals", or "nothing recorded". */
export function daySoFarText(d: DaySoFar): string {
	if (d.empty) return 'nothing recorded';
	const parts: string[] = [];
	if (d.done) parts.push(`${d.done} done`);
	if (d.habits) parts.push(`${d.habits} habit${d.habits === 1 ? '' : 's'}`);
	if (d.checkedIn) parts.push('check-in ✓');
	if (d.meals) parts.push(`${d.meals} meal${d.meals === 1 ? '' : 's'}`);
	return parts.join(' · ');
}
