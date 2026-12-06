// Wheels only move when you mean them to (batch L-0, ADD-LATER 82: scrolling the page over
// a wheel in Settings could spin it and change what Save sent).
// - A wheel's value changes only while you're using it: a touch or click on it, the arrow
//   keys, or the mouse wheel once you've clicked it. Momentum after a swipe still counts.
// - The wheel putting itself back in place (a fold opening, the screen changing size) never
//   changes the value.
// - Scrolling the page past a wheel with a mouse or trackpad scrolls the page instead.

/** How long after a touch, click or key the wheel's own scrolling counts as yours. */
export const ARMED_MS = 1500;
/** While you keep it moving (momentum), each scroll extends that by this much. */
export const KEEP_MS = 600;

/** The rule on its own, with a clock you can pass in (for the tests). */
export function wheelIntent(now: () => number = () => performance.now()) {
	let until = -Infinity;
	let engaged = false;
	return {
		/** A touch, click or key on the wheel. */
		arm() {
			engaged = true;
			until = now() + ARMED_MS;
		},
		/** A click somewhere else: the mouse wheel scrolls the page again. */
		release() {
			engaged = false;
		},
		/** Should a mouse-wheel turn over it move the wheel (true) or the page (false)? */
		get engaged() {
			return engaged;
		},
		/** Is this scroll of the wheel the person's doing? Keeps counting while it keeps moving. */
		meant(): boolean {
			const t = now();
			if (t >= until) return false;
			until = Math.max(until, t + KEEP_MS);
			return true;
		}
	};
}

export type WheelIntent = ReturnType<typeof wheelIntent>;

/** Svelte action for the wheel's outer box: `use:guardWheel={intent}`. */
export function guardWheel(el: HTMLElement, intent: WheelIntent) {
	const arm = () => intent.arm();
	const away = (e: Event) => {
		if (!el.contains(e.target as Node)) intent.release();
	};
	const turn = (e: WheelEvent) => {
		if (intent.engaged) return intent.arm();
		// Not clicked yet: the page scrolls, the wheel stays put.
		e.preventDefault();
		const lines = e.deltaMode === 1 ? 16 : e.deltaMode === 2 ? window.innerHeight : 1;
		window.scrollBy(e.deltaX * lines, e.deltaY * lines);
	};
	el.addEventListener('pointerdown', arm);
	el.addEventListener('touchstart', arm, { passive: true });
	el.addEventListener('keydown', arm);
	el.addEventListener('wheel', turn, { passive: false });
	document.addEventListener('pointerdown', away, true);
	return {
		destroy() {
			el.removeEventListener('pointerdown', arm);
			el.removeEventListener('touchstart', arm);
			el.removeEventListener('keydown', arm);
			el.removeEventListener('wheel', turn);
			document.removeEventListener('pointerdown', away, true);
		}
	};
}
