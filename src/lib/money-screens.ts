// Money's five screens (batch X-1, 23 Dec 2026): the dashboard and four working pages. Kept in
// one place so the doors, the redirects for old links and the tests can't disagree.
// Batch Y-1 (Dave, 24 Dec 2026: "Invoice tab's missing"): Invoices is a door too. Its pages keep
// their own address (/invoices) and show the same doors, so it reads as part of Money.

/** Money's doors, in order: the four working pages, with Invoices beside Tax. */
export const MONEY_DOORS = [
	{ href: '/money/sort', label: 'Sort', hint: 'Sort what came in and went out.' },
	{ href: '/money/plan', label: 'Plan', hint: 'Your budget, bills and subscriptions.' },
	{ href: '/money/tax', label: 'Tax', hint: 'Income this financial year and what to put aside.' },
	{ href: '/invoices', label: 'Invoices', hint: 'Your invoices, clients and who owes you.' },
	{ href: '/money/setup', label: 'Setup', hint: 'Accounts, category rules and the bank feed.' }
] as const;

/** How far ahead a month stepper goes (to see what falls due), on the dashboard and on Plan. */
export const MONTHS_AHEAD = 12;

/** The door a page sits behind ("/money/plan" and "/invoices/…" each have one); none on the dashboard. */
export function doorFor(pathname: string) {
	const here = pathname.replace(/\/$/, '');
	return MONEY_DOORS.find((d) => here === d.href || here.startsWith(`${d.href}/`));
}

/** Where each tab of the old single Money page lives now (links like /money?tab=income still work). */
export const OLD_TAB_HOME: Record<string, string> = {
	overview: '/money',
	tx: '/money/sort',
	budget: '/money/plan',
	bills: '/money/plan?tab=bills',
	income: '/money/tax',
	accounts: '/money/setup'
};
