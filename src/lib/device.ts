// Small choices remembered on this device only: folded sections, the Dump's sort, the
// Plan screen's Day | Dump side, the voice draft, the last way you opened mail.
// Never sent anywhere. If the browser won't store anything (e.g. private browsing),
// the app just uses its usual choice.
// Clean-up pass 3, 3 Dec 2026: this used to be written out in five places.

/** The saved value, or null if there isn't one (or storage isn't available). */
export function remembered(key: string): string | null {
	try {
		return localStorage.getItem(key);
	} catch {
		return null;
	}
}

/** Saves a value on this device; null forgets it. Does nothing if storage isn't available. */
export function remember(key: string, value: string | null): void {
	try {
		if (value === null) localStorage.removeItem(key);
		else localStorage.setItem(key, value);
	} catch {
		// storage unavailable: the choice still holds until the page is closed
	}
}
