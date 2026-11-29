// Time estimates for tasks, always with their source (CLAUDE.md §8: time
// estimates show where they come from; never invent figures).
// Order: the time you set → learned from past timed runs → the AI's first guess → the 30-min default.
import { DEFAULT_TASK_MINUTES } from './load-check.ts';

/** Runs longer than this are probably a forgotten timer: shown as "check this run", not learned from. */
export const MAX_SANE_RUN_MINUTES = 12 * 60;
/** How many recent finished tasks the learning looks at. */
export const LEARN_FROM_LAST = 5;

/** "Reply to  Emails " and "reply to emails" are the same task. */
export const sameTaskKey = (title: string) => title.trim().toLowerCase().replace(/\s+/g, ' ');

export function median(values: number[]): number {
	const s = [...values].sort((a, b) => a - b);
	const mid = Math.floor(s.length / 2);
	return s.length % 2 ? s[mid] : (s[mid - 1] + s[mid]) / 2;
}

/** One finished task's total timed minutes (all its runs added up). */
export interface FinishedSample {
	title: string;
	quantity: number | null;
	minutes: number;
	/** When it was finished (for "most recent first"). */
	at: string;
}

export interface Learned {
	/** Minutes per item (per 1 of quantity). */
	perItem: number;
	runs: number;
}

/** Per task title: the median minutes-per-item of its last 5 finished, timed runs. */
export function learn(samples: FinishedSample[]): Map<string, Learned> {
	const byKey = new Map<string, FinishedSample[]>();
	for (const s of samples) {
		if (s.minutes <= 0) continue;
		const key = sameTaskKey(s.title);
		byKey.set(key, [...(byKey.get(key) ?? []), s]);
	}
	const out = new Map<string, Learned>();
	for (const [key, list] of byKey) {
		const recent = list.sort((a, b) => b.at.localeCompare(a.at)).slice(0, LEARN_FROM_LAST);
		out.set(key, { perItem: median(recent.map((s) => s.minutes / Math.max(1, s.quantity ?? 1))), runs: recent.length });
	}
	return out;
}

export type EstimateSource = 'set' | 'learned' | 'ai' | 'default';

export interface Estimate {
	minutes: number;
	source: EstimateSource;
	runs: number;
	label: string;
}

export function estimateFor(
	task: { title: string; estimate_minutes: number | null; quantity: number | null; ai_estimate_minutes?: number | null },
	learned: Map<string, Learned>
): Estimate {
	if (task.estimate_minutes) {
		return { minutes: task.estimate_minutes, source: 'set', runs: 0, label: `${task.estimate_minutes} min · you set` };
	}
	const l = learned.get(sameTaskKey(task.title));
	if (l) {
		const minutes = Math.max(1, Math.round(l.perItem * Math.max(1, task.quantity ?? 1)));
		return {
			minutes,
			source: 'learned',
			runs: l.runs,
			label: `≈ ${minutes} min · learned from ${l.runs} run${l.runs === 1 ? '' : 's'}`
		};
	}
	if (task.ai_estimate_minutes) {
		return { minutes: task.ai_estimate_minutes, source: 'ai', runs: 0, label: `≈ ${task.ai_estimate_minutes} min · AI guess` };
	}
	return { minutes: DEFAULT_TASK_MINUTES, source: 'default', runs: 0, label: `${DEFAULT_TASK_MINUTES} min · estimate` };
}
