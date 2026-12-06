// Weekly review maths: balance per life category, possible duplicates, and repeated
// tasks that could become habits. Pure functions (tested in tests/review-logic.test.ts).
// No invented figures: only counts and minutes that were actually logged.
import { sameTaskKey } from './estimates.ts';
import { addDays, weekStart } from './recurrence.ts';

/** The Monday–Sunday week to review: this week, or last week if it's Monday. */
export function reviewWeek(today: string): { start: string; end: string } {
	const thisMonday = weekStart(today);
	const start = today === thisMonday ? addDays(thisMonday, -7) : thisMonday;
	return { start, end: addDays(start, 6) };
}

export interface BalanceRow {
	category_id: string;
	name: string;
	/** Minutes actually timed this week (tasks and habits in this category). */
	minutes: number;
	/** Things finished this week: tasks ticked + habit ticks. */
	completed: number;
	/** Your gut-feel rating, 1–5, or null if not rated yet. */
	rating: number | null;
	/** Anything timed or finished in it this week (batch L-0: the rest are folded away). */
	used: boolean;
}

export function balance(input: {
	/** Hidden categories (Settings) are left out unless they were used or rated this week (batch L-0). */
	categories: { id: string; name: string; hidden?: boolean }[];
	doneTasks: { category_id: string | null }[];
	habitTicks: { category_id: string }[];
	timed: { category_id: string | null; minutes: number }[];
	ratings: { category_id: string; rating: number }[];
}): BalanceRow[] {
	return input.categories
		.map((c) => {
			const minutes = Math.round(input.timed.filter((t) => t.category_id === c.id).reduce((a, t) => a + t.minutes, 0));
			const completed = input.doneTasks.filter((t) => t.category_id === c.id).length + input.habitTicks.filter((t) => t.category_id === c.id).length;
			const rating = input.ratings.find((r) => r.category_id === c.id)?.rating ?? null;
			return { category_id: c.id, name: c.name, minutes, completed, rating, used: minutes > 0 || completed > 0, hidden: !!c.hidden };
		})
		.filter((r) => !r.hidden || r.used || r.rating !== null)
		.map(({ hidden: _hidden, ...row }) => row);
}

/** Open tasks that look like the same thing twice (same words, ignoring capitals and spaces). */
export function findDuplicates(open: { id: string; title: string }[], dismissed: string[] = []): { key: string; items: { id: string; title: string }[] }[] {
	const groups = new Map<string, { id: string; title: string }[]>();
	for (const t of open) {
		const k = sameTaskKey(t.title);
		groups.set(k, [...(groups.get(k) ?? []), t]);
	}
	return [...groups.entries()]
		.filter(([k, items]) => items.length > 1 && !dismissed.includes(k))
		.map(([key, items]) => ({ key, items }));
}

/**
 * Tasks you keep doing by hand: the same title finished 3+ times in the last 4 weeks,
 * that isn't already a repeating task or a habit. Only ever a suggestion.
 */
export function findHabitPatterns(
	doneLast4Weeks: { title: string; repeat_kind: string | null }[],
	habitNames: string[],
	dismissed: string[] = []
): { key: string; title: string; times: number }[] {
	const habits = new Set(habitNames.map(sameTaskKey));
	const counts = new Map<string, { title: string; times: number; repeating: boolean }>();
	for (const t of doneLast4Weeks) {
		const k = sameTaskKey(t.title);
		const c = counts.get(k) ?? { title: t.title, times: 0, repeating: false };
		counts.set(k, { title: c.title, times: c.times + 1, repeating: c.repeating || !!t.repeat_kind });
	}
	return [...counts.entries()]
		.filter(([k, c]) => c.times >= 3 && !c.repeating && !habits.has(k) && !dismissed.includes(k))
		.map(([key, c]) => ({ key, title: c.title, times: c.times }))
		.sort((a, b) => b.times - a.times);
}

/**
 * Batch L-1 (CLAUDE.md maintenance): the monthly check shows in the first weekly review of
 * each month, the review week that ends in the month's first 7 days.
 */
export const isMonthlyCheckWeek = (weekEnd: string) => Number(weekEnd.slice(8, 10)) <= 7;

export interface MonthlyCheck {
	ai: string;
	backup: string;
	accounts: string;
	updates: string;
}

/** The monthly check's four lines, from live figures (nothing made up). */
export function monthlyCheck(input: {
	spentUsd: number;
	capUsd: number;
	readable: boolean;
	lastBackupOk: string | null;
	google: { approved: boolean; lastError: string | null } | null;
}): MonthlyCheck {
	const g = input.google;
	return {
		ai: input.readable
			? `AI costs this month so far: ${input.spentUsd > 0 && input.spentUsd < 0.005 ? 'under US$0.01' : `US$${input.spentUsd.toFixed(2)}`} of your US$${input.capUsd.toFixed(2)} cap.`
			: 'AI costs: couldn’t read this month’s spending (AI features stay paused until it can).',
		backup: input.lastBackupOk
			? `Last checked backup: ${input.lastBackupOk.slice(0, 16).replace('T', ' ')} UTC.`
			: 'No checked backup yet: look at Settings → Backups.',
		accounts: g
			? `Connected: Google Calendar${g.lastError ? ` (problem: ${g.lastError})` : g.approved ? '' : ' (not approved yet)'}. Disconnect anything you don’t use in Settings.`
			: 'Connected accounts: none.',
		updates: 'App updates: ask Claude for this month’s update and cost check.'
	};
}
