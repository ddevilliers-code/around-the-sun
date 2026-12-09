// The app's sections, in wheel order (batch H-0, Dave, 3 Dec 2026: "one button and a
// scroll, like the Apple alarm", instead of a row of tabs). Add a new section here and
// it appears in the wheel. Money and Email join later.

export const SECTIONS = [
	{ href: '/today', label: 'Today', icon: 'today' },
	{ href: '/plan', label: 'Plan', icon: 'plan' },
	{ href: '/calendar', label: 'Calendar', icon: 'calendar' },
	{ href: '/habits', label: 'Habits', icon: 'habits' },
	{ href: '/goals', label: 'Goals', icon: 'goals' },
	{ href: '/food', label: 'Food', icon: 'food' },
	// Batch D-1 (9 Dec 2026): Money. Invoices moved inside it (Money → Business); the
	// /invoices pages stay where they are and count as part of Money.
	{ href: '/money', label: 'Money', icon: 'money' }
] as const;
export type Section = (typeof SECTIONS)[number];

/** The section a page belongs to ("/food/recipes/…" → Food). Anything else counts as Today. */
export function sectionOf(pathname: string): Section {
	if (pathname === '/invoices' || pathname.startsWith('/invoices/')) pathname = '/money';
	return SECTIONS.find((s) => pathname === s.href || pathname.startsWith(`${s.href}/`)) ?? SECTIONS[0];
}

/** Batch M-0: the saved favourites, keeping only real sections, at most 3 (settings and the wheel). */
export const cleanFavourites = (saved: unknown): string[] =>
	(Array.isArray(saved) ? saved : []).filter((h): h is string => SECTIONS.some((s) => s.href === h)).slice(0, 3);
