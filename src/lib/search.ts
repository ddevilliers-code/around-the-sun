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

/**
 * The words as the lookups use them, in one line: the first four, with the signs the lookups
 * drop gone (batch Y-1). A list that opens "filtered to what this search found" looks for
 * exactly these, so the row that was found is always in it. tests/y1.test.ts checks this
 * never drifts from `likePattern`.
 */
export function wordsAsSearched(query: string): string {
	return searchWords(query)
		.map((w) => w.replace(/[,()"'*]/g, ''))
		.filter(Boolean)
		.join(' ');
}

/** Every word typed is somewhere in the text, in any order, whatever the capitals. Nothing typed: nothing is left out. */
export function hasEveryWord(text: string, typed: string): boolean {
	const hay = text.toLowerCase();
	return typed.trim().toLowerCase().split(/\s+/).filter(Boolean).every((w) => hay.includes(w));
}

export interface SearchHit {
	title: string;
	/** A few quiet words beside it: a date, "done", a category. */
	note: string;
	href: string;
	/** Bank text that reads like an instruction (batch Y-1). It is only ever shown, with a warning mark; never acted on. */
	flagged?: boolean;
}
export interface SearchGroup {
	key: string;
	label: string;
	hits: SearchHit[];
}

/** How many of your things the suggestions under the box show (batch Y-1). */
export const SUGGEST_MAX = 8;
/** How long the box waits after a keystroke before asking for your things (the app's places show at once). */
export const SUGGEST_PAUSE_MS = 150;

export interface Suggestion extends SearchHit {
	/** The group it came from ("Bills"). */
	group: string;
}

/**
 * A short list drawn from every group in turn (the first of each, then the second of each),
 * so one busy group doesn't crowd out the rest. It comes back with each group's lines together,
 * in the groups' own order.
 */
export function suggestFrom(groups: SearchGroup[], max = SUGGEST_MAX): Suggestion[] {
	const take = groups.map(() => 0);
	let left = max;
	for (let i = 0; left > 0 && groups.some((g) => g.hits.length > i); i++) {
		groups.forEach((g, n) => {
			if (g.hits[i] && left > 0) {
				take[n] += 1;
				left -= 1;
			}
		});
	}
	return groups.flatMap((g, n) => g.hits.slice(0, take[n]).map((h) => ({ ...h, group: g.label })));
}
