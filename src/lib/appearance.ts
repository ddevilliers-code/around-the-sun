// The look, built from parts (batch O-1; Dave, 10 Dec 2026): "all the parts fit all the
// parts". Eight parts, each with a few choices; any mix works. This file is the ONE list:
// Settings, the server check, the page attributes and the tests all read it. The colours
// themselves live in theme.css (tests/o1.test.ts checks the two agree).
// Replaces the old four looks (Sci-fi / Clean × dark / light).

export const PARTS = {
	accent: {
		label: 'Accent colour',
		// `dark` is the bright shade used on dark backgrounds; `light` the deep shade on light ones.
		options: [
			{ value: 'green', label: 'Green', dark: '#3dff9a', light: '#097540' },
			{ value: 'lime', label: 'Lime', dark: '#b6f23c', light: '#4d6b00' },
			{ value: 'teal', label: 'Teal', dark: '#2ee6c8', light: '#00746a' },
			{ value: 'cyan', label: 'Cyan', dark: '#3fd8ff', light: '#00628c' },
			{ value: 'blue', label: 'Blue', dark: '#7aa2ff', light: '#2f5fd0' },
			{ value: 'violet', label: 'Violet', dark: '#b79cff', light: '#6a3fd0' },
			{ value: 'pink', label: 'Pink', dark: '#ff8ac4', light: '#b0246e' },
			{ value: 'red', label: 'Red', dark: '#ff7a70', light: '#b3261e' },
			{ value: 'orange', label: 'Orange', dark: '#ff7a3d', light: '#b8430a' },
			{ value: 'amber', label: 'Amber', dark: '#ffb547', light: '#8a5200' }
		]
	},
	base: {
		label: 'Background',
		options: [
			{ value: 'black', label: 'Black', mode: 'dark', bg: '#0a0a0a', panel: '#141414', panel2: '#1c1c1c', line: '#303030', text: '#f4f4f2', muted: '#a3a3a0' },
			{ value: 'ink', label: 'Ink', mode: 'dark', bg: '#070b10', panel: '#0e151d', panel2: '#141e29', line: '#24364a', text: '#e6f1f7', muted: '#93a9ba' },
			{ value: 'forest', label: 'Forest', mode: 'dark', bg: '#070d0a', panel: '#0d1611', panel2: '#132019', line: '#213528', text: '#eaf5ee', muted: '#94ab9d' },
			{ value: 'slate', label: 'Slate', mode: 'dark', bg: '#0f1420', panel: '#171e2e', panel2: '#202a3e', line: '#33405a', text: '#e8ecf4', muted: '#9daac0' },
			{ value: 'paper', label: 'Paper', mode: 'light', bg: '#f7f7f3', panel: '#ffffff', panel2: '#ecece6', line: '#cfcfc6', text: '#111111', muted: '#55554f' },
			{ value: 'cloud', label: 'Cloud', mode: 'light', bg: '#f2f4f8', panel: '#ffffff', panel2: '#e6eaf2', line: '#c5cedc', text: '#131a2a', muted: '#525e77' }
		]
	},
	type: {
		label: 'Lettering',
		options: [
			{ value: 'clean', label: 'Clean' },
			{ value: 'bold', label: 'Bold' },
			{ value: 'sci-fi', label: 'Sci-fi' },
			{ value: 'sharp', label: 'Sharp' },
			{ value: 'terminal', label: 'Terminal' }
		]
	},
	corners: {
		label: 'Corners',
		options: [
			{ value: 'square', label: 'Square' },
			{ value: 'small', label: 'Small' },
			{ value: 'soft', label: 'Soft' }
		]
	},
	mark: {
		label: 'Done mark',
		options: [
			{ value: 'lit', label: 'Lit' },
			{ value: 'filled', label: 'Filled' },
			{ value: 'tick', label: 'Tick' }
		]
	},
	glow: {
		label: 'Glow',
		options: [
			{ value: 'off', label: 'Off' },
			{ value: 'soft', label: 'Soft' },
			{ value: 'strong', label: 'Strong' }
		]
	},
	icons: {
		label: 'Menu icons',
		options: [
			{ value: 'line', label: 'Line' },
			{ value: 'solid', label: 'Solid' },
			{ value: 'bars', label: 'Bars' }
		]
	},
	density: {
		label: 'Spacing',
		options: [
			{ value: 'roomy', label: 'Roomy' },
			{ value: 'compact', label: 'Compact' }
		]
	}
} as const;

export type PartName = keyof typeof PARTS;
export type LookParts = Record<PartName, string>;
export const PART_NAMES = Object.keys(PARTS) as PartName[];

const has = (part: PartName, value: unknown): value is string => PARTS[part].options.some((o) => o.value === value);
export const partLabel = (part: PartName, value: string) => PARTS[part].options.find((o) => o.value === value)?.label ?? value;

