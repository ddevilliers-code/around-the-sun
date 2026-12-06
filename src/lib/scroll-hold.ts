// Batch L-1 (Dave's Dev card, 7 Dec 2026): "if I take anything off, it bounces to the top
// of the page". After a button press (any form sent on the same page), the page must stay
// where you were. If it jumps up by itself within a moment of the press, before you
// touch, scroll or type, it's put back. Leaving the page (a redirect) is never held.

/** How long after a press a jump counts as "by itself". */
export const HOLD_MS = 4000;
/** A smaller move is left alone. (Going back is safe even when the page got shorter: the
 * browser stops at the bottom of what's there.) */
export const JUMP_PX = 40;

export interface Hold {
	y: number;
	at: number;
	path: string;
}

/**
 * Where the page should go back to, or null to leave it alone.
 * `touched` = you touched, scrolled or typed since the press.
 */
export function holdBack(hold: Hold | null, now: number, y: number, path: string, touched: boolean): number | null {
	if (!hold || touched) return null;
	if (now - hold.at > HOLD_MS || path !== hold.path) return null;
	return hold.y - y > JUMP_PX ? hold.y : null;
}

/** Starts the guard for the whole app; returns the clean-up. */
export function startScrollHold(win: Window = window): () => void {
	let hold: Hold | null = null;
	let touched = false;
	const doc = win.document;

	let frame = 0;
	const pressed = () => {
		hold = { y: win.scrollY, at: Date.now(), path: win.location.pathname };
		touched = false;
		// The page can get shorter for a moment while the list redraws; the browser then
		// pulls the scroll up without a scroll event. So for the next few seconds (slow phone networks too), check every frame.
		win.cancelAnimationFrame(frame);
		const watch = () => {
			scrolled();
			if (hold && !touched && Date.now() - hold.at <= HOLD_MS) frame = win.requestAnimationFrame(watch);
		};
		frame = win.requestAnimationFrame(watch);
	};
	const user = () => (touched = true);
	const scrolled = () => {
		const back = holdBack(hold, Date.now(), win.scrollY, win.location.pathname, touched);
		if (back === null) return;
		// The page may be shorter for a moment while the list redraws: go as near as it allows.
		win.scrollTo({ top: back, behavior: 'instant' as ScrollBehavior });
	};

	doc.addEventListener('submit', pressed, true);
	for (const e of ['wheel', 'touchmove', 'keydown'] as const) win.addEventListener(e, user, { passive: true, capture: true });
	win.addEventListener('scroll', scrolled, { passive: true });
	return () => {
		win.cancelAnimationFrame(frame);
		doc.removeEventListener('submit', pressed, true);
		for (const e of ['wheel', 'touchmove', 'keydown'] as const) win.removeEventListener(e, user, { capture: true });
		win.removeEventListener('scroll', scrolled);
	};
}
