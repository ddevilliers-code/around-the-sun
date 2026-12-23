// Money's five screens (batch X-1, 23 Dec 2026): the dashboard and four working pages. Kept in
// one place so the doors, the redirects for old links and the tests can't disagree.

/** The four working pages, in the order of the doors. */
export const MONEY_DOORS = [
	{ href: '/money/sort', label: 'Sort', hint: 'Sort what came in and went out.' },
	{ href: '/money/plan', label: 'Plan', hint: 'Your budget, bills and subscriptions.' },
	{ href: '/money/tax', label: 'Tax', hint: 'Income this financial year and what to put aside.' },
	{ href: '/money/setup', label: 'Setup', hint: 'Accounts, category rules and the bank feed.' }
] as const;

/** Where each tab of the old single Money page lives now (links like /money?tab=income still work). */
export const OLD_TAB_HOME: Record<string, string> = {
	overview: '/money',
	tx: '/money/sort',
	budget: '/money/plan',
	bills: '/money/plan?tab=bills',
	income: '/money/tax',
	accounts: '/money/setup'
};
