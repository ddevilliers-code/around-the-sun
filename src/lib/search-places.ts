// Batch Y-1 (Dave, 24 Dec 2026: "anything I search should take me to the right place"): the
// app's own places, so search can offer them. Typing "inv" offers Invoices, "tax" offers
// Money › Tax, "alerts" offers Settings › Alerts, opened at that section. This file is a list
// and a matcher: it reads nothing, keeps nothing and runs on the device, so places show the
// moment you type. tests/y1.test.ts checks every address has a page, and that every section
// named here is on that page.
import { SEARCH_MIN, cleanQuery } from './search.ts';

export interface Place {
	/** What it is called on screen. */
	name: string;
	/** Where it sits ("Money", "Settings"); empty for a page of its own. */
	within: string;
	/** The page's address. */
	page: string;
	/** A section of that page to open and bring into view (its fold key; a list when one sits inside another). */
	fold?: string;
	/** Other words people type for it. */
	words?: string;
}

/** How many places a search offers. */
export const PLACES_MAX = 5;

export const PLACES: readonly Place[] = [
	// The loop
	{ name: 'Capture', within: '', page: '/capture', words: 'dump brain add voice new task note' },
	{ name: 'Plan', within: '', page: '/week', words: 'week board sprint this week' },
	{ name: 'Backlog', within: 'Plan', page: '/week?col=backlog', words: 'tasks task list todo' },
	{ name: 'Day plan', within: 'Plan', page: '/plan', words: 'today tomorrow dump planner' },
	{ name: 'Calendar', within: 'Plan', page: '/calendar', words: 'scheduled events dates month appointments' },
	{ name: 'Do', within: '', page: '/today', words: 'today now frog tasks' },
	{ name: 'Timer', within: 'Do', page: '/timer', words: 'focus stopwatch countdown' },
	{ name: 'Nightly review', within: 'Review', page: '/plan/review', words: 'night evening check in checkin' },
	{ name: 'Weekly review', within: 'Review', page: '/review', words: 'week' },
	// Body & Mind
	{ name: 'Body & Mind', within: '', page: '/life', words: 'life health' },
	{ name: 'Habits', within: 'Body & Mind', page: '/habits', words: 'routine morning midday night streak' },
	{ name: 'Goals', within: 'Body & Mind', page: '/goals', words: 'targets achievements' },
	{ name: 'Food', within: 'Body & Mind', page: '/food', words: 'meals eat kitchen' },
	{ name: 'Shopping list', within: 'Food', page: '/food', fold: 'food-shopping', words: 'groceries buy shop' },
	{ name: 'Pantry', within: 'Food', page: '/food', fold: 'food-pantry', words: 'cupboard fridge' },
	{ name: 'Meal plan', within: 'Food', page: '/food', fold: 'food-plan', words: 'breakfast lunch dinner' },
	{ name: 'Recipes', within: 'Food', page: '/food', fold: 'food-recipes', words: 'cook cooking' },
	{ name: 'Cooking guide', within: 'Food', page: '/food', fold: 'food-cooking-guide', words: 'temperatures safe' },
	{ name: 'Food list', within: 'Food', page: '/food', fold: 'food-list', words: 'calories nutrition' },
	{ name: 'Workout', within: 'Body & Mind', page: '/life/workout', words: 'gym exercise training' },
	// Money
	{ name: 'Money', within: '', page: '/money', words: 'dashboard spending finance bank' },
	{ name: 'Sort', within: 'Money', page: '/money/sort', words: 'transactions bank statement categorise categorize spending' },
	{ name: 'Plan', within: 'Money', page: '/money/plan', words: 'limits' },
	{ name: 'Budget', within: 'Money › Plan', page: '/money/plan', fold: 'money-budget-lines', words: 'lines limits' },
	{ name: 'Bills and subscriptions', within: 'Money › Plan', page: '/money/plan?tab=bills', words: 'direct debits recurring' },
	{ name: 'Tax', within: 'Money', page: '/money/tax', words: 'income set aside ato super wages centrelink brackets' },
	{ name: 'Invoices', within: 'Money', page: '/invoices', words: 'owed clients' },
	{ name: 'New invoice', within: 'Money › Invoices', page: '/invoices', fold: 'invoice-new', words: 'create start' },
	{ name: 'Clients', within: 'Money › Invoices', page: '/invoices', fold: 'invoice-clients', words: 'customers' },
	{ name: 'Saved services and rates', within: 'Money › Invoices', page: '/invoices', fold: 'invoice-services', words: 'prices hourly' },
	{ name: 'Your business details', within: 'Money › Invoices', page: '/invoices', fold: 'invoice-business', words: 'abn address' },
	{ name: 'Setup', within: 'Money', page: '/money/setup', words: 'accounts' },
	{ name: 'Your accounts', within: 'Money › Setup', page: '/money/setup', fold: 'money-accounts-list', words: 'bank cash balances pockets' },
	{ name: 'Bank feed', within: 'Money › Setup', page: '/money/setup', fold: 'money-accounts-bank', words: 'banksync sync connection' },
	{ name: 'Category rules', within: 'Money › Setup', page: '/money/setup', fold: 'money-accounts-rules', words: 'auto sort' },
	{ name: 'Sub-categories', within: 'Money › Setup', page: '/money/setup', fold: 'money-accounts-categories', words: 'group nest under parent' },
	{ name: 'Allowance and set-aside', within: 'Money › Setup', page: '/money/setup', fold: 'money-accounts-settings', words: 'weekly tax percent' },
	// Settings and Safety
	{ name: 'Settings', within: '', page: '/settings', words: 'preferences options' },
	{ name: 'Look', within: 'Settings', page: '/settings', fold: 'settings-look', words: 'theme colours colors appearance dark light background font' },
	{ name: 'Categories', within: 'Settings', page: '/settings', fold: 'settings-categories', words: 'task' },
	{ name: 'Awake hours', within: 'Settings', page: '/settings', fold: 'settings-awake-hours-usual', words: 'wake sleep bedtime' },
	{ name: 'Alerts', within: 'Settings', page: '/settings', fold: 'settings-alerts', words: 'notifications reminders push morning' },
	{ name: 'Work and pay', within: 'Settings', page: '/settings', fold: 'settings-work-and-pay', words: 'shifts job rate' },
	{ name: 'Food and water', within: 'Settings', page: '/settings', fold: 'settings-food-likes-and-dislikes', words: 'likes dislikes diet' },
	{ name: 'App ideas', within: 'Settings', page: '/settings', fold: 'settings-app-ideas', words: 'feedback wish' },
	{ name: 'Backups', within: 'Settings', page: '/settings', fold: 'settings-backups', words: 'backup restore' },
	{ name: 'Download my data', within: 'Settings › Backups', page: '/settings', fold: 'settings-backups,settings-download', words: 'export' },
	{ name: 'Recently deleted', within: 'Settings', page: '/settings/deleted', words: 'bin trash undo restore' },
	{ name: 'Connected accounts', within: 'Settings', page: '/settings', fold: 'settings-connected-accounts', words: 'bank xero' },
	{ name: 'Google Calendar', within: 'Settings › Connected accounts', page: '/settings', fold: 'settings-connected-accounts,settings-google', words: 'gcal' },
	{ name: 'AI spending', within: 'Settings', page: '/settings', fold: 'settings-ai-spending', words: 'cost cap usage' },
	{ name: 'Account', within: 'Settings', page: '/settings', fold: 'settings-account', words: 'password email sign out log logout' },
	{ name: 'Pause all AI and syncs', within: 'Settings', page: '/settings', words: 'stop switch kill' },
	{ name: 'Safety', within: '', page: '/safety', words: 'guardrails' },
	{ name: 'Waiting for your OK', within: 'Safety', page: '/safety', fold: 'safety-waiting', words: 'proposals approve confirm' },
	{ name: 'Activity log', within: 'Safety', page: '/safety', fold: 'safety-log', words: 'history' }
];

