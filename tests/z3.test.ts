// Batch Z-3, 27 Dec 2026: "one frame", release 3 of 3, the areas. No database here.
//
//   side by side    each area's screen uses a PC's width, and keeps its order on a phone
//   meals, water    one row of four with only the pick lit; the water on one line
//   Settings        a list with the open section beside it; the pause switch always in sight
//   Money           its doors are in the side menu on a PC, in the row on a phone
//
// "Nothing is lost" (every action and link that was there still is) stays in tests/z1.test.ts,
// and so does the pause switch's fingerprint.
import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';

const APP = 'src/routes/(app)';
const PARTS = 'src/lib/components';
const read = (f: string) => readFileSync(f, 'utf8').replace(/\r\n/g, '\n');
const inOrder = (src: string, words: string[]) => {
	let at = -1;
	for (const w of words) {
		const next = src.indexOf(w, at + 1);
		expect(next, `${w} (in this order)`).toBeGreaterThan(at);
		at = next;
	}
};

describe('the areas side by side', () => {
	it('each one is the wide page', () => {
		for (const s of ['habits', 'goals', 'food', 'life/workout', 'calendar', 'settings', 'safety', 'search', 'dev', 'food/recipes/[id]']) expect(read(`${APP}/${s}/+page.svelte`), s).toMatch(/class="page">/);
	});
	it('columns start at 900px; below that it is one column in the order written', () => {
		const theme = read('src/lib/theme.css');
		const base = theme.slice(theme.indexOf('\n.areas {'), theme.indexOf('@media (min-width: 900px)', theme.indexOf('\n.areas {')));
		expect(base).not.toContain('grid-template');
		expect(theme).not.toMatch(/\n\s*order:/);
	});
	it('Food keeps its order on a phone: meals, plan, shopping, pantry, recipes, guide, list', () => {
		inOrder(read(`${APP}/food/+page.svelte`), ['key="food-meals"', 'key="food-plan"', 'key="food-shopping"', 'key="food-pantry"', 'key="food-recipes"', 'key="food-cooking-guide"', 'key="food-list"']);
	});
	it('Habits and Safety keep theirs', () => {
		inOrder(read(`${APP}/habits/+page.svelte`), ['key="habits-your-habits"', 'key="habits-skip"', 'key="habits-starter-habits"', 'key="habits-add-your-own"', 'key="habits-switched-off"']);
		inOrder(read(`${APP}/safety/+page.svelte`), ['key="safety-waiting"', 'key="safety-practice"', 'key="safety-log"']);
	});
	it('the calendar’s one-line task box keeps the cursor and gives your words back', () => {
		expect(read(`${APP}/calendar/+page.svelte`)).toContain("action={act('capture')} use:enhance={addLine({ confirm: true })}");
	});
});

