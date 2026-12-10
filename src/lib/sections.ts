// The app's areas, in menu order. Batch O-2 (Dave, 10 Dec 2026): a console menu (side menu
// on a PC or iPad, bottom bar on a phone) replaced the section wheel of batch H-0. Add an
// area here and it appears in the menu. Email joins later.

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

/** The other places in the menu, under the areas. Dev shows only for developers. */
export const EXTRAS = [
	{ href: '/settings', label: 'Settings', icon: 'settings' },
	{ href: '/safety', label: 'Safety', icon: 'safety' },
	{ href: '/dev', label: 'Dev', icon: 'dev' }
] as const;

/** The four areas on a phone's bottom bar; the rest open from More. */
export const PHONE_BAR = ['/today', '/plan', '/calendar', '/money'] as const;

/** Which menu line is lit for a page: Settings, Safety and Dev are their own; anything else is its section. */
export function areaOf(pathname: string): string {
	const extra = EXTRAS.find((e) => pathname === e.href || pathname.startsWith(`${e.href}/`));
	return extra ? extra.href : sectionOf(pathname).href;
}

/** The words for the top bar: where you are. */
export function areaLabel(pathname: string): string {
	const href = areaOf(pathname);
	return [...SECTIONS, ...EXTRAS].find((s) => s.href === href)?.label ?? '';
}
