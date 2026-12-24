// The frame's sizes, read from the code (batch Z-1, 24 Dec 2026).
// Every screen used to pick its own text sizes, page width and button heights (31 sizes of text,
// 7 page widths and 18 control heights were counted before this batch). Now they come from one
// short list in src/lib/theme.css ("Part 9: the frame"). This file reads every style rule in the
// app's screens and shared parts, so tests/z1.test.ts can check nothing drifts off that list.
import { readFileSync, readdirSync } from 'node:fs';

export const APP = 'src/routes/(app)';
export const PARTS = 'src/lib/components';

const walk = (dir: string): string[] =>
	readdirSync(dir, { withFileTypes: true }).flatMap((d) => (d.isDirectory() ? walk(`${dir}/${d.name}`) : [`${dir}/${d.name}`]));

/** Money's own screens and parts, and the Invoices pages under Money's header. They keep their
 *  own tight look (their tests pin it) and only take the shared left edge in this batch. */
export const moneyOwn = (f: string) => f.startsWith(`${APP}/money/`) || f.startsWith(`${PARTS}/money/`) || f.startsWith(`${APP}/invoices/`);

/** Every .svelte file the app's screens are drawn from. */
export const svelteFiles = (): string[] => [...walk(APP), ...walk(PARTS)].filter((f) => f.endsWith('.svelte')).sort();

/** The files the frame's sizes apply to: everything except Money's own. */
export const framed = (): string[] => svelteFiles().filter((f) => !moneyOwn(f));

export interface Rule {
	file: string;
	/** The @media (or similar) block the rule sits in, or ''. */
	media: string;
	selector: string;
	body: string;
}

/** The text of a file's <style> block, without comments. */
export function styleOf(src: string): string {
	const m = src.match(/<style[^>]*>([\s\S]*?)<\/style>/);
	return m ? m[1].replace(/\/\*[\s\S]*?\*\//g, '') : '';
}

/** The markup and script of a file: everything outside its <style> block. */
export const markupOf = (src: string): string => src.replace(/<style[^>]*>[\s\S]*?<\/style>/, '');

/** Splits a piece of CSS into its rules. A block such as @media is opened and its rules returned with its name. */
export function parse(css: string, file = '', media = ''): Rule[] {
	const out: Rule[] = [];
	let i = 0;
	while (i < css.length) {
		const open = css.indexOf('{', i);
		if (open < 0) break;
		const prelude = css.slice(i, open).trim();
		let depth = 1;
		let j = open + 1;
		while (j < css.length && depth > 0) {
			if (css[j] === '{') depth++;
			else if (css[j] === '}') depth--;
			j++;
		}
		const inner = css.slice(open + 1, j - 1);
		if (/^@(media|supports|container)\b/.test(prelude)) out.push(...parse(inner, file, prelude.replace(/\s+/g, ' ')));
		else if (!prelude.startsWith('@')) out.push({ file, media, selector: prelude.replace(/\s+/g, ' '), body: inner.replace(/\s+/g, ' ').trim() });
		i = j;
	}
	return out;
}

/** Every style rule in a file. */
export const rulesOf = (file: string): Rule[] => parse(styleOf(readFileSync(file, 'utf8')), file);

/** A rule's settings as [property, value] pairs. */
export const decls = (body: string): [string, string][] =>
	body
		.split(';')
		.map((d) => d.trim())
		.filter(Boolean)
		.map((d) => {
			const at = d.indexOf(':');
			return [d.slice(0, at).trim(), d.slice(at + 1).trim()] as [string, string];
		});

/** The value a rule gives a property (the last one wins), or undefined. */
export const valueOf = (r: Rule, prop: string): string | undefined => decls(r.body).filter(([p]) => p === prop).pop()?.[1];

/** A selector list's subjects: the last simple part of each selector ("form .row > button.x:hover" → "button.x:hover"). */
export const subjects = (selector: string): string[] =>
	selector.split(/,(?![^(]*\))/).map((s) => {
		const parts = s.trim().split(/\s*[>+~]\s*|\s+(?![^(]*\))/);
		return parts[parts.length - 1];
	});

/** True when a rule styles a control itself (a button, a field), not something inside one. */
export const isControl = (selector: string): boolean => subjects(selector).some((s) => /(^|[^\w.#-])(button|input|select|textarea)(?![\w-])/.test(s.replace(/:not\([^)]*\)|\[[^\]]*\]/g, '')));

/** "file :: selector" (with its @media block when it has one): how the lists in tests/z1.test.ts name a rule. */
export const nameOf = (r: Rule): string => `${r.file} :: ${r.media ? `${r.media} ` : ''}${r.selector}`;
