// Batch N-2 (Dave, 10 Dec 2026): one mic button in a fixed place that types into the box you
// tapped, and category boxes that are real drop-downs (every category, every time). Screen code
// only: these checks read the source, so a later change can't quietly bring the old faults back.
import { describe, expect, it } from 'vitest';
import { readFileSync, readdirSync, statSync } from 'node:fs';
import { join } from 'node:path';
import { COMMON_CATEGORIES } from '../src/lib/money.ts';
import { moneyScreens } from './money-screens.ts';

const files: string[] = [];
const walk = (d: string) => {
	for (const n of readdirSync(d)) {
		const p = join(d, n);
		if (statSync(p).isDirectory()) walk(p);
		else if (p.endsWith('.svelte')) files.push(p);
	}
};
walk('src/routes');
walk('src/lib/components');
const read = (p: string) => readFileSync(p, 'utf8');

describe('Category boxes are real drop-downs', () => {
	it('no screen uses a text box with a browser suggestion list any more', () => {
		// That kind of box only offers what matches the text already in it: a sorted transaction
		// could only be "changed" to the category it already had.
		const left = files.filter((f) => /<datalist|<input[^>]*\slist=/.test(read(f)));
		expect(left).toEqual([]);
	});
	it('the category box always lists every category, the current one, "nothing" and "new"', () => {
		const box = read('src/lib/components/CategoryBox.svelte');
		expect(box).toMatch(/<select[^>]*aria-label=\{label\}/);
		expect(box).toMatch(/\{#each options as c \(c\)\}<option value=\{c\}>/);
		expect(box).toMatch(/<option value="">\{empty\}<\/option>/);
		expect(box).toMatch(/＋ New category…/);
		// Your own category that isn't in the list still shows, selected.
		expect(box).toMatch(/\.\.\.\(value && !adding \? \[value\] : \[\]\)/);
		// The form gets the real value, also for a new name.
		expect(box).toMatch(/<input type="hidden" \{name\} \{value\} \/>/);
		expect(box).toMatch(/maxlength="40"/);
	});
	it('Money uses it in all five places', () => {
		const money = moneyScreens();
		// Changed on purpose in batch X-2 (24 Dec 2026): 8 became 13. The plan board's three new forms (a one-off cost, a new
		// category, a later cost) and Setup's two sub-category boxes use the same drop-down, as this rule asks.
		expect(money.match(/<CategoryBox /g)).toHaveLength(13); // five from N-2, plus the category merge (N-3), the By shop box (W-1), Spent cash (X-1) and five in X-2
		expect(money).toMatch(/<CategoryBox name="category" value=\{t\.category\} \{categories\}[^>]*empty="To sort"/);
	});
	it('the offered list has no near-duplicates', () => {
		expect(COMMON_CATEGORIES).toContain('Health & Fitness');
		expect(COMMON_CATEGORIES).not.toContain('Fitness');
		expect(new Set(COMMON_CATEGORIES.map((c) => c.toLowerCase())).size).toBe(COMMON_CATEGORIES.length);
	});
});

describe('One mic button', () => {
	const mic = read('src/lib/components/VoiceAnywhere.svelte');
	it('is added once, for every screen, and sits in one fixed place', () => {
		const used = files.filter((f) => /<VoiceAnywhere\b/.test(read(f)));
		expect(used).toEqual([join('src/routes/(app)/+layout.svelte')]);
		// Batch O-2: in the top bar, just left of Ask.
		expect(mic).toMatch(/\.voice-anywhere \{\s*position: fixed;[^}]*right: 4\.6rem;[^}]*top: calc\(env\(safe-area-inset-top\)/);
		// Never placed from a box's position, and no box is resized for it.
		expect(mic).not.toMatch(/getBoundingClientRect|style:top|dataset\.mic/);
		expect(read('src/lib/theme.css')).not.toMatch(/data-mic/);
		// Big enough to hit, and below the Ask and section sheets.
		expect(mic).toMatch(/\.mic \{[^}]*width: 2\.75rem; height: 2\.75rem;/); // 44px
		expect(mic).toMatch(/\.voice-anywhere \{\s*position: fixed; z-index: 5;/);
	});
	it('types into the box you tapped last, shows which one, and never guesses', () => {
		expect(mic).toMatch(/if \(wantsVoice\(e\.target as Element\)\) box = /);
		expect(mic).toMatch(/el\.dataset\.voiceTarget = ''/);
		expect(read('src/lib/theme.css')).toMatch(/\[data-voice-target\] \{\s*outline:/);
		expect(mic).toMatch(/Tap a box first, then the mic\./);
		// A new screen forgets the old screen's box.
		expect(mic).toMatch(/void page\.url\.pathname;[\s\S]{0,120}untrack\(\(\) => \{\s*if \(!listening && !busy\) box = null;/);
	});
	it('still never types into password, email, number-only or date boxes', () => {
		expect(mic).toMatch(/\['text', 'search', 'url', ''\]\.includes\(el\.getAttribute\('type'\) \?\? ''\)/);
		expect(mic).toMatch(/box\.readOnly \|\| box\.disabled \|\| box\.closest\('\[data-no-voice\]'\)/);
		// The login PIN box is a password box, and login has no mic at all (it's outside the app layout).
		expect(read('src/routes/login/+page.svelte')).not.toMatch(/VoiceAnywhere/);
	});
});
