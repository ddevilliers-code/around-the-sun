// Batch L-1 (7 Dec 2026): the plain rules behind the focus helpers (energy tags, waiting on
// someone, Someday, "Still want this?", early heads-up for repeats). Kept here so they're
// easy to test and the same on every screen.
import { addDays } from './recurrence.ts';

export const ENERGIES = [
	{ value: 'low', label: 'Low energy' },
	{ value: 'high', label: 'High energy' }
] as const;
export type Energy = (typeof ENERGIES)[number]['value'];
export const isEnergy = (v: unknown): v is Energy => v === 'low' || v === 'high';

/** Your check-in energy (1–5) as low / high; 3 or no check-in = no preference. */
export function energyToday(checkin: number | null | undefined): Energy | null {
	if (!checkin) return null;
	return checkin <= 2 ? 'low' : checkin >= 4 ? 'high' : null;
}

/**
 * Today's list with tasks that match your energy first, in the order they already had.
 * Nothing moves when there's no check-in, or it's a middling 3.
 */
export function energyFirst<T extends { energy?: string | null }>(list: T[], today: Energy | null): T[] {
	if (!today) return list;
	return [...list.filter((t) => t.energy === today), ...list.filter((t) => t.energy !== today)];
}

/** After this many days untouched in the Dump, an item gets a quiet "Still want this?". */
export const STILL_WANT_DAYS = 60;

interface DumpItem {
	created_at: string;
	kept_at?: string | null;
	due_date: string | null;
	planned_for: string | null;
	waiting_on?: string;
	someday?: boolean;
	repeat_kind?: string | null;
}

/** Sitting in the Dump for 60 days (since added, or since you last said Keep), with no date. */
export function askStillWant(t: DumpItem, today: string): boolean {
	if (t.due_date || t.repeat_kind || t.someday || t.waiting_on) return false;
	if (t.planned_for && t.planned_for >= today) return false;
	const since = (t.kept_at ?? t.created_at).slice(0, 10);
	return since <= addDays(today, -STILL_WANT_DAYS);
}

/** Where an open item belongs on the Dump side: the main list, Waiting on, or Someday. */
export function dumpShelf(t: { waiting_on?: string; someday?: boolean }): 'dump' | 'waiting' | 'someday' {
	if (t.waiting_on) return 'waiting';
	if (t.someday) return 'someday';
	return 'dump';
}

/**
 * Early heads-up (wish list 84): a dated task set to "show it N days early" shows on Today
 * from N days before it's due, so there's time (e.g. to get a script filled).
 */
export function headsUp(t: { due_date: string | null; show_early_days?: number; planned_for: string | null; waiting_on?: string; someday?: boolean }, today: string): boolean {
	const n = t.show_early_days ?? 0;
	if (!t.due_date || n <= 0 || t.waiting_on || t.someday) return false;
	if (t.planned_for === today) return false;
	return t.due_date >= today && addDays(t.due_date, -n) <= today;
}