/** A place's address, with the section to open on the way when it names one. */
export function placeHref(p: Place): string {
	if (!p.fold) return p.page;
	return `${p.page}${p.page.includes('?') ? '&' : '?'}fold=${p.fold}`;
}

/** The words of a name, lower case ("Body & Mind" → body, mind). */
const wordsOf = (s: string) => s.toLowerCase().split(/[^a-z0-9]+/).filter(Boolean);

/**
 * The places that match what was typed, best first, at most `max`. Every typed word must
 * start a word of the place: of its name (these come first, a name that starts with what
 * you typed before the rest), or of where it sits and its other words.
 */
export function findPlaces(query: string, max = PLACES_MAX): Place[] {
	const q = cleanQuery(query);
	const typed = wordsOf(q);
	if (q.length < SEARCH_MIN || !typed.length) return [];
	const starts = (have: string[]) => typed.every((t) => have.some((w) => w.startsWith(t)));
	const first = typed.join(' ');
	const scored: { p: Place; score: number; at: number }[] = [];
	PLACES.forEach((p, at) => {
		const name = wordsOf(p.name);
		if (starts(name)) scored.push({ p, score: name.join(' ').startsWith(first) ? 0 : 1, at });
		else if (starts([...name, ...wordsOf(p.within), ...wordsOf(p.words ?? '')])) scored.push({ p, score: 2, at });
	});
	return scored.sort((a, b) => a.score - b.score || a.at - b.at).slice(0, max).map((s) => s.p);
}