/** Starting points. Lumen is Dave's pick (10 Dec 2026) and the app's default. */
export const PRESETS: Record<string, LookParts> = {
	Lumen: { accent: 'green', base: 'forest', type: 'clean', corners: 'small', mark: 'lit', glow: 'soft', icons: 'bars', density: 'roomy' },
	Signal: { accent: 'cyan', base: 'ink', type: 'sci-fi', corners: 'square', mark: 'lit', glow: 'strong', icons: 'line', density: 'compact' },
	Forge: { accent: 'orange', base: 'black', type: 'bold', corners: 'square', mark: 'filled', glow: 'off', icons: 'solid', density: 'roomy' },
	Slate: { accent: 'blue', base: 'slate', type: 'sharp', corners: 'soft', mark: 'tick', glow: 'off', icons: 'line', density: 'roomy' }
};
export const DEFAULT_PARTS: LookParts = PRESETS.Lumen;

/** Is this background dark or light? */
export const modeOf = (p: LookParts): 'dark' | 'light' => PARTS.base.options.find((o) => o.value === p.base)?.mode ?? 'dark';

/**
 * Anything (a saved mix, the cookie text, junk) → a complete, valid mix. Unknown or missing
 * parts fall back one by one, so an old saved mix keeps working when choices are added.
 */
export function parseParts(v: unknown, fallback: LookParts = DEFAULT_PARTS): LookParts {
	let src: Record<string, unknown> = {};
	if (typeof v === 'string') {
		const bits = v.split('.');
		PART_NAMES.forEach((n, i) => (src[n] = bits[i]));
	} else if (v && typeof v === 'object' && !Array.isArray(v)) src = v as Record<string, unknown>;
	const out = {} as LookParts;
	for (const n of PART_NAMES) out[n] = has(n, src[n]) ? (src[n] as string) : fallback[n];
	return out;
}

/** True only for a mix where every part is a known choice (what Settings may save). */
export const isParts = (v: unknown): v is LookParts =>
	!!v && typeof v === 'object' && !Array.isArray(v) && Object.keys(v).length === PART_NAMES.length && PART_NAMES.every((n) => has(n, (v as Record<string, unknown>)[n]));

/** The cookie text: the eight values in order, e.g. "green.forest.clean.small.lit.soft.bars.roomy". */
export const partsCookie = (p: LookParts) => PART_NAMES.map((n) => p[n]).join('.');

/** Someone who never picked a mix: Lumen, or its light twin if they were on a light look. */
export const partsFromOld = (theme: string | null | undefined): LookParts => (theme === 'light' ? { ...DEFAULT_PARTS, base: 'paper' } : DEFAULT_PARTS);

/** "Green · Forest · Clean · Small · Lit · Soft · Bars · Roomy" */
export const describeParts = (p: LookParts) => PART_NAMES.map((n) => partLabel(n, p[n])).join(' · ');

/** Which preset this mix is, if any. */
export const presetOf = (p: LookParts) => Object.keys(PRESETS).find((k) => PART_NAMES.every((n) => PRESETS[k][n] === p[n])) ?? null;

export function shuffleParts(rand: () => number = Math.random): LookParts {
	const out = {} as LookParts;
	for (const n of PART_NAMES) out[n] = PARTS[n].options[Math.floor(rand() * PARTS[n].options.length)].value;
	return out;
}

/** The attributes put on <html>: data-accent, data-base … plus data-theme (dark or light). */
export function partsAttributes(p: LookParts): Record<string, string> {
	const out: Record<string, string> = { theme: modeOf(p) };
	for (const n of PART_NAMES) out[n] = p[n];
	return out;
}

// ---- readable colours (used by the tests and by theme.css's text-on-accent choice) ----

const channel = (c: number) => (c <= 0.03928 ? c / 12.92 : Math.pow((c + 0.055) / 1.055, 2.4));
export function luminance(hex: string): number {
	const n = parseInt(hex.slice(1), 16);
	return 0.2126 * channel((n >> 16) / 255) + 0.7152 * channel(((n >> 8) & 255) / 255) + 0.0722 * channel((n & 255) / 255);
}
/** WCAG contrast ratio between two '#rrggbb' colours (1 to 21). */
export function contrast(a: string, b: string): number {
	const [x, y] = [luminance(a), luminance(b)];
	return (Math.max(x, y) + 0.05) / (Math.min(x, y) + 0.05);
}
/** Text on top of an accent-coloured block: near-black on bright shades, white on deep ones. */
export const ON_BRIGHT = '#07110b';
export const onAccent = (hex: string) => (contrast(hex, ON_BRIGHT) >= contrast(hex, '#ffffff') ? ON_BRIGHT : '#ffffff');
/** "Needs you" colour: amber, or red when the accent itself is a warm colour. */
export const WARM = ['amber', 'orange', 'lime'];
export const hotFor = (accent: string, mode: 'dark' | 'light') => (WARM.includes(accent) ? (mode === 'light' ? '#b3261e' : '#ff7a70') : mode === 'light' ? '#855600' : '#ffd166');

/** Puts a mix on the page now (Settings uses this so a tap shows before the save finishes). */
export function applyParts(root: HTMLElement, p: LookParts): void {
	for (const [k, v] of Object.entries(partsAttributes(p))) root.dataset[k] = v;
	document.querySelector('meta[name="theme-color"]')?.setAttribute('content', PARTS.base.options.find((o) => o.value === p.base)?.bg ?? '');
}