describe('meals and water', () => {
	const meal = read(`${PARTS}/MealLog.svelte`);
	it('the row of four is always there, and only the grade you picked is lit', () => {
		expect(meal).toContain('grid-template-columns: repeat(4, minmax(0, 1fr))');
		expect(meal).toContain('{@const picked = !!m && gradeOf(m.score).value === g.value}');
		expect(meal.match(/class="grade g-\{g\.value\} on"/g)).toHaveLength(1);
		// Said in words too, not by colour alone.
		expect(meal).toContain('aria-label="{s.label}: {g.label}, {m.score} of 100. Fine-tune, note or clear"');
	});
	it('picking another grade keeps your note', () => {
		expect(meal).toContain(`<input type="hidden" name="note" value={m?.note ?? ''} />`);
	});
	it('the lit one opens the slider, the note and clear; it saves nothing by itself', () => {
		expect(meal).toMatch(/<button type="button" class="grade g-\{g\.value\} on" aria-expanded=\{tuning === s\.value\}/);
		inOrder(meal, ['class="tune"', 'type="range"', 'name="note" value={m.note}', 'action="?/clearMeal"']);
	});
	it('the water line never wraps onto a second one', () => {
		expect(read(`${PARTS}/WaterLog.svelte`)).toMatch(/\.water \{ display: flex; align-items: center; gap: 0\.5rem; padding/);
	});
});

describe('Settings: a list, and the open section beside it', () => {
	const page = read(`${APP}/settings/+page.svelte`);
	const listed = [...page.matchAll(/\{ key: '(settings-[a-z-]+)', label: '([^']+)' \}/g)].map((m) => `${m[1]}: ${m[2]}`);
	const sections = [...page.matchAll(/<Fold key="(settings-[a-z-]+)"([^>]*)>/g)].filter((m) => !m[2].includes('level="h3"')).map((m) => `${m[1]}: ${/title="([^"]+)"/.exec(m[2])![1]}`);
	it('lists every section, by its own name, in the same order', () => {
		expect(listed.length).toBe(12);
		expect(listed).toEqual(sections);
	});
	it('only sections go away, only on a PC, and never the pause switch', () => {
		const fold = read(`${PARTS}/Fold.svelte`);
		expect(fold).toContain('@media (min-width: 900px) { .fold.away { display: none; } }');
		expect(fold).toContain("const list = level === 'h2' ? foldList() : null;");
		// The switch is a plain <section>, not a Fold, and nothing on the page hides a section.
		expect(page).toContain('<section class:paused={data.paused} class="panel switch"');
		const css = page.slice(page.indexOf('<style>'));
		for (const rule of css.match(/[^{}]+\{[^{}]*display: none[^{}]*\}/g) ?? []) expect(rule).toMatch(/\.sections|\.phd \.all/);
	});
	it('on a PC the pause switch sits right under the list, beside whichever section is open', () => {
		expect(page).toMatch(/main > section\.switch \{ grid-column: 1; grid-row: 4;/);
		expect(page).toMatch(/\.sections \{ grid-column: 1; grid-row: 3;/);
		expect(page).toMatch(/main > :global\(\.fold\) \{ grid-column: 2;/);
	});
	it('search and the way back from Google still open the right section', () => {
		expect(page).toContain("page.url.searchParams.has('google') ? 'settings-connected-accounts'");
		expect(page).toContain("(page.url.searchParams.get('fold') ?? '').split(',')");
		// Saving drops the request from the address; you stay on the section you are in.
		expect(page).toMatch(/let at = \$state\(asked \?\? 'settings-look'\);\s*\$effect\(\(\) => \{\s*if \(asked\) at = asked;\s*\}\);/);
	});
	it('no other screen has a list, so their sections behave as before', () => {
		expect(read('src/lib/fold-list.ts')).toContain('return null; // an ordinary screen: no list');
	});
});

describe('faults found on the way (both were in the live app)', () => {
	it('a link drawn as a button keeps the button’s own words colour', () => {
		// "Next: plan tomorrow" was green words on a green button: the colour every link gets beat it.
		const theme = read('src/lib/theme.css');
		expect(theme).toMatch(/\n:where\(a\) \{\s*color: var\(--accent-text\);\s*\}/);
		expect(theme).not.toMatch(/\na(:link|:visited)? \{/);
		expect(theme.indexOf('\n:where(a) {')).toBeLessThan(theme.indexOf(':where(main.page) :where(.ui-btn) {'));
	});
	it('the calendar’s ticks are the app’s own mark, so they can’t stretch', () => {
		const cal = read(`${APP}/calendar/+page.svelte`);
		expect(cal).toContain('<Mark on={!!x.task.done_at}');
		expect(cal).not.toContain('class="tick hit"');
	});
	it('a meal that saved doesn’t stretch its row; one that didn’t says so', () => {
		const css = read(`${PARTS}/MealLog.svelte`);
		expect(css).toContain('.taps:global([data-said]:not([data-said-bad]))::after { content: none; }');
		expect(css).toContain('.taps:global([data-said-bad])::after');
	});
});

describe('Money’s doors', () => {
	it('are in the row below 900px, and in the side menu from there', () => {
		expect(read(`${PARTS}/money/MoneyHead.svelte`)).toContain('@media (min-width: 900px) { .doors { display: none; } }');
		expect(read('src/lib/sections.ts')).toContain('MONEY_DOORS');
	});
	it('Invoices has one filled button', () => {
		expect(read(`${APP}/invoices/+page.svelte`).match(/class="primary first"/g)).toHaveLength(1);
	});
});
