// The Dump's order: time-sensitive first, then important, then less important.
// Within a rank: earliest due date first (no due date last), then oldest first.

export const RANKS = [
	{ value: 'time_sensitive', label: 'Time-sensitive' },
	{ value: 'important', label: 'Important' },
	{ value: 'less_important', label: 'Less important' }
] as const;

export type Rank = (typeof RANKS)[number]['value'];

export const isRank = (v: unknown): v is Rank => RANKS.some((r) => r.value === v);

export const rankLabel = (v: string | null) => RANKS.find((r) => r.value === v)?.label ?? 'Not ranked';

interface Rankable {
	rank: string | null;
	due_date: string | null;
	created_at: string;
}

const rankOrder = (r: string | null) => {
	const i = RANKS.findIndex((x) => x.value === r);
	return i === -1 ? RANKS.length : i;
};

export function compareDump(a: Rankable, b: Rankable): number {
	return (
		rankOrder(a.rank) - rankOrder(b.rank) ||
		(a.due_date ?? '9999-12-31').localeCompare(b.due_date ?? '9999-12-31') ||
		a.created_at.localeCompare(b.created_at)
	);
}

/**
 * Tapping the flag (Dave, 30 Nov 2026): unranked → time-sensitive (red) → important (yellow)
 * → less important (green) → back to time-sensitive. There's no way back to "unranked".
 */
export function nextRank(r: string | null | undefined): Rank {
	const i = RANKS.findIndex((x) => x.value === r);
	return RANKS[(i + 1) % RANKS.length].value;
}

/** Still in "To sort": no category or no rank yet. */
export const needsSorting = (t: { category_id: string | null; rank: string | null }) =>
	!t.category_id || !t.rank;
