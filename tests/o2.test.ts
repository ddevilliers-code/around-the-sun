// Batch O-2 (Dave, 10 Dec 2026): the console shell. A side menu (PC, iPad) and a bottom bar
// (phone) replace the section wheel; a top bar holds where you are, the status light, the
// mic and Ask; pickers are a drop-down on a PC and a tap-to-open wheel on a phone, never a
// wheel sitting open on the page. Source checks only: no database, no network.
import { describe, expect, it } from 'vitest';
import { existsSync, readFileSync, readdirSync, statSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { EXTRAS, PHONE_BAR, SECTIONS, areaLabel, areaOf } from '../src/lib/sections.ts';

const read = (f: string) => readFileSync(f, 'utf8');
const walk = (d: string): string[] => readdirSync(d).flatMap((f) => (statSync(join(d, f)).isDirectory() ? walk(join(d, f)) : [join(d, f)]));
const files = walk('src').filter((f) => /\.(svelte|ts)$/.test(f));

describe('the menu', () => {
	const nav = read('src/lib/components/ConsoleNav.svelte');
	const layout = read('src/routes/(app)/+layout.svelte');

	it('every area and extra has a screen, and every address is the same as before', () => {
		// Batch O-3 put the four stages first; every older address is still here.
		// Batch P-1: fewer menu lines; the older addresses are tabs or links inside them and still have their screens.
		expect(SECTIONS.map((s) => s.href)).toEqual(['/capture', '/week', '/today', '/plan/review', '/life', '/money']);
		for (const old of ['/plan', '/calendar', '/habits', '/goals', '/food']) expect(existsSync(resolve('src/routes/(app)', `.${old}`, '+page.svelte')), old).toBe(true);
		expect(EXTRAS.map((s) => s.href)).toEqual(['/settings', '/safety', '/dev']);
		for (const s of [...SECTIONS, ...EXTRAS]) expect(existsSync(resolve('src/routes/(app)', `.${s.href}`, '+page.svelte')), s.href).toBe(true);
	});

	it("the phone's bar has the four stages and Money (batch W-1); everything else is reachable from More", () => {
		expect(PHONE_BAR).toHaveLength(5);
		for (const h of PHONE_BAR) expect(SECTIONS.some((s) => s.href === h), h).toBe(true);
		expect(nav).toMatch(/const inMore = \$derived\(\[\.\.\.others, \.\.\.extras\]\)/);
	});

	it('lights the right line for where you are', () => {
		expect(areaOf('/food/recipes/1')).toBe('/life');
		expect(areaOf('/invoices/abc')).toBe('/money');
		expect(areaOf('/settings')).toBe('/settings');
		expect(areaOf('/safety')).toBe('/safety');
		expect(areaOf('/plan/review')).toBe('/plan/review');
		expect(areaOf('/plan')).toBe('/week');
		expect(areaLabel('/invoices')).toBe('Money');
		expect(areaLabel('/dev')).toBe('Dev');
		expect(nav).toMatch(/aria-current=\{here === s\.href \? 'page' : undefined\}/);
	});

	it('Dev shows only for developers; the To sort count and a backup problem still show', () => {
		expect(nav).toMatch(/EXTRAS\.filter\(\(e\) => e\.href !== '\/dev' \|\| developer\)/);
		expect(nav).toMatch(/s\.href === '\/capture' && toSortCount > 0/);
		expect(nav).toMatch(/s\.href === '\/settings' && backupProblem/);
		expect(layout).toMatch(/<ConsoleNav toSortCount=\{data\.toSortCount\} developer=\{data\.developer\}/);
	});

	it('is a side menu from 900px and a bottom bar below it', () => {
		expect(nav).toMatch(/@media \(min-width: 900px\) \{\s*\.side \{ display: flex; \}\s*\.bottom, \.backdrop, \.sheet \{ display: none; \}/);
		expect(layout).toMatch(/@media \(min-width: 900px\) \{ \.main \{ margin-left: var\(--side-w\); \} \}/);
	});

	it('the section wheel and its favourites setting are gone', () => {
		expect(existsSync('src/lib/components/SectionWheel.svelte')).toBe(false);
		for (const f of files) expect(read(f), f).not.toMatch(/SectionWheel|wheelFavourites|cleanFavourites/);
	});

	it('menu icons: Bars swaps the pictures for a bar that lights up where you are', () => {
		const css = read('src/lib/theme.css');
		expect(css).toContain(":root[data-icons='bars'] .nav-item .sec-icon");
		expect(css).toContain(":root[data-icons='bars'] .nav-item[aria-current='page'] .bar-mark");
		expect(nav).toMatch(/class="bar-mark" aria-hidden="true"/);
	});
});

describe('the top bar', () => {
	const layout = read('src/routes/(app)/+layout.svelte');
	it('says where you are and carries the status light, which goes to Settings (the pause switch)', () => {
		expect(layout).toMatch(/<span class="where">\{areaLabel\(page\.url\.pathname\)\}<\/span>/);
		expect(layout).toMatch(/<a class="status" class:warn=\{!!status\.warn\} href="\/settings"/);
		expect(layout).toMatch(/aria-label="Status: \{status\.text\}"/);
	});
	it('the light warns when an update is missing, everything is paused, or a backup has a problem', () => {
		expect(layout).toMatch(/!data\.db\.ok\s*\? \{ warn: true/);
		expect(layout).toMatch(/: data\.paused\s*\? \{ warn: true, short: 'Paused'/);
		expect(layout).toMatch(/: data\.backup\.state === 'problem'\s*\? \{ warn: true/);
	});
	it("if the pause switch can't be read, it shows as paused (never 'all good' by default)", () => {
		expect(read('src/routes/(app)/+layout.server.ts')).toMatch(/paused: safety\.data \? !!safety\.data\.ai_paused : true/);
	});
	it('the mic and Ask sit in the top bar, not over the page', () => {
		expect(read('src/lib/components/AskPanel.svelte')).toMatch(/\.ask-button \{[^}]*position: fixed; z-index: 5; right: 0\.75rem; top: calc\(env\(safe-area-inset-top\)/);
		expect(read('src/lib/components/VoiceAnywhere.svelte')).not.toMatch(/bottom:/);
		// Batch Z-1: the bar's left edge is now the shared page edge; the room on the right for the mic and Ask is unchanged.
		expect(layout).toMatch(/padding: env\(safe-area-inset-top\) 9\.2rem 0 var\(--page-pad\);/);
	});
});

describe('pickers', () => {
	const select = read('src/lib/components/WheelSelect.svelte');
	const time = read('src/lib/components/WheelPicker.svelte');
	const sheet = read('src/lib/components/PickerSheet.svelte');

	it('a PC gets a plain drop-down; a phone gets a field that opens the wheel', () => {
		for (const [name, src] of [['WheelSelect', select], ['WheelPicker', time]] as const) {
			expect(src, name).toMatch(/@media \(hover: none\), \(pointer: coarse\) \{\s*\.pc \{ display: none; \}/);
			expect(src, name).toMatch(/class="phone field" aria-haspopup="dialog" aria-expanded=\{open\}/);
			expect(src, name).toMatch(/\{#if open\}\s*<PickerSheet title=\{label\} onclose=\{\(\) => \(open = false\)\}>/);
		}
		expect(select).toMatch(/<select class="pc" aria-label=\{label\} bind:value>/);
		expect(time).toMatch(/<select aria-label="\{label\}: hours" bind:value=\{h\}/);
	});

	it('no wheel sits open on a page: the wheel only exists inside its open sheet', () => {
		for (const src of [select, time]) {
			const outside = src.slice(src.indexOf('</script>'), src.indexOf('{#if open}'));
			expect(outside).not.toMatch(/role="listbox"|role="spinbutton"|class="wheel"|class="col"/);
		}
	});

	it('the form value is sent the same way as before, whichever control you used', () => {
		expect(select).toMatch(/<input type="hidden" \{name\} \{value\} \/>/);
		expect(time).toMatch(/<input type="hidden" \{name\} value=\{out\} \/>/);
		// the PC drop-downs carry no name of their own, so nothing is sent twice
		expect(select).not.toMatch(/<select[^>]*\bname=/);
		expect(time).not.toMatch(/<select[^>]*\bname=/);
	});

	it('a duration that starts empty still sends nothing until you change it', () => {
		expect(time).toMatch(/const out = \$derived\(!touched \? '' :/);
		expect(time).toMatch(/onchange=\{\(\) => \(touched = true\)\}/);
	});

	it('the sheet closes on Done, a tap outside or Escape, and says what it is', () => {
		expect(sheet).toMatch(/role="dialog" aria-modal="true" aria-label=\{title\}/);
		expect(sheet).toMatch(/e\.key === 'Escape' && onclose\(\)/);
		expect(sheet).toMatch(/class="backdrop" aria-label="Close" onclick=\{onclose\}/);
		expect(sheet).toMatch(/class="done" onclick=\{onclose\}>Done</);
	});

	it('the wheel still only moves when you mean it to (the guard from batch L-0)', () => {
		for (const src of [select, time]) expect(src).toMatch(/use:guardWheel=\{intent\}/);
	});
});
