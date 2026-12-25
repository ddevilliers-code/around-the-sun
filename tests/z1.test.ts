// Batch Z-1 (24 Dec 2026): one frame for the whole app. Release 1 of 3 (Z-1 the frame, Z-2 the
// day, Z-3 the areas), from the plan Dave approved on 24 Dec 2026.
//
// What this release promises, and the test for each:
//   nothing is lost      every action and every way to get somewhere is still there
//   one scale            six sizes of text, two page widths, three control heights
//   one frame            every screen has the same title row, in the same spot
//                        (and the notices and the running timer start on the same edge)
//   the menu is the map  each area's pages are listed in the menu; counts are quiet and true
//   green means one thing  a filled green button is the one thing to press on a screen
//   every section is a card
//   the standing rules   no helper gains a power, the pause switch is untouched, outside text
//                        stays plain text, the frame's parts call nothing outside the app
// No database is needed here; the menu's Money number is tested on the TEST database in
// tests/z1-db.test.ts.
import { describe, expect, it } from 'vitest';
import { createHash } from 'node:crypto';
import { existsSync, readFileSync, readdirSync, writeFileSync } from 'node:fs';
import { inventory, ownFiles, screens, serverFiles, type Inventory } from './frame-inventory.ts';
import { APP, PARTS, decls, framed, isControl, markupOf, moneyOwn, nameOf, parse, rulesOf, subjects, svelteFiles, valueOf } from './frame-scale.ts';
import { EXTRAS, LIFE_TABS, MONEY_PAGES, PAGES_OF, PLAN_TABS, REVIEW_TABS, SECTIONS, pageOn, sectionOf, subTabsFor } from '../src/lib/sections.ts';
import { MONEY_DOORS } from '../src/lib/money-screens.ts';
import { SHOWN_MAX, needsSorting } from '../src/lib/money.ts';
import { PARTS as LOOK, contrast } from '../src/lib/appearance.ts';
import { ACTIONS } from '../src/lib/server/safety/registry.ts';

const read = (f: string) => readFileSync(f, 'utf8');
const BEFORE = 'tests/frame-before.json';
const THEME = 'src/lib/theme.css';

// The list of what every screen could do and reach before the first change (commit 8b468e8).
// It is written once, on purpose, with FRAME_RECORD=1; a normal run only reads it.
if (process.env.FRAME_RECORD) {
	it('records what every screen can do and reach', async () => {
		writeFileSync(BEFORE, JSON.stringify(await inventory(), null, '\t') + '\n');
		expect(existsSync(BEFORE)).toBe(true);
	}, 120_000);
}

describe('nothing is lost: every action and every link from before the frame is still there', () => {
	const before = JSON.parse(read(BEFORE)) as Inventory;
	let now: Inventory;
	it('reads the code', async () => {
		now = await inventory();
		// The screens' server files were found (their lists of actions are the reference).
		expect(serverFiles().filter((f) => f.includes('/(app)/')).length).toBeGreaterThan(20);
		expect(Object.keys(before).length).toBeGreaterThan(20);
	}, 120_000);
	it('every screen is still a screen', () => {
		expect(Object.keys(before).filter((s) => !now[s])).toEqual([]);
	});
	it('every screen still has every action it had', () => {
		const lost = Object.entries(before).flatMap(([s, was]) => was.actions.filter((a) => !now[s]?.actions.includes(a)).map((a) => `${s}: ${a}`));
		expect(lost).toEqual([]);
	});
	it('every screen can still get to every place it could', () => {
		// The rows of links some screens had are gone. A place still counts as reachable when the
		// menu takes you there: the side menu (and the phone's bar, strip and More list) is on every
		// screen and lists every area and every page inside it.
		const inMenu = new Set<string>([...SECTIONS, ...EXTRAS].map((s) => s.href as string).concat(Object.values(PAGES_OF).flatMap((pages) => pages.map((p) => p.href))));
		const lost = Object.entries(before).flatMap(([s, was]) => was.links.filter((l) => !now[s]?.links.includes(l) && !inMenu.has(l)).map((l) => `${s}: ${l}`));
		expect(lost).toEqual([]);
	});
});

