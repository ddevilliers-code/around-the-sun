// Batch Y-1 (Dave, 24 Dec 2026): a search result opens the thing itself. After a page is
// drawn, this finds the row the address asked for (`show=<id>` matches `data-hit="<id>"`),
// opens whatever is folded around it, brings it to the middle of the screen (or, when it is
// too tall for that, to the top, just below the bar) and outlines it for a few seconds. With
// no row asked for, a named section (`fold=<key>`) is brought into view instead. It only
// looks at the page and scrolls: it changes nothing and keeps nothing.
import { tick } from 'svelte';
import { askedToShow } from './search-links.ts';

/** The event a row sends up the page when it is being shown, so what's around it can open. */
export const REVEAL = 'ats-reveal';
/** How long the outline stays. */
export const HIT_MS = 4000;
const TRIES = 14;
const PAUSE_MS = 90;
/** The screen's height that isn't free for a row: the top bar, a phone's bottom bar, a little air. */
const BARS_PX = 160;

/**
 * For a part of a page that can hide its inside (a fold, a column on a phone, one side of a
 * switch): run `open` when a search result inside it is being shown.
 */
export function onReveal(node: HTMLElement, open: (target: Element) => void) {
	let run = open;
	const hear = (e: Event) => run(e.target as Element);
	node.addEventListener(REVEAL, hear);
	return {
		update(next: (target: Element) => void) {
			run = next;
		},
		destroy() {
			node.removeEventListener(REVEAL, hear);
		}
	};
}

const pause = (ms: number) => new Promise((done) => setTimeout(done, ms));
const esc = (v: string) => (typeof CSS !== 'undefined' && CSS.escape ? CSS.escape(v) : v.replace(/[^a-zA-Z0-9_-]/g, ''));

let run = 0;
let lit: { el: Element; timer: ReturnType<typeof setTimeout> } | null = null;

function unlight() {
	if (!lit) return;
	clearTimeout(lit.timer);
	lit.el.classList.remove('hit-now');
	lit = null;
}

/** Show what the address asks for. Safe to call after every page change: with nothing asked, it does nothing. */
export async function showHit(url: URL): Promise<void> {
	const { id, folds } = askedToShow(url);
	const mine = ++run;
	unlight();
	if (!id && !folds.length) return;
	// The page may still be drawing (a section opening, a list filling), so look a few times.
	for (let i = 0; i < TRIES; i++) {
		await tick();
		if (mine !== run) return; // a newer page change took over
		const row = id ? document.querySelector(`[data-hit="${esc(id)}"]`) : null;
		if (row) return reveal(row, mine, true);
		// No row asked for: a section. (A row that never turns up leaves the page where it opened.)
		const section = !id ? document.querySelector(`[data-fold="${esc(folds[folds.length - 1])}"]`) : null;
		if (section) return reveal(section, mine, false);
		await pause(PAUSE_MS);
	}
}

async function reveal(el: Element, mine: number, outline: boolean) {
	// Tell what's around it to open: folds, a phone's column, the other side of a switch.
	el.dispatchEvent(new CustomEvent(REVEAL, { bubbles: true }));
	// Folded details around it, and the row's own details (a bill's or a budget line's).
	for (let d = el.parentElement?.closest('details'); d; d = d.parentElement?.closest('details') ?? null) (d as HTMLDetailsElement).open = true;
	const own = el.matches('details') ? el : el.querySelector(':scope > details');
	if (outline && own) (own as HTMLDetailsElement).open = true;
	await tick();
	await pause(30);
	if (mine !== run) return;
	if (!outline) return el.scrollIntoView({ block: 'start' });
	el.classList.add('hit-now');
	lit = { el, timer: setTimeout(unlight, HIT_MS) };
	// A row that fits sits in the middle of the screen. One too tall for that (a bill or a budget
	// line opened on a phone) starts just below the top bar, so its name is the first thing you see.
	const tall = el.getBoundingClientRect().height > window.innerHeight - BARS_PX;
	el.scrollIntoView({ block: tall ? 'start' : 'center' });
}
