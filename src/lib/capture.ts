// Batch O-3: the line under the Capture box. Nothing is sorted without you: a dumped item
// with a full suggestion (category and rank) takes one tap; the rest need you to pick.
import { needsSorting } from './ranking.ts';
import { dumpShelf } from './focus-helpers.ts';

/**
 * What waits in To sort: open, not parked (waiting on someone, someday), still missing a
 * category or a rank, and not planned for a later day.
 * Batch Z-2: a task added from Today's one line is on today and still waits here, so it counts.
 * One rule, used by Capture's list and by the week board's "To sort" number, so they agree.
 */
export function waitsToSort(t: Parameters<typeof needsSorting>[0] & Parameters<typeof dumpShelf>[0] & { planned_for: string | null }, today: string): boolean {
	return (!t.planned_for || t.planned_for <= today) && needsSorting(t) && dumpShelf(t) === 'dump';
}

export interface CaptureSummary {
	total: number;
	/** Have a category and rank suggested: "Accept all" sorts them in one tap. */
	suggested: number;
	/** No full suggestion: you pick. */
	needYou: number;
	text: string;
}

export function captureSummary(unsorted: { ai_suggestion?: { category_id: string | null; rank: string | null } | null }[]): CaptureSummary {
	const suggested = unsorted.filter((t) => t.ai_suggestion?.category_id && t.ai_suggestion?.rank).length;
	const needYou = unsorted.length - suggested;
	const text = !unsorted.length
		? 'Nothing to sort. All clear.'
		: suggested && needYou
			? `${suggested} ready to accept, ${needYou} need${needYou === 1 ? 's' : ''} you.`
			: suggested
				? `${suggested} ready to accept in one tap.`
				: `${needYou} need${needYou === 1 ? 's' : ''} you.`;
	return { total: unsorted.length, suggested, needYou, text };
}
