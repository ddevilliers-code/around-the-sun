// Batch Y-1 (Dave, 24 Dec 2026: "anything I search should take me to the right place"): where
// a search result lands. A result's address names the thing (`show=<its id>`) and, where it
// sits in a folded section that isn't drawn until opened, that section (`fold=<its key>`).
// The page then opens what's around the thing, brings it into view and outlines it for a few
// seconds (src/lib/show-hit.ts). These are plain addresses: nothing here reads or changes anything.
import { addDays, weekStart } from './recurrence.ts';
import { boardColumns } from './week-board.ts';
import { isAisle } from './food.ts';

/** An address that opens `page` on one thing. `folds`: the sections to open on the way, outermost first. */
export function landOn(page: string, id: string, folds: string[] = []): string {
	const [path, query = ''] = page.split('?');
	const p = new URLSearchParams(query);
	p.set('show', id);
	const tail = folds.length ? `&fold=${folds.join(',')}` : '';
	return `${path}?${p}${tail}`;
}

/** The calendar on one day. It names the month too: the calendar shows the month it is asked for, not the day's. */
export const calendarDay = (day: string) => `/calendar?m=${day.slice(0, 7)}&d=${day}`;

export interface TaskPlace {
	id: string;
	done_at: string | null;
	planned_for: string | null;
	due_date: string | null;
	sprint_week: string | null;
	waiting_on?: string | null;
	someday?: boolean | null;
}

/**
 * The page a task is on. Today's and tomorrow's are in the day plan; one with no day (or a
 * day that has passed) is in the Dump or on one of its shelves; later this week is on the
 * board; further out it shows on its day in the calendar. A finished one is in the board's
 * Done column this week; otherwise the calendar shows it on its due day, or, when a search
 * result sends you there, on the day it was planned for. (One that never had a day or a due
 * date and isn't in this week's Done column is on no screen: its address opens the Done
 * column, and nothing is outlined.)
 */
export function taskHome(t: TaskPlace, today: string): string {
	if (t.done_at) {
		// The Done column holds what was finished since the day before this week began (the week
		// page's own cut-off) and was on the week, or planned on a day of it.
		const since = `${addDays(weekStart(today), -1)}T00:00:00`;
		if (t.done_at.slice(0, 19) >= since && boardColumns([], [t], today).done.length) return landOn('/week?col=done', t.id);
		const day = t.due_date ?? t.planned_for;
		return day ? landOn(calendarDay(day), t.id) : landOn('/week?col=done', t.id);
	}
	const p = t.planned_for;
	if (!p || p <= today) return landOn('/plan', t.id);
	if (p === addDays(today, 1)) return landOn('/plan?day=tomorrow', t.id);
	// The board only holds the main list: something parked on Waiting or Someday shows on its day instead.
	if (p <= addDays(weekStart(today), 6) && !t.waiting_on && !t.someday) return landOn('/week', t.id);
	return landOn(calendarDay(p), t.id);
}

export const eventHome = (e: { id: string; day: string }) => landOn(calendarDay(e.day), e.id);
export const habitHome = (h: { id: string; active: boolean }) => landOn('/habits', h.id, [h.active ? 'habits-your-habits' : 'habits-switched-off']);
export const goalHome = (g: { id: string }) => landOn('/goals', g.id);

const aisleOf = (aisle: unknown) => (isAisle(aisle) ? aisle : 'other');
export const pantryHome = (p: { id: string; aisle: unknown }) => landOn('/food', p.id, ['food-pantry', `food-pantry-${aisleOf(p.aisle)}`]);
export const shoppingHome = (s: { id: string; aisle: unknown }) => landOn('/food', s.id, ['food-shopping', `food-shopping-${aisleOf(s.aisle)}`]);

export type Side = 'personal' | 'business';
export const billHome = (b: { id: string }, side: Side) => landOn(`/money/plan?tab=bills&side=${side}`, b.id, ['money-bills-list']);
export const budgetLineHome = (l: { id: string }, side: Side) => landOn(`/money/plan?side=${side}`, l.id, ['money-budget-lines']);
/** A transaction opens Sort on its side, the list filtered to the words that found it. */
export const transactionHome = (t: { id: string }, side: Side, find: string) => landOn(`/money/sort?side=${side}&find=${encodeURIComponent(find)}`, t.id);

/** The side an account's money belongs to: a pocket follows the account it sits in. No account: personal. */
export function sideOfAccount(accountId: string | null | undefined, accounts: { id: string; area: string; parent_id: string | null }[]): Side {
	const a = accounts.find((x) => x.id === accountId);
	const main = a?.parent_id ? accounts.find((x) => x.id === a.parent_id) : undefined;
	return (main ?? a)?.area === 'business' ? 'business' : 'personal';
}

/** What the address asks the page to show: the thing's id and the sections to open. */
export function askedToShow(url: URL): { id: string; folds: string[] } {
	return { id: url.searchParams.get('show') ?? '', folds: (url.searchParams.get('fold') ?? '').split(',').filter(Boolean) };
}
