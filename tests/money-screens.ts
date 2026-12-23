// Money's screens as text (batch X-1, 23 Dec 2026). Money was one page file until X-1; now it
// is a frame, a dashboard, four working pages and the parts they are built from. Tests that
// check "the Money screen says …" read them all through here, so a section that moves from one
// screen to another is still found, and one that is dropped is not.
import { readFileSync, readdirSync } from 'node:fs';

const ROUTES = 'src/routes/(app)/money';
const PARTS = 'src/lib/components/money';

const walk = (dir: string, ext: string): string[] =>
	readdirSync(dir, { withFileTypes: true }).flatMap((d) => (d.isDirectory() ? walk(`${dir}/${d.name}`, ext) : d.name.endsWith(ext) ? [`${dir}/${d.name}`] : []));
const text = (files: string[]) => files.map((f) => readFileSync(f, 'utf8')).join('\n');

/** Every Money screen file: the frame, the dashboard, the working pages and Money's own parts. */
export const moneyScreenFiles = () => [...walk(ROUTES, '.svelte'), ...walk(PARTS, '.svelte')].sort();
/** All of them as one text. */
export const moneyScreens = () => text(moneyScreenFiles());

/** The four working pages (Sort, Plan, Tax, Setup) share one file, as they did when they were tabs. */
export const WORK = `${ROUTES}/Work.svelte`;
/** One working view's block of that file: 'tx' (Sort), 'budget' and 'bills' (Plan), 'income' (Tax), 'accounts' (Setup). */
export function workView(id: 'tx' | 'budget' | 'bills' | 'income' | 'accounts'): string {
	const all = readFileSync(WORK, 'utf8');
	const from = all.indexOf(`{#if tab === '${id}'}`);
	if (from < 0) return '';
	const next = all.indexOf('<!-- =================', from);
	// Setup's snippets (one account, one bank account) sit just above its block.
	const start = id === 'accounts' ? all.lastIndexOf('<!-- =================', from) : from;
	return all.slice(start, next < 0 ? all.indexOf('</main>', from) : next);
}

/**
 * Batch X-1 (23 Dec 2026): where each section of the old Overview tab lives now. The Overview
 * became the dashboard, so these stopped being fold sections of the working pages. Each row
 * names the dashboard part that shows it now and words that part must still say. tests/w1.test.ts
 * ("nothing lost") and tests/x1.test.ts both check every row.
 */
export const OVERVIEW_NOW: { was: string; now: string; says: string[] }[] = [
	{ was: 'money-week (This week’s money)', now: `${ROUTES}/+page.svelte`, says: ['This week’s money', '<WeekStrip steps={data.steps} />'] },
	{ was: 'money-overview-safe (Safe to spend till payday)', now: `${PARTS}/AccountsCard.svelte`, says: ['Safe to spend till payday', 'How it’s worked out', 'Bills due from it before payday', 'Minimum buffer', 'Set aside', 'After this month’s super', 'Based on the balance you entered', 'Balance from the bank'] },
	{ was: 'money-overview-week (This week against your allowance)', now: `${PARTS}/AccountsCard.svelte`, says: ['This week:', 'of your {formatMoney(week.allowance)} allowance', 'Set your weekly allowance on'] },
	{ was: 'money-overview-business (owed, overdue, tax this year)', now: `${PARTS}/AccountsCard.svelte`, says: ['Owed to you (invoices sent, not paid)', 'Overdue invoices', 'Tax to set aside this year (estimate)', 'Open Invoices →'] },
	{ was: 'money-overview-balances (each balance, its source and date, other currencies)', now: `${PARTS}/AccountsCard.svelte`, says: ['can’t touch', 'not in the totals', 'other currenc', 'from the bank', 'typed by you'] },
	{ was: 'money-overview-graphs: spending by category, this month', now: `${PARTS}/Donut.svelte`, says: ['Everything spent', 'bills included', 'Biggest first'] },
	{ was: 'money-overview-graphs: money in and out, last 8 weeks', now: `${PARTS}/ViewInOut.svelte`, says: ['Money in', 'Money out', 'The figures', 'Moves between your own accounts and other currencies are left out.'] },
	{ was: 'money-overview-graphs: this month against your budget', now: `${PARTS}/ViewOver.svelte`, says: ['Everything with a limit', 'Red and orange always come first.'] },
	// Batch Y-1: Money's header (title, way back, doors) is its own part now, shared with the Invoices pages.
	{ was: 'the "N transactions to sort" link', now: `${PARTS}/MoneyHead.svelte`, says: ["d.href === '/money/sort' && waiting", '{waiting} to sort'] }
];
/** The old Overview's fold sections that are dashboard parts now (so they are no longer `<Fold key=…>`). */
export const OVERVIEW_FOLDS_GONE = ['money-week', 'money-overview-safe', 'money-overview-week', 'money-overview-business', 'money-overview-balances', 'money-overview-graphs'];

/** Money's server code: the shared loader, the shared actions, and each screen's own file. */
export const moneyServerFiles = () => ['src/lib/server/money/load.ts', 'src/lib/server/money/actions.ts', 'src/lib/server/money/dashboard.ts', ...walk(ROUTES, '.ts')].filter((f) => { try { readFileSync(f); return true; } catch { return false; } });
export const moneyServer = () => text(moneyServerFiles());
