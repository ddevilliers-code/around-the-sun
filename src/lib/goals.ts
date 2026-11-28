// Goals: the ladder levels, default "by" dates, status and progress.
// Pure functions (no database), tested in tests/goals-logic.test.ts.
import { addDays, addMonths, weekday } from './recurrence.ts';

export const GOAL_LEVELS = [
	{ value: 'year_5', label: '5 years', rank: 10 },
	{ value: 'year_4', label: '4 years', rank: 9 },
	{ value: 'year_3', label: '3 years', rank: 8 },
	{ value: 'year_2', label: '2 years', rank: 7 },
	{ value: 'year_1', label: '1 year', rank: 6 },
	{ value: 'half_year', label: '6 months', rank: 5 },
	{ value: 'quarter', label: 'Quarter', rank: 4 },
	{ value: 'month', label: 'Month', rank: 3 },
	{ value: 'week', label: 'Week', rank: 2 },
	{ value: 'tomorrow', label: 'Tomorrow', rank: 1 }
] as const;

export type GoalLevel = (typeof GOAL_LEVELS)[number]['value'];

export const isGoalLevel = (v: unknown): v is GoalLevel => GOAL_LEVELS.some((l) => l.value === v);
export const levelRank = (v: string) => GOAL_LEVELS.find((l) => l.value === v)?.rank ?? 0;
export const levelLabel = (v: string) => GOAL_LEVELS.find((l) => l.value === v)?.label ?? v;

/** Can a goal at `child` level sit under a goal at `parent` level? Only under a bigger one. */
export const canSitUnder = (child: string, parent: string) => levelRank(parent) > levelRank(child);

const lastDayOfMonth = (d: string) => addDays(addMonths(`${d.slice(0, 8)}01`, 1), -1);

/** The "by" date a new goal gets from its level (the person can change it). */
export function defaultTargetDate(level: GoalLevel, today: string): string {
	switch (level) {
		case 'tomorrow':
			return addDays(today, 1);
		case 'week':
			return addDays(today, 7 - weekday(today)); // this Sunday (today, if it's Sunday)
		case 'month':
			return lastDayOfMonth(today);
		case 'quarter': {
			const m = Number(today.slice(5, 7));
			const endMonth = Math.ceil(m / 3) * 3;
			return lastDayOfMonth(`${today.slice(0, 4)}-${String(endMonth).padStart(2, '0')}-01`);
		}
		case 'half_year':
			return addMonths(today, 6);
		default:
			return addMonths(today, 12 * Number(level.slice(-1)));
	}
}

export type GoalStatus = 'active' | 'reached' | 'missed' | 'let-go';

export function goalStatus(
	g: { achieved_at: string | null; dropped_at: string | null; target_date: string },
	today: string
): GoalStatus {
	if (g.achieved_at) return 'reached';
	if (g.dropped_at) return 'let-go';
	return today > g.target_date ? 'missed' : 'active';
}

export interface GoalProgressInput {
	tasksTotal: number;
	tasksDone: number;
	/** Each linked habit's consistency % (null = nothing to measure yet). */
	habitPercents: (number | null)[];
	childrenTotal: number;
	childrenReached: number;
}

export interface GoalProgress {
	parts: string[];
	/** Every linked task is done (and there is at least one): time to ask "Reached it?". */
	allTasksDone: boolean;
	/** 0–100 for the progress bar, or null when nothing is linked. */
	percent: number | null;
}

export function goalProgress(p: GoalProgressInput): GoalProgress {
	const parts: string[] = [];
	const shares: number[] = [];
	if (p.tasksTotal) {
		parts.push(`${p.tasksDone} of ${p.tasksTotal} linked task${p.tasksTotal === 1 ? '' : 's'} done`);
		shares.push(p.tasksDone / p.tasksTotal);
	}
	const measured = p.habitPercents.filter((x): x is number => x !== null);
	if (p.habitPercents.length) {
		if (measured.length) {
			const avg = Math.round(measured.reduce((a, b) => a + b, 0) / measured.length);
			parts.push(`habits ${avg}%`);
			shares.push(avg / 100);
		} else {
			parts.push('habits: too early to tell');
		}
	}
	if (p.childrenTotal) {
		parts.push(`${p.childrenReached} of ${p.childrenTotal} smaller goal${p.childrenTotal === 1 ? '' : 's'} reached`);
		shares.push(p.childrenReached / p.childrenTotal);
	}
	return {
		parts,
		allTasksDone: p.tasksTotal > 0 && p.tasksDone === p.tasksTotal,
		percent: shares.length ? Math.round((shares.reduce((a, b) => a + b, 0) / shares.length) * 100) : null
	};
}
