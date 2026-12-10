// Batch O-3: which column of the week board a task sits in. Pure, so it's easy to test.
//   Today      planned for today, not done
//   This week  picked for this week (or planned for a later day this week), not on today
//   Leftover   picked for an earlier week and never finished: waits for your say-so
//   Backlog    everything else that's open and not planned for a later date
//   Done       finished this week (it was on the week, or planned on a day of it)
import { addDays, weekStart } from './recurrence.ts';

export interface BoardTask {
	id: string;
	planned_for: string | null;
	done_at: string | null;
	sprint_week: string | null;
}

export function boardColumns<T extends BoardTask, D extends BoardTask>(open: T[], done: D[], today: string) {
	const week = weekStart(today);
	const weekEnd = addDays(week, 6);
	const out = { backlog: [] as T[], leftover: [] as T[], week: [] as T[], today: [] as T[], done: [] as D[] };
	for (const t of open) {
		if (t.done_at) continue;
		const p = t.planned_for;
		if (p === today) out.today.push(t);
		else if (p && p > weekEnd) continue; // planned for a later week: not this board's business
		else if ((p && p > today) || t.sprint_week === week) out.week.push(t);
		else if (t.sprint_week && t.sprint_week < week) out.leftover.push(t);
		else out.backlog.push(t);
	}
	for (const t of done) {
		if (!t.done_at) continue;
		const p = t.planned_for;
		if (t.sprint_week === week || (p && p >= week && p <= weekEnd)) out.done.push(t);
	}
	return out;
}

export interface WeekHours {
	pickedMinutes: number;
	freeMinutes: number;
	/** How many of the picked tasks have no time set (counted at the default guess). */
	guessed: number;
	level: 'room' | 'tight' | 'over';
}

/** Hours picked against free hours left this week. Tight from 80%. */
export function weekHours(tasks: { minutes: number; guessed: boolean }[], freeMinutes: number): WeekHours {
	const pickedMinutes = tasks.reduce((n, t) => n + t.minutes, 0);
	const level = pickedMinutes > freeMinutes ? 'over' : pickedMinutes > freeMinutes * 0.8 ? 'tight' : 'room';
	return { pickedMinutes, freeMinutes, guessed: tasks.filter((t) => t.guessed).length, level };
}

/** "3 h 30" style. */
export const hoursText = (minutes: number) => {
	const h = Math.floor(minutes / 60);
	const m = minutes % 60;
	return h && m ? `${h} h ${m}` : h ? `${h} h` : `${m} min`;
};
