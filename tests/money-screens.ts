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

/** Money's server code: the shared loader, the shared actions, and each screen's own file. */
export const moneyServerFiles = () => ['src/lib/server/money/load.ts', 'src/lib/server/money/actions.ts', 'src/lib/server/money/dashboard.ts', ...walk(ROUTES, '.ts')].filter((f) => { try { readFileSync(f); return true; } catch { return false; } });
export const moneyServer = () => text(moneyServerFiles());
