// Batch Q-2: search in the top bar. This file is the pure part: tidying what was typed and
// the shape of a result. The lookups themselves are in src/lib/server/search.ts.

export const SEARCH_MIN = 2;
export const SEARCH_MAX = 60;
/** How many results each group shows. */
export const SEARCH_PER_GROUP = 8;

/** What was typed, trimmed, spaces squeezed, cut to a sensible length. */
export function cleanQuery(raw: unknown): string {
	return String(raw ?? '').replace(/\s+/g, ' ').trim().slice(0, SEARCH_MAX);
}

/** The words to look for (up to 4). Every word must be found; order doesn't matter. */
export function searchWords(query: string): string[] {
	const q = cleanQuery(query);
	if (q.length < SEARCH_MIN) return [];
	return q.split(' ').filter(Boolean).slice(0, 4);
}

/**
 * One word as a "contains" pattern for the database. The signs that mean "anything" to the
 * database (% and _) are made plain, so typing them finds them and nothing else, and the
 * signs that would break a list of conditions (commas, brackets, quotes) are dropped.
 */
export function likePattern(word: string): string {
	const plain = word.replace(/[,()"'*]/g, '').replace(/([\\%_])/g, '\\$1');
	return `%${plain}%`;
}

export interface SearchHit {
	title: string;
	/** A few quiet words beside it: a date, "done", a category. */
	note: string;
	href: string;
}
export interface SearchGroup {
	key: string;
	label: string;
	hits: SearchHit[];
}