describe('one scale: six sizes of text, two page widths, three control heights', () => {
	const rules = framed().flatMap(rulesOf);
	const TEXT = /^var\(--t-(title|fig|head|body|small|label)\)( !important)?$/;
	const HEIGHT = /^(var\(--ctl(-lg|-sm)?\)|0|auto|100%)$/;

	it('the list lives in one place and is this short', () => {
		const theme = read(THEME);
		const named = (prefix: string) => [...new Set([...theme.matchAll(new RegExp(`^\\s*(--${prefix}[\\w-]*):`, 'gm'))].map((m) => m[1]))].sort();
		expect(named('t-')).toEqual(['--t-body', '--t-fig', '--t-head', '--t-label', '--t-small', '--t-title']);
		expect(named('page')).toEqual(['--page', '--page-pad', '--page-wide']);
		expect(named('ctl')).toEqual(['--ctl', '--ctl-lg', '--ctl-sm']);
		// A finger gets more room than a mouse: the three heights grow on a touch screen.
		expect(theme).toMatch(/@media \(pointer: coarse\) \{\s*:root \{\s*--ctl: 2\.75rem;\s*--ctl-lg: 3rem;\s*--ctl-sm: 2rem;/);
		// No screen or part defines a size of its own under one of these names.
		for (const f of svelteFiles()) expect(read(f), f).not.toMatch(/^\s*--(t-|page|ctl)[\w-]*:/m);
	});

	// Sizes that are not words to read. Each is here on purpose.
	const OWN_TEXT: Record<string, string> = {
		// The focus screen is one task, centred and large; its name grows with the screen.
		[`${APP}/focus/[id]/+page.svelte :: h1`]: 'clamp(1.6rem, 6vw, 2.4rem)',
		// On a phone the calendar's bars are too thin for words, so the words are hidden.
		[`${APP}/calendar/+page.svelte :: @media (max-width: 600px) .bar`]: '0'
	};
	it('every size of text comes from the list', () => {
		const off = rules.flatMap((r) =>
			decls(r.body)
				.filter(([p, v]) => (p === 'font-size' && !TEXT.test(v) && OWN_TEXT[nameOf(r)] !== v) || (p === 'font' && v !== 'inherit'))
				.map(([p, v]) => `${nameOf(r)} { ${p}: ${v} }`)
		);
		expect(off).toEqual([]);
		// The exceptions are still real (a stale one would hide a new size).
		for (const [name, size] of Object.entries(OWN_TEXT)) expect(rules.some((r) => nameOf(r) === name && valueOf(r, 'font-size') === size), name).toBe(true);
	});
	it('the shared style file follows the list too (outside Money’s own block)', () => {
		const shared = parse(read(THEME).replace(/\/\*[\s\S]*?\*\//g, ''), THEME).filter((r) => !r.selector.includes('.money-desk'));
		// 93.75% is the "compact" spacing setting (it scales every size at once); 16px keeps a phone from zooming in on a field.
		const off = shared.flatMap((r) => decls(r.body).filter(([p, v]) => p === 'font-size' && !TEXT.test(v) && !['inherit', '93.75%', 'max(16px, var(--t-head))'].includes(v)).map(([, v]) => `${r.selector} { font-size: ${v} }`));
		expect(off).toEqual([]);
	});

	it('no screen sets its own page width', () => {
		const own = rules.filter((r) => /^main(\.[\w-]+)*$/.test(r.selector) && decls(r.body).some(([p]) => ['max-width', 'width', 'margin', 'padding'].includes(p)));
		expect(own.map(nameOf)).toEqual([]);
		// The two widths, from the one page frame; every screen starts at the same left edge.
		const theme = read(THEME);
		expect(theme).toMatch(/main\.page \{\s*box-sizing: border-box;\s*max-width: calc\(var\(--page-wide\) \+ 2 \* var\(--page-pad\)\);\s*margin: 0;\s*padding: 0 var\(--page-pad\);\s*\}/);
		expect(theme).toMatch(/main\.page\.narrow \{\s*max-width: calc\(var\(--page\) \+ 2 \* var\(--page-pad\)\);\s*\}/);
	});
	it('Money and Invoices keep their own widths but start at the same left edge', () => {
		const edges = svelteFiles().filter(moneyOwn).flatMap(rulesOf).filter((r) => /^(main|\.dash|\.mhead)$/.test(r.selector) && decls(r.body).some(([p]) => ['margin', 'padding', 'max-width'].includes(p)));
		expect(edges.map(nameOf).sort()).toEqual([`${PARTS}/money/MoneyHead.svelte :: .mhead`, `${APP}/invoices/+page.svelte :: main`, `${APP}/invoices/[id]/+page.svelte :: main`, `${APP}/money/+page.svelte :: .dash`, `${APP}/money/Work.svelte :: main`].sort());
		// On a phone too: none of them sets a narrower edge of its own.
		for (const r of edges) {
			expect(valueOf(r, 'margin'), nameOf(r)).toBe('0');
			expect(valueOf(r, 'padding'), nameOf(r)).toMatch(/^0 var\(--page-pad\)( 3rem)?$/);
		}
	});

	// Things that are not a button to press or a field to type in.
	const OWN_HEIGHT: Record<string, string> = {
		[`${PARTS}/AlertSettings.svelte :: input[type='checkbox']`]: 'a tick box',
		[`${PARTS}/BreakDown.svelte :: input[type='checkbox']`]: 'a tick box',
		[`${PARTS}/VoiceDump.svelte :: .edits input`]: 'a tick box',
		[`${PARTS}/WheelPicker.svelte :: .col button`]: 'a row of the phone’s scroll wheel: the wheel’s sums need one fixed height',
		[`${PARTS}/WheelSelect.svelte :: .wheel button`]: 'a row of the phone’s scroll wheel: the wheel’s sums need one fixed height'
	};
	it('buttons and fields come in three heights', () => {
		const off = rules.filter((r) => isControl(r.selector) && decls(r.body).some(([p, v]) => (p === 'height' || p === 'min-height') && !HEIGHT.test(v)));
		expect([...new Set(off.map(nameOf))].sort()).toEqual(Object.keys(OWN_HEIGHT).sort());
		// The quiet button and a plain field get the usual height without a screen writing anything.
		const theme = read(THEME);
		expect(theme).toMatch(/:where\(main\.page\) :where\(button, \.ui-btn\) \{\s*box-sizing: border-box;\s*min-height: var\(--ctl\);/);
		expect(theme).toMatch(/:where\(main\.page\) :where\(input:not\(\[type='checkbox'\], \[type='radio'\], \[type='range'\], \[type='color'\], \[type='file'\]\), select, textarea\) \{\s*box-sizing: border-box;\s*min-height: var\(--ctl\);/);
	});
	it('the checks above really read the code (they would catch a stray size)', () => {
		const stray = parse('.x { font-size: 0.93rem; } @media (max-width: 600px) { main { max-width: 40rem; } .row > button.big:hover { height: 3.1rem; } .button-row { height: 9rem; } }', 'made-up.svelte');
		expect(stray.map(nameOf)).toEqual(['made-up.svelte :: .x', 'made-up.svelte :: @media (max-width: 600px) main', 'made-up.svelte :: @media (max-width: 600px) .row > button.big:hover', 'made-up.svelte :: @media (max-width: 600px) .button-row']);
		expect(TEXT.test(valueOf(stray[0], 'font-size')!)).toBe(false);
		expect(stray.map((r) => isControl(r.selector))).toEqual([false, false, true, false]);
		expect(HEIGHT.test(valueOf(stray[2], 'height')!)).toBe(false);
		expect(isControl('.chip input:checked + span')).toBe(false); // the words beside a tick box, not a control
		expect(isControl('main :global(.fold > .head button)')).toBe(true);
		expect(isControl("input:not([type='checkbox']), select")).toBe(true);
		expect(framed().length).toBeGreaterThan(60);
		expect(rules.length).toBeGreaterThan(900);
	});
});

describe('one frame: every screen has the same title row, in the same spot', () => {
	// The focus screen is one task, centred, with nothing around it. The timer's page is never
	// shown (the timer's buttons post to it and stay where they are). Money's own screens and the
	// Invoices pages carry Money's header (src/lib/components/money/MoneyHead.svelte).
	const ownFrame = (s: string) => s === 'focus/[id]/+page.svelte' || s === 'timer/+page.svelte' || moneyOwn(`${APP}/${s}`);
	const all = screens();
	const inFrame = all.filter((s) => !ownFrame(s));

	it('every screen sits in the page frame and has one title row', () => {
		expect(all.filter(ownFrame).sort()).toEqual(['focus/[id]/+page.svelte', 'invoices/+page.svelte', 'invoices/[id]/+page.svelte', 'money/+page.svelte', 'money/plan/+page.svelte', 'money/setup/+page.svelte', 'money/sort/+page.svelte', 'money/tax/+page.svelte', 'timer/+page.svelte']);
		expect(inFrame).toHaveLength(18);
		for (const s of inFrame) {
			const src = markupOf(read(`${APP}/${s}`));
			expect(src, s).toMatch(/<main (class:has-bar=\{[^}]*\} )?class="page( narrow)?">/);
			expect(src.match(/<PageHead\b/g), s).toHaveLength(1);
			// The screen's name is written once, by the title row.
			expect(src, s).not.toMatch(/<h1\b/);
		}
	});
	it('the title row holds the name, the screen’s own actions and the one fold button', () => {
		const head = read(`${PARTS}/PageHead.svelte`);
		expect(head).toContain('<h1>{title}</h1>');
		expect(head).toContain('{#if actions}<div class="acts">{@render actions()}</div>{/if}');
		// One small button folds every section away or opens them all. It shows when there are sections to fold.
		expect(head).toContain('{#if foldAll.folds >= 3}');
		expect(head).toMatch(/aria-label=\{folded \? 'Open every section' : 'Fold every section away'\}/);
		// The old "Collapse all · Expand all" line is gone from every screen.
		expect(existsSync(`${PARTS}/FoldAll.svelte`)).toBe(false);
		for (const f of svelteFiles()) expect(read(f), f).not.toMatch(/\bFoldAll\b|import FoldAll/);
		for (const f of svelteFiles().filter((x) => x.startsWith(APP))) expect(markupOf(read(f)), f).not.toMatch(/Collapse all|Expand all/);
	});
	it('the name sits at the same height on every screen, whether or not the actions drop to the next line', () => {
		// On a phone a screen's own actions take the line under the name. The name's box is always
		// one control tall and starts at the top of the row, so the name is exactly where it is on a
		// screen with no actions. (Seen on screen before this rule: the name sat 10 px higher on the
		// day planner and the calendar than on the week board.)
		const rules = rulesOf(`${PARTS}/PageHead.svelte`);
		const one = (selector: string) => {
			const found = rules.filter((r) => r.selector === selector && !r.media);
			expect(found, selector).toHaveLength(1);
			return found[0];
		};
		expect(valueOf(one('.row'), 'align-items')).toBe('flex-start');
		expect(valueOf(one('.row'), 'min-height')).toBeUndefined();
		expect(valueOf(one('.name'), 'box-sizing')).toBe('border-box');
		expect(valueOf(one('.name'), 'min-height')).toBe('var(--ctl)');
		// The name is centred in that height by its own line height, so a date that wraps under a
		// long name does not move it.
		expect(valueOf(one('h1'), 'line-height')).toBe('1.15');
		expect(valueOf(one('.name'), 'padding-top')).toBe('calc((var(--ctl) - var(--t-title) * 1.15) / 2)');
		// The actions and the fold button are one control tall too, so the row is the same height
		// with them or without.
		expect(valueOf(one('.acts'), 'min-height')).toBe('var(--ctl)');
		expect(valueOf(one('.all'), 'min-height')).toBe('var(--ctl)');
	});
	it('a link that looks like a button is exactly as tall as a button', () => {
		// The frame's buttons and fields count their border inside their height. A link drawn as a
		// control has to say so itself, or it comes out 2 px taller than the button beside it (seen
		// on the day planner's Today/Tomorrow switch and the calendar's Week/Month switch).
		// The phone's strip of pages is not in the page frame; its links make the strip's own height.
		const isLink = (r: { file: string; selector: string }) =>
			subjects(r.selector).some((sub) => /^a(?![\w-])/.test(sub)) || (r.file === `${APP}/settings/+page.svelte` && subjects(r.selector).includes('.btn'));
		const drawn = framed()
			.filter((f) => f !== `${PARTS}/SubTabs.svelte`)
			.flatMap(rulesOf)
			.filter((r) => isLink(r) && /^var\(--ctl(-lg|-sm)?\)$/.test(valueOf(r, 'min-height') ?? '') && decls(r.body).some(([p, v]) => /^border(-top|-bottom)?$/.test(p) && !/^(none|0)\b/.test(v)));
		// (Batch Z-2: the day planner's Today | Tomorrow switch is now the shared switch part, whose
		// options count their border inside their height too: checked in tests/z2.test.ts.)
		expect(drawn.map(nameOf).sort()).toEqual([`${APP}/calendar/+page.svelte :: .views a`, `${APP}/settings/+page.svelte :: .google .btn`]);
		for (const r of drawn) expect(valueOf(r, 'box-sizing'), nameOf(r)).toBe('border-box');
		// The settings link really is a link (the check above relies on it).
		expect(markupOf(read(`${APP}/settings/+page.svelte`))).toMatch(/<a class="btn" href="\/settings\/google\/start"/);
	});
	it('the notices and the running timer start on the same left edge as the page', () => {
		// A notice under the top bar (test version, database update needed, update ready).
		const strip = rulesOf(`${APP}/+layout.svelte`).filter((r) => r.selector === '.strip' && !r.media);
		expect(strip).toHaveLength(1);
		expect(valueOf(strip[0], 'margin')).toBe('0.5rem var(--page-pad) 0');
		expect(valueOf(strip[0], 'width')).toBe('calc(100% - 2 * var(--page-pad))');
		expect(valueOf(strip[0], 'max-width')).toBe('var(--page-wide)');
		// The running timer's bar: the full width under the top bar on a phone, as before; from a
		// tablet up it starts at the page's left edge and is a narrow page wide. (Seen on screen
		// before this rule: it floated in the middle, which matched the old centred pages.)
		const timer = rulesOf(`${PARTS}/TimerBar.svelte`);
		const phone = timer.filter((r) => r.selector === '.bar' && !r.media);
		const wide = timer.filter((r) => r.selector === '.bar' && r.media === '@media (min-width: 600px)');
		expect(phone).toHaveLength(1);
		expect(wide).toHaveLength(1);
		expect(valueOf(phone[0], 'margin')).toBe('0 0 0.5rem');
		expect(valueOf(phone[0], 'max-width')).toBeUndefined();
		expect(valueOf(wide[0], 'margin')).toBe('0 var(--page-pad) 0.5rem');
		expect(valueOf(wide[0], 'max-width')).toBe('var(--page)');
		expect(valueOf(wide[0], 'box-sizing')).toBe('border-box');
		// Nothing in either is centred any more.
		for (const r of [...strip, ...timer]) expect(r.body, nameOf(r)).not.toMatch(/margin[^;]*\bauto\b/);
	});
	it('no screen carries a row of tabs or links of its own: the menu and the strip list the pages', () => {
		const week = read(`${APP}/week/+page.svelte`);
		const plan = read(`${APP}/plan/+page.svelte`);
		const nightly = read(`${APP}/plan/review/+page.svelte`);
		expect(week).not.toMatch(/class="links"|<a href="\/plan">|<a href="\/calendar">/);
		expect(plan).not.toMatch(/class="links"/);
		expect(nightly).not.toMatch(/class="crumbs"/);
		// One slim strip under the top bar lists the area's pages on a phone; the side menu lists them on a PC.
		const strip = read(`${PARTS}/SubTabs.svelte`);
		expect(strip).toContain('const strip = $derived(subTabsFor(page.url.pathname));');
		expect(strip).toMatch(/@media \(min-width: 900px\) \{ \.strip \{ display: none; \} \}/);
		const layout = read(`${APP}/+layout.svelte`);
		expect(layout.match(/<SubTabs \/>/g)).toHaveLength(1);
		expect(layout.indexOf('<SubTabs />')).toBeLessThan(layout.indexOf('<div class="content">'));
		// The strip is the only one: no screen brings its own.
		for (const s of all) expect(read(`${APP}/${s}`), s).not.toMatch(/SubTabs/);
	});
});

describe('the side menu is the map of the app', () => {
	it('lists the pages inside each area, and every one is a real screen under that area', () => {
		expect(Object.keys(PAGES_OF).sort()).toEqual(['/life', '/money', '/plan/review', '/week']);
		expect(PAGES_OF['/week']).toBe(PLAN_TABS);
		expect(PAGES_OF['/plan/review']).toBe(REVIEW_TABS);
		expect(PAGES_OF['/life']).toBe(LIFE_TABS);
		expect(REVIEW_TABS.map((t) => `${t.label} ${t.href}`)).toEqual(['Nightly /plan/review', 'Weekly /review']);
		expect(MONEY_PAGES.map((p) => p.href)).toEqual(['/money', ...MONEY_DOORS.map((d) => d.href)]);
		expect(MONEY_PAGES.map((p) => p.label)).toEqual(['Dashboard', 'Sort', 'Plan', 'Tax', 'Invoices', 'Setup']);
		for (const [line, pages] of Object.entries(PAGES_OF)) {
			expect(SECTIONS.some((s) => s.href === line), line).toBe(true);
			for (const p of pages) {
				expect(existsSync(`${APP}${p.href}/+page.svelte`), p.href).toBe(true);
				expect(sectionOf(p.href).href, p.href).toBe(line); // opening a page lights its own menu line
			}
		}
	});
	it('knows which page you are on', () => {
		const on: Record<string, string | null> = {
			'/week': '/week',
			'/plan': '/plan',
			'/calendar': '/calendar',
			'/plan/review': '/plan/review', // the nightly review is Review's page, not the day planner
			'/review': '/review',
			'/habits': '/habits',
			'/food/recipes/abc': '/food',
			'/life/workout': '/life/workout',
			'/money': '/money',
			'/money/sort': '/money/sort',
			'/invoices/123': '/invoices',
			// Places with no list of pages.
			'/today': null,
			'/capture': null,
			'/focus/1': null,
			'/settings': null,
			'/settings/deleted': null,
			'/safety': null,
			'/search': null
		};
		for (const [path, want] of Object.entries(on)) expect(pageOn(path), path).toBe(want);
	});
	it('on a phone the same pages are one slim strip (Money keeps its own doors)', () => {
		expect(subTabsFor('/plan')).toEqual({ label: 'Plan', tabs: PLAN_TABS, on: '/plan' });
		expect(subTabsFor('/review')).toEqual({ label: 'Review', tabs: REVIEW_TABS, on: '/review' });
		expect(subTabsFor('/food/recipes/abc')).toEqual({ label: 'Body & Mind', tabs: LIFE_TABS, on: '/food' });
		for (const none of ['/money', '/money/sort', '/invoices', '/today', '/capture', '/settings', '/search']) expect(subTabsFor(none), none).toBeNull();
		// Money's doors are still on Money's own screens, so a phone loses nothing.
		expect(read(`${PARTS}/money/MoneyHead.svelte`)).toContain('{#each MONEY_DOORS as d (d.href)}');
	});
	it('the menu lists pages only on a PC or iPad; the phone’s bar stays as it was', () => {
		const nav = read(`${PARTS}/ConsoleNav.svelte`);
		const side = nav.slice(nav.indexOf('<nav class="side"'), nav.indexOf('<nav class="bottom"'));
		const bottom = nav.slice(nav.indexOf('<nav class="bottom"'), nav.indexOf('</nav>', nav.indexOf('<nav class="bottom"')));
		expect(side.match(/\{@render pages\(s\)\}/g)).toHaveLength(3); // the loop, Money, the areas
		expect(bottom).not.toMatch(/@render pages/);
		// Only the area you are in is open.
		expect(nav).toContain('{#if here === s.href && PAGES_OF[s.href]}');
		expect(nav).toContain("aria-current={onPage === p.href ? 'location' : undefined}");
	});
	it('counts are quiet numbers: shown only above zero, said in words, and never an alert', () => {
		const nav = read(`${PARTS}/ConsoleNav.svelte`);
		expect(nav).toContain("{#if s.href === '/capture' && toSortCount > 0}");
		expect(nav).toContain('{#if s.href === \'/money\' && !big && moneyToSort}<span class="count" aria-label="{moneyToSort} to sort">{moneyToSort}</span>{/if}');
		expect(nav).toContain('{#if p.href === \'/money/sort\' && moneyToSort}<span class="count" aria-label="{moneyToSort} to sort">{moneyToSort}</span>{/if}');
		expect(nav).not.toMatch(/Notification|pushManager|showNotification|role="alert"|aria-live/);
		// The number is a plain muted figure, not a glowing badge.
		const count = rulesOf(`${PARTS}/ConsoleNav.svelte`).find((r) => r.selector === '.count')!;
		expect(valueOf(count, 'color')).toBe('var(--muted)');
		expect(count.body).not.toMatch(/animation|box-shadow|background: var\(--(accent|hot)/);
	});
	it('Money’s number uses the Sort page’s own rule, through your own sign-in, and shows nothing if it can’t be read', () => {
		expect(needsSorting({ category: '', kind: 'normal' })).toBe(true);
		expect(needsSorting({ category: 'Groceries', kind: 'normal' })).toBe(false);
		expect(needsSorting({ category: '', kind: 'transfer' })).toBe(false);
		expect(SHOWN_MAX).toBe(1500);
		// One rule: the Sort page's list, the Sort door's number and the menu's number.
		for (const f of ['src/lib/server/money/load.ts', 'src/lib/server/money/dashboard.ts', `${APP}/money/Work.svelte`]) expect(read(f), f).toMatch(/\.filter\(needsSorting\)/);
		const money = read('src/lib/server/money/money.ts');
		expect(money).toContain(".gte('posted_on', from).eq('category', '').neq('kind', 'transfer')");
		expect(money).toContain('if (edge.error || all.error) return null;');
		expect(money).toContain('return listed.error ? null : (listed.count ?? null);');
		// The app's frame asks with the signed-in person's own access (never the admin key), and a failure is "nothing".
		const shell = read(`${APP}/+layout.server.ts`);
		// (Batch Z-2: today's date is read once and shared with the two new sums beside it.)
		expect(shell).toContain('const today = todayFor(locals.supabase);');
		expect(shell).toMatch(/today\.then\(\(day\) => countToSort\(locals\.supabase, day\)\)\.catch\(\(\) => null\)/);
		expect(shell).not.toMatch(/adminClient|service_role|SERVICE_ROLE/);
		expect(read(`${APP}/+layout.svelte`)).toContain('moneyToSort={data.moneyToSort}');
	});
});

describe('green means one thing: a filled green button is the one thing to press', () => {
	const rules = framed().flatMap(rulesOf);
	const fills = (r: { body: string }) => decls(r.body).some(([p, v]) => (p === 'background' || p === 'background-color') && v === 'var(--accent)');

	it('a plain button is quiet, the main one is filled, and a chosen one is lit (not filled)', () => {
		const theme = read(THEME);
		expect(theme).toMatch(/:where\(main\.page\) :where\(button, \.ui-btn\) \{[^}]*background: var\(--panel-2\);/);
		expect(theme).toMatch(/:where\(main\.page\) :where\(button, \.ui-btn\):where\(\.go\) \{\s*border-color: var\(--accent\);\s*background: var\(--accent\);\s*color: var\(--on-accent\);\s*\}/);
		expect(theme).toMatch(/:where\(\.on, \[aria-pressed='true'\], \[aria-expanded='true'\], \[aria-current='page'\], \[aria-current='true'\]\) \{\s*border-color: var\(--pick-line\);\s*background: var\(--pick-bg\);\s*color: var\(--pick-ink\);\s*\}/);
		// "Lit" is a tint of the accent on the panel, with the accent as its line: readable in every colour.
		expect(theme).toContain('--pick-bg: color-mix(in srgb, var(--accent) 13%, var(--panel));');
		expect(theme).toContain('--pick-ink: var(--text);');
	});
	it('a lit choice is readable in every mix of colour and background', () => {
		// "Lit" is 13 parts accent to 87 parts panel. The words on it are the ordinary text colour.
		const rgb = (c: string) => [1, 3, 5].map((i) => parseInt(c.slice(i, i + 2), 16));
		const mix = (a: string, b: string, share: number) => `#${rgb(a).map((v, i) => Math.round(v * share + rgb(b)[i] * (1 - share)).toString(16).padStart(2, '0')).join('')}`;
		const low: string[] = [];
		let mixes = 0;
		for (const b of LOOK.base.options) {
			for (const a of LOOK.accent.options) {
				const accent = b.mode === 'dark' ? a.dark : a.light;
				const lit = mix(accent, b.panel, 0.13);
				mixes++;
				if (contrast(b.text, lit) < 7) low.push(`words on a lit choice: ${a.value} on ${b.value}`);
				if (contrast(b.muted, lit) < 4.5) low.push(`grey words on a lit choice: ${a.value} on ${b.value}`);
				// The line around it is the accent, which must stand out from the panel beside it.
				if (contrast(accent, b.panel) < 3) low.push(`the line round a lit choice: ${a.value} on ${b.value}`);
			}
		}
		expect(mixes).toBe(LOOK.base.options.length * LOOK.accent.options.length);
		expect(mixes).toBeGreaterThanOrEqual(60);
		expect(low).toEqual([]);
	});
	it('a screen has at most one filled main button', () => {
		const main = (f: string) => [...markupOf(read(f)).matchAll(/<(button|a)\b[^>]*\bclass="([^"]*)"/g)].filter((m) => m[2].split(/\s+/).includes('go')).length;
		const counts: Record<string, number> = {};
		for (const s of screens().filter((x) => !moneyOwn(`${APP}/${x}`))) {
			const n = ownFiles(s).reduce((sum, f) => sum + main(f), 0);
			if (n) counts[s] = n;
		}
		// Capture: Add. Day planner: Confirm tomorrow. Nightly review: its Next step. Weekly review:
		// Week reviewed. Search: Search. Today: Start my day (in the morning check-in).
		expect(counts).toEqual({ 'capture/+page.svelte': 1, 'plan/+page.svelte': 1, 'plan/review/+page.svelte': 1, 'review/+page.svelte': 1, 'search/+page.svelte': 1, 'today/+page.svelte': 1 });
		// And no screen fills a button by a switch in code.
		for (const f of framed()) expect(read(f), f).not.toMatch(/class:go\b/);
	});

	// Everything else that is filled with the accent is a mark, a bar or a lamp: something done,
	// a measure, a light. Each is here on purpose, so a new green button can't slip in.
	const FILLS: Record<string, string> = {
		[`${APP}/+layout.svelte :: .lamp`]: 'the status light in the top bar',
		// (Batch Z-2: the day strip's fixed blocks are a tint now and it has no key; the week's hours
		// bar became a tile. Three marks came in: a tile's bar and blocks, and a habit's last seven days.)
		[`${PARTS}/Tile.svelte :: .bar i`]: 'the bar beside a tile’s number',
		[`${PARTS}/Tile.svelte :: .sq i.on`]: 'a filled block beside a tile’s number',
		[`${PARTS}/HabitGrid.svelte :: .wk i.done`]: 'a day a habit was done, in its last seven',
		[`${PARTS}/GoalCard.svelte :: .bar span`]: 'a goal’s progress bar',
		[`${PARTS}/TimerBar.svelte :: .bar`]: 'the running timer’s bar',
		[`${PARTS}/WaterLog.svelte :: .g.full`]: 'a glass of water drunk',
		[`${APP}/calendar/+page.svelte :: .wbar.work`]: 'a work shift on the calendar',
		[`${APP}/calendar/+page.svelte :: .bar.work`]: 'a work shift on the calendar',
		[`${APP}/food/+page.svelte :: .sq.g-very`]: 'a very healthy meal in the week’s squares',
		[`${APP}/food/+page.svelte :: .box.on`]: 'a ticked box on the shopping list',
		[`${APP}/habits/+page.svelte :: .cell.done`]: 'a day a habit was done',
		[`${APP}/habits/+page.svelte :: .switch.on .knob`]: 'the knob of a switch that is on',
		[`${APP}/settings/+page.svelte :: .cats .knob`]: 'the knob of a switch that is on',
		[`${APP}/plan/+page.svelte :: .bar span`]: 'the day’s load bar',
		[`${APP}/review/+page.svelte :: .bar.time`]: 'time on the balance chart',
		[`${APP}/review/+page.svelte :: .key i.time`]: 'the balance chart’s key',
		// Buttons, each the one thing to press on its own surface:
		[`${APP}/focus/[id]/+page.svelte :: .done`]: 'the focus screen’s Done',
		[`${APP}/settings/+page.svelte :: .switch.paused button`]: 'while everything is paused: Switch AI and syncs back on',
		[`${PARTS}/AskPanel.svelte :: .go`]: 'the Ask panel’s own main button (a panel over the screen)',
		[`${PARTS}/PickerSheet.svelte :: .done`]: 'the phone picker’s Done (a sheet over the screen)',
		[`${PARTS}/LookBuilder.svelte :: .go`]: 'a sample of the main button in the Look preview (not a button)'
	};
	it('nothing else is filled green except marks, bars and lamps', () => {
		expect(rules.filter(fills).map(nameOf).sort()).toEqual(Object.keys(FILLS).sort());
		// The sample in the Look preview really is not a button.
		expect(read(`${PARTS}/LookBuilder.svelte`)).toContain('<span class="go">Main button</span>');
	});
	it('a logged meal is the only grade that is marked: nothing looks picked before you pick', () => {
		// Before this batch "Very healthy" was filled green even with nothing logged.
		const meal = rulesOf(`${PARTS}/MealLog.svelte`);
		for (const r of meal.filter((x) => /^\.g-/.test(x.selector))) expect(valueOf(r, 'background') ?? 'none', r.selector).toBe('none');
		expect(valueOf(meal.find((r) => r.selector === '.grade')!, 'background')).toBe('none');
	});
});

describe('every section is a card with a small capital label', () => {
	it('the fold has the card look and keeps what search and its memory rely on', () => {
		const fold = read(`${PARTS}/Fold.svelte`);
		const card = rulesOf(`${PARTS}/Fold.svelte`).find((r) => r.selector === '.fold')!;
		expect(valueOf(card, 'background')).toBe('var(--panel)');
		expect(valueOf(card, 'border')).toBe('1px solid var(--line)');
		expect(valueOf(card, 'border-radius')).toBe('var(--radius)');
		// Unchanged from before: search opens a folded section, and each one remembers open or shut.
		expect(fold).toContain('data-fold={key} use:onReveal={() => (isOpen = true)}');
		expect(fold).toContain('aria-controls={bodyId}');
		expect(fold).toContain('id={bodyId}');
	});
	it('section labels are the same small capitals on every screen', () => {
		const h2 = parse(read(THEME).replace(/\/\*[\s\S]*?\*\//g, ''), THEME).find((r) => r.selector === 'h2')!;
		expect(valueOf(h2, 'font-size')).toBe('var(--t-label)');
		expect(valueOf(h2, 'text-transform')).toBe('uppercase');
		expect(valueOf(h2, 'font-family')).toBe('var(--font-mono)');
		// No screen gives a section's label a size of its own.
		const resized = framed().flatMap(rulesOf).filter((r) => /\.head h2\b/.test(r.selector) && valueOf(r, 'font-size'));
		expect(resized.map(nameOf)).toEqual([]);
	});
});

describe('the rules that already stand still hold on the frame', () => {
	it('no helper gains a power: the list of what agents may do is the same 44, with nothing for the menu, its counts or the frame', () => {
		const names = Object.keys(ACTIONS);
		const perAgent: Record<string, number> = {};
		for (const a of names) perAgent[a.split('.')[0]] = (perAgent[a.split('.')[0]] ?? 0) + 1;
		// The same agents, with the same number of actions each, as before this batch (commit 8b468e8).
		expect(perAgent).toEqual({ practice: 3, practice_neighbour: 1, calendar: 5, dump: 5, food: 4, habits: 3, planner: 4, invoices: 2, money: 17 });
		expect(names).toHaveLength(44);
		expect(names.filter((a) => /menu|nav|count|frame|page|fold|look|tab|strip/i.test(a))).toEqual([]);
	});
	it('the pause switch in Settings is word for word what it was, and sits where it sat', () => {
		const file = `${APP}/settings/+page.svelte`;
		const settings = read(file).replace(/\r\n/g, '\n');
		const from = settings.indexOf('{#snippet pauseSwitch()}');
		const block = settings.slice(from, settings.indexOf('{/snippet}', from) + '{/snippet}'.length);
		// Word for word: the fingerprint of the block as it was before this batch (commit 8b468e8).
		// It is safety code. A change to it is Dave's call, and this line changes only with his OK.
		expect(block).toHaveLength(651);
		expect(createHash('sha256').update(block).digest('hex')).toBe('1e4fb2c2169169fa4d3d18c22be87936b249ab3e438f817e94c39ede239b333e');
		// The parts that matter, readable, so a failure says what moved.
		expect(block).toContain('<h2>Pause all AI and syncs</h2>');
		expect(block).toContain('<form method="POST" action="?/pause" use:enhance={keepForm}><button class="stop">Pause everything</button></form>');
		expect(block).toContain('<form method="POST" action="?/resume" use:enhance={keepForm}><button>Switch AI and syncs back on</button></form>');
		// Where it sits, as before: near the top while paused (after Look, before Categories), the
		// last thing on the page while things are on, and never inside a section that folds away.
		const markup = markupOf(settings);
		expect(markup.match(/\{@render pauseSwitch\(\)\}/g)).toHaveLength(2);
		expect(markup).toMatch(/<\/Fold>\s*(<!--[\s\S]*?-->\s*)?\{#if data\.paused\}\{@render pauseSwitch\(\)\}\{\/if\}\s*<Fold key="settings-categories"/);
		expect(markup).toMatch(/<\/Fold>\s*\{#if !data\.paused\}\{@render pauseSwitch\(\)\}\{\/if\}\s*<\/main>/);
		for (const line of ['{#if data.paused}{@render pauseSwitch()}{/if}', '{#if !data.paused}{@render pauseSwitch()}{/if}']) {
			const before = markup.slice(0, markup.indexOf(line));
			expect((before.match(/<Fold[\s>]/g) ?? []).length, line).toBe((before.match(/<\/Fold>/g) ?? []).length);
		}
		// Its two buttons keep their colours: red to pause, the accent to switch back on.
		const css = rulesOf(file);
		expect(valueOf(css.find((r) => r.selector === 'button.stop')!, 'background')).toBe('var(--hot)');
		expect(valueOf(css.find((r) => r.selector === '.switch.paused button')!, 'background')).toBe('var(--accent)');
	});
	it('outside text stays plain text: nothing in the app prints raw HTML', () => {
		const all = (readdirSync('src', { recursive: true }) as string[]).map((f) => `src/${f.replace(/\\/g, '/')}`).filter((f) => /\.(svelte|ts)$/.test(f));
		// Every screen and part is looked at, including the ones outside the signed-in app.
		expect(all.filter((f) => f.endsWith('.svelte')).length).toBeGreaterThan(svelteFiles().length);
		const raw = /\{@html|innerHTML|outerHTML|insertAdjacentHTML|document\.write/;
		expect(all.filter((f) => raw.test(read(f)))).toEqual([]);
		// The check really reads for it: these two would be caught.
		expect('<p>{@html note}</p>').toMatch(raw);
		expect('el.innerHTML = text;').toMatch(raw);
	});
	it('the frame’s own parts call no AI and no outside service, and raise no alert', () => {
		const calls = /fetch\(|XMLHttpRequest|sendBeacon|WebSocket|EventSource/;
		// The check really reads for it: this would be caught.
		expect("await fetch('https://example.com/x');").toMatch(calls);
		for (const f of [`${PARTS}/ConsoleNav.svelte`, `${PARTS}/SubTabs.svelte`, `${PARTS}/PageHead.svelte`, 'src/lib/sections.ts', 'src/lib/fold-all.svelte.ts']) {
			const code = read(f);
			expect(code, f).not.toMatch(calls);
			expect(code, f).not.toMatch(/anthropic|callAi|\/ai\//i);
			expect(code, f).not.toMatch(/Notification|pushManager|serviceWorker/);
			expect(code, f).not.toMatch(/localStorage|sessionStorage|indexedDB|document\.cookie/);
		}
	});
});
