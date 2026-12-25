// What every screen can do and where it can go, read from the code (batch Z-1, 24 Dec 2026).
// The whole app was moved onto one frame in three releases (Z-1 to Z-3). A restyle must not lose
// a button or a way to get somewhere, so before the first change this list was recorded
// (tests/frame-before.json, taken at commit 8b468e8) and tests/z1.test.ts compares the code with it.
//
// For each screen (a +page.svelte under src/routes/(app)) it follows the parts the screen is built
// from, plus the frames around it (+layout.svelte files), and collects:
//   actions: every named form action the screen can send ("?/tick", "/timer?/start")
//   links:   every fixed in-app address it links to ("/week", "/plan?day=tomorrow", "/focus/{}")
import { existsSync, readFileSync, readdirSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';

export const APP = 'src/routes/(app)';
const LIB = resolve('src/lib');
const unix = (p: string) => p.split('\\').join('/');

const walk = (dir: string): string[] =>
	readdirSync(dir, { withFileTypes: true }).flatMap((d) => (d.isDirectory() ? walk(`${dir}/${d.name}`) : [`${dir}/${d.name}`]));

/** Every screen of the app, as "today/+page.svelte". */
export const screens = (): string[] =>
	walk(APP)
		.filter((f) => f.endsWith('/+page.svelte'))
		.map((f) => f.slice(APP.length + 1))
		.sort();

/** A file and every .svelte part it pulls in, however deep. */
function withParts(file: string, seen = new Set<string>()): Set<string> {
	const abs = resolve(file);
	if (seen.has(abs) || !existsSync(abs)) return seen;
	seen.add(abs);
	for (const m of readFileSync(abs, 'utf8').matchAll(/from\s+'([^']+\.svelte)'/g)) {
		const spec = m[1];
		withParts(spec.startsWith('#lib/') || spec.startsWith('$lib/') ? join(LIB, spec.slice(5)) : resolve(dirname(abs), spec), seen);
	}
	return seen;
}

/** A screen's own files: itself and the parts it pulls in (not the frames around it). */
export const ownFiles = (screen: string): string[] => [...withParts(`${APP}/${screen}`)].map((f) => unix(f).slice(unix(resolve('.')).length + 1)).sort();

/** The files a screen is drawn from: itself, its parts, and each frame around it with its parts. */
export function filesOf(screen: string): string[] {
	const seen = new Set<string>();
	withParts(`${APP}/${screen}`, seen);
	let dir = dirname(`${APP}/${screen}`);
	for (;;) {
		withParts(`${dir}/+layout.svelte`, seen);
		if (unix(resolve(dir)) === unix(resolve(APP))) break;
		dir = dirname(dir);
	}
	return [...seen].map((f) => unix(f).slice(unix(resolve('.')).length + 1)).sort();
}

const ACTION = /(?:\/[\w\/[\]-]*)?\?\/[A-Za-z]\w*/g;
const LINK = /href="(\/[^"]*)"/g;
// Batch Z-2: a link can also be handed to a part as an option (the day planner's Today |
// Tomorrow switch gives `href: '/plan?day=tomorrow'` to the shared switch part, which draws
// the <a>). Counted as well, so the list only ever finds more links, never fewer.
const LINK_OPTION = /\bhref:\s*['"`](\/[^'"`]*)['"`]/g;

// Each screen's server file says which actions it accepts. Some screens name an action
// indirectly (act('tick') on the day planner; a snippet fed 'weekPick' on the week board), so
// the server's own list is the reference: an action counts as on the screen when the screen's
// code names it.
// (The brackets in "(app)" mean something to the file matcher, so the folder is matched with a wildcard.)
const servers = import.meta.glob('../src/routes/*/**/+page.server.ts');
export const serverFiles = () => Object.keys(servers).sort();

/** The action names a screen's own server file accepts. */
export async function serverActions(screen: string): Promise<string[]> {
	const load = servers[`../${APP}/${screen.replace('+page.svelte', '+page.server.ts')}`];
	if (!load) return [];
	const mod = (await load()) as { actions?: Record<string, unknown> };
	return Object.keys(mod.actions ?? {}).sort();
}

/** The named actions and fixed in-app links in one piece of code. `own` = the screen's server actions. */
export function inText(code: string, own: string[] = []): { actions: string[]; links: string[] } {
	const actions = new Set<string>();
	const links = new Set<string>();
	for (const m of code.matchAll(ACTION)) actions.add(m[0]);
	// Named through a helper or a snippet: act('tick'), move('weekPick', …), `?/${action}`.
	const indirect = /\?\/\{|\?\/\$\{|\bact\('/.test(code);
	for (const k of own) if (indirect && new RegExp(`['"\`]${k}['"\`]`).test(code)) actions.add(`?/${k}`);
	for (const m of [...code.matchAll(LINK), ...code.matchAll(LINK_OPTION)]) links.add(m[1].replace(/\{[^}]*\}/g, '{}').replace(/#.*$/, ''));
	return { actions: [...actions].sort(), links: [...links].sort() };
}

export type Inventory = Record<string, { actions: string[]; links: string[] }>;

/** The whole list, screen by screen. */
export async function inventory(): Promise<Inventory> {
	const out: Inventory = {};
	for (const s of screens()) out[s] = inText(filesOf(s).map((f) => readFileSync(f, 'utf8')).join('\n'), await serverActions(s));
	return out;
}
