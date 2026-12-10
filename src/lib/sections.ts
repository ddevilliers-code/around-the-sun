// The app's menu, in order. Batch O-3 (Dave, 11 Dec 2026): the four stages of the day come
// first (Capture → Plan → Do → Review), then the areas. A console menu (side menu on a PC
// or iPad, bottom bar on a phone) shows them (batch O-2). Add a line here and it appears
// in the menu. Email joins later.

/** The loop, always in the same place: top of the side menu, the phone's bottom bar. */
export const STAGES = [
	{ href: '/capture', label: 'Capture', icon: 'capture' },
	{ href: '/week', label: 'Plan', icon: 'plan' },
	{ href: '/today', label: 'Do', icon: 'today' },
	{ href: '/plan/review', label: 'Review', icon: 'review' }
] as const;

export const AREAS = [
	// The full task list and day planner (the old Plan screen; its address is unchanged).
	{ href: '/plan', label: 'Tasks', icon: 'tasks' },
	{ href: '/calendar', label: 'Calendar', icon: 'calendar' },
	{ href: '/habits', label: 'Habits', icon: 'habits' },
	{ href: '/goals', label: 'Goals', icon: 'goals' },
	{ href: '/food', label: 'Food', icon: 'food' },
	// Batch D-1 (9 Dec 2026): Money. Invoices moved inside it (Money → Business); the
	// /invoices pages stay where they are and count as part of Money.
	{ href: '/money', label: 'Money', icon: 'money' }
] as const;

export const SECTIONS = [...STAGES, ...AREAS] as const;
export type Section = (typeof SECTIONS)[number];

/** Pages that live under a menu line with a different address. */
const ALSO: Record<string, string> = {
	'/invoices': '/money',
	'/review': '/plan/review', // the weekly review sits with Review
	'/focus': '/today',
	'/timer': '/today'
};

/** The menu line a page belongs to ("/food/recipes/…" → Food). The longest match wins, so
 *  "/plan/review" is Review, not Tasks. Anything else counts as Do (Today). */
export function sectionOf(pathname: string): Section {
	const under = (p: string, base: string) => p === base || p.startsWith(`${base}/`);
	for (const [from, to] of Object.entries(ALSO)) if (under(pathname, from)) pathname = to;
	const hits = SECTIONS.filter((s) => under(pathname, s.href)).sort((a, b) => b.href.length - a.href.length);
	return hits[0] ?? STAGES[2];
}

/** The other places in the menu, under the areas. Dev shows only for developers. */
export const EXTRAS = [
	{ href: '/settings', label: 'Settings', icon: 'settings' },
	{ href: '/safety', label: 'Safety', icon: 'safety' },
	{ href: '/dev', label: 'Dev', icon: 'dev' }
] as const;

/** The phone's bottom bar: the four stages. Everything else opens from More. */
export const PHONE_BAR = STAGES.map((s) => s.href) as readonly string[];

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
