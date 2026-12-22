// The app's menu, in order. Batch O-3 (Dave, 11 Dec 2026): the four stages of the day come
// first (Capture → Plan → Do → Review), then the areas. A console menu (side menu on a PC
// or iPad, bottom bar on a phone) shows them (batch O-2). Add a line here and it appears
// in the menu. Email joins later.
// Batch P-1 (Dave, 11 Dec 2026): fewer areas. Tasks and Calendar sit inside Plan (the board's
// Backlog is the task list; the calendar is its Scheduled tab), and Habits, Goals and Food
// sit together under Body & Mind. Every old address still works.

/** The loop, always in the same place: top of the side menu, the phone's bottom bar. */
export const STAGES = [
	{ href: '/capture', label: 'Capture', icon: 'capture' },
	{ href: '/week', label: 'Plan', icon: 'plan' },
	{ href: '/today', label: 'Do', icon: 'today' },
	{ href: '/plan/review', label: 'Review', icon: 'review' }
] as const;

export const AREAS = [
	// Habits, Goals, Food and Workout, as tabs (batch P-1).
	{ href: '/life', label: 'Body & Mind', icon: 'habits' },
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
	'/timer': '/today',
	// Batch P-1: the task list, the day planner and the calendar are part of Plan.
	'/plan': '/week',
	'/calendar': '/week',
	'/habits': '/life',
	'/goals': '/life',
	'/food': '/life'
};

/** The menu line a page belongs to ("/food/recipes/…" → Body & Mind). The longest match wins,
 *  so "/plan/review" is Review, not Plan. Anything else counts as Do (Today). */
export function sectionOf(pathname: string): Section {
	const under = (p: string, base: string) => p === base || p.startsWith(`${base}/`);
	const own = SECTIONS.filter((s) => under(pathname, s.href)).sort((a, b) => b.href.length - a.href.length)[0];
	// A page's own menu line wins over a "lives under" rule that is less exact ("/plan/review" over "/plan").
	const also = Object.entries(ALSO).filter(([from]) => under(pathname, from)).sort((a, b) => b[0].length - a[0].length)[0];
	if (also && (!own || also[0].length > own.href.length)) pathname = also[1];
	const hits = SECTIONS.filter((s) => under(pathname, s.href)).sort((a, b) => b.href.length - a.href.length);
	return hits[0] ?? STAGES[2];
}

/** The other places in the menu, under the areas. Dev shows only for developers. */
export const EXTRAS = [
	{ href: '/settings', label: 'Settings', icon: 'settings' },
	{ href: '/safety', label: 'Safety', icon: 'safety' },
	{ href: '/dev', label: 'Dev', icon: 'dev' }
] as const;

/** Batch Q-2: search sits in the top bar, not in the menu. */
export const SEARCH = { href: '/search', label: 'Search' } as const;

/**
 * Batch W-1 (Dave, 22 Dec 2026): Money is one tap away everywhere. It sits straight under the
 * four stages in the side menu and has its own spot in the phone's bar. Its address is the same.
 */
export const PINNED = AREAS.filter((a) => a.href === '/money');

/** The phone's bottom bar: the four stages, then Money. Everything else opens from More. */
export const PHONE_BAR = [...STAGES, ...PINNED].map((s) => s.href) as readonly string[];

/** Which menu line is lit for a page: Settings, Safety and Dev are their own; anything else is its section. */
export function areaOf(pathname: string): string {
	if (pathname === SEARCH.href) return SEARCH.href; // batch Q-2: search is its own place, no menu line lit
	const extra = EXTRAS.find((e) => pathname === e.href || pathname.startsWith(`${e.href}/`));
	return extra ? extra.href : sectionOf(pathname).href;
}

/** The words for the top bar: where you are. */
export function areaLabel(pathname: string): string {
	const href = areaOf(pathname);
	return [...SECTIONS, ...EXTRAS, SEARCH].find((s) => s.href === href)?.label ?? '';
}

/** Tabs inside an area (batch P-1). Each tab is a page of its own, so every address keeps working. */
export const LIFE_TABS = [
	{ href: '/habits', label: 'Habits' },
	{ href: '/goals', label: 'Goals' },
	{ href: '/food', label: 'Food' },
	{ href: '/life/workout', label: 'Workout' }
] as const;

/** Plan's tabs: four are the board's columns, the fifth is the calendar. */
export const PLAN_TABS = [
	{ href: '/week?col=backlog', label: 'Backlog' },
	{ href: '/week', label: 'This week' },
	{ href: '/week?col=today', label: 'Today' },
	{ href: '/week?col=done', label: 'Done' },
	{ href: '/calendar', label: 'Scheduled' }
] as const;

/** The tab strip to show above a page, and which tab is lit; null = no strip. The board
 *  itself (/week) draws its own, so its columns can switch without a page load. */
export function subTabsFor(pathname: string): { label: string; tabs: readonly { href: string; label: string }[]; on: string } | null {
	const under = (base: string) => pathname === base || pathname.startsWith(`${base}/`);
	const life = LIFE_TABS.find((t) => under(t.href));
	if (life) return { label: 'Body & Mind', tabs: LIFE_TABS, on: life.href };
	if (under('/calendar')) return { label: 'Plan', tabs: PLAN_TABS, on: '/calendar' };
	return null;
}
