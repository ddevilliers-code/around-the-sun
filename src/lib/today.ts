// Batch Z-2 (Dave, 24 Dec 2026: "the flow of things, just everything needs to tighten up"):
// the sums behind Today's four numbers, the count beside Do in the menu, and the small day
// strip in the PC's top bar. Pure, and used by both the screen and the menu, so the two can't
// disagree (tests/z2.test.ts, tests/z2-db.test.ts).
import { freeMinutes, toMinutes, type HabitBlock, type TimeSpan } from './load-check.ts';
import { timedBlocks, type BlockLike } from './work.ts';

/** Done of total for a day: every task planned for that day (the frog and tasks tucked into work blocks too). */
export function dayCount(tasks: { done_at: string | null }[]): { done: number; total: number } {
	return { done: tasks.filter((t) => t.done_at).length, total: tasks.length };
}

interface DueHabit {
	rating: number | null;
	skipped?: boolean;
}

/** Habits due today: ticked, of the ones you haven't skipped (the same count the habits card shows). */
export function habitCount(routines: { habits: DueHabit[] }[]): { done: number; total: number; skipped: number } {
	const all = routines.flatMap((r) => r.habits);
	const skipped = all.filter((h) => h.rating === null && h.skipped).length;
	return { done: all.filter((h) => h.rating !== null).length, total: all.length - skipped, skipped };
}

/** "Morning done · midday next": which routines are finished and which comes next. */
export function habitNote(routines: { label: string; habits: DueHabit[] }[]): string {
	const left = (r: { habits: DueHabit[] }) => r.habits.filter((h) => h.rating === null && !h.skipped).length;
	const withAny = routines.filter((r) => r.habits.length);
	if (!withAny.length) return 'None due today';
	const next = withAny.find((r) => left(r) > 0);
	if (!next) return 'All done for today';
	const finished = withAny.filter((r) => left(r) === 0 && r.habits.some((h) => h.rating !== null));
	const nextWords = `${next.label.toLowerCase()} next`;
	return finished.length ? `${finished.map((r) => r.label).join(', ')} done · ${nextWords}` : nextWords.charAt(0).toUpperCase() + nextWords.slice(1);
}

const clockOf = (m: number) => `${String(Math.floor(m / 60)).padStart(2, '0')}:${String(m % 60).padStart(2, '0')}`;

/**
 * Free minutes from now until bedtime: awake time left, minus what's fixed in it (events, work
 * with set times, Google's copies and habit blocks). Before you're up it's the whole day; after
 * bedtime it's 0. The same sum the week board uses for a day, started from now.
 */
export function freeLeft(wake: string, sleep: string, events: TimeSpan[], nowMinutes: number): number {
	const from = Math.max(toMinutes(wake), Math.min(nowMinutes, toMinutes(sleep)));
	return freeMinutes(clockOf(from), sleep, events);
}

/** How many fixed things are still to come or under way (a habit block counts as one). */
export function fixedLeft(events: TimeSpan[], nowMinutes: number): number {
	return events.filter((e) => toMinutes(e.ends) > nowMinutes).length;
}

export interface Fixed {
	id: string;
	title: string;
	starts: string;
	ends: string;
}

/** Awake hours for a day: that day's own times if you set them, else your usual ones. */
export function awakeHours(
	plan: { wake?: string | null; sleep?: string | null } | null | undefined,
	profile: { usual_wake?: string | null; usual_sleep?: string | null } | null | undefined
): { wake: string; sleep: string } {
	return { wake: (plan?.wake ?? profile?.usual_wake ?? '07:00').slice(0, 5), sleep: (plan?.sleep ?? profile?.usual_sleep ?? '22:00').slice(0, 5) };
}

/**
 * A day's fixed things, as Today shows them: your events, work blocks with set times, Google's
 * read-only copies, and the habit blocks at their set times.
 */
export function fixedThings(o: {
	events: Fixed[];
	blocks: BlockLike[];
	google: { id: string; title: string; starts: string | null; ends: string | null }[];
	habitBlocks: HabitBlock[];
}): Fixed[] {
	return [
		...o.events.map((e) => ({ id: e.id, title: e.title, starts: e.starts, ends: e.ends })),
		...timedBlocks(o.blocks).map((b) => ({ id: b.id, title: `${b.title} (work)`, starts: b.starts, ends: b.ends })),
		...o.google.filter((e) => e.starts && e.ends).map((e) => ({ id: e.id, title: `${e.title} (Google)`, starts: e.starts as string, ends: e.ends as string })),
		...o.habitBlocks.map((b) => ({ id: b.id, title: b.own ? b.title : `${b.title}: ${b.habits.map((h) => h.name).join(', ')}`, starts: b.starts, ends: b.ends }))
	];
}

/** The same things with the short names the day strip uses (a routine's block is just "Habits"). */
export const stripEvents = (fixed: Fixed[]) => fixed.map((e) => ({ title: e.id.startsWith('habits-') ? 'Habits' : e.title, starts: e.starts, ends: e.ends }));

/** Seven days of a habit as counts, for a screen reader: "5 done, 1 skipped, 1 missed". */
export function weekWords(cells: { state: string }[]): string {
	const n = (s: string) => cells.filter((c) => c.state === s).length;
	const parts = [n('done') ? `${n('done')} done` : '', n('skipped') ? `${n('skipped')} skipped` : '', n('missed') ? `${n('missed')} missed` : ''].filter(Boolean);
	return parts.length ? parts.join(', ') : 'nothing yet';
}
