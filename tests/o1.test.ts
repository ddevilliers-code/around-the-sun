// Batch O-1 (Dave, 10 Dec 2026): the look is built from parts and "all the parts fit all the
// parts". Checks: the list of parts, that the style file has the same colours, that every mix
// is readable, that only known choices ever reach the page, that done things use the one
// shared mark, and (Test Alice and Bob, made-up data) that a mix saves for you alone.
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { readFileSync, readdirSync, statSync } from 'node:fs';
import { join } from 'node:path';
import type { SupabaseClient } from '@supabase/supabase-js';
import { adminClient, ensureTestUsers, signInAs, type TestUser } from './test-supabase.ts';
import { form } from './form-data.ts';
import { actions as settings } from '../src/routes/(app)/settings/+page.server.ts';
import {
	DEFAULT_PARTS,
	PARTS,
	PART_NAMES,
	PRESETS,
	contrast,
	describeParts,
	hotFor,
	isParts,
	modeOf,
	onAccent,
	parseParts,
	partsAttributes,
	partsCookie,
	partsFromOld,
	presetOf,
	shuffleParts
} from '../src/lib/appearance.ts';
import { DB_VERSION } from '../src/lib/db-version.ts';

const css = readFileSync('src/lib/theme.css', 'utf8');
/** The { … } block for one choice, e.g. block('accent', 'green'). */
const block = (part: string, value: string) => {
	const m = new RegExp(`:root\\[data-${part}='${value}'\\] \\{([^}]*)\\}`).exec(css);
	return m ? m[1] : '';
};
const cssVar = (b: string, name: string) => new RegExp(`--${name}: ([^;]+);`).exec(b)?.[1] ?? '';

describe('the parts', () => {
	it('eight parts with the choices Dave saw in the builder', () => {
		expect(PART_NAMES).toEqual(['accent', 'base', 'type', 'corners', 'mark', 'glow', 'icons', 'density']);
		expect(PART_NAMES.map((n) => PARTS[n].options.length)).toEqual([10, 6, 5, 3, 3, 3, 3, 2]);
		expect(PARTS.accent.options[0].value).toBe('green');
		expect(PARTS.base.options.filter((o) => o.mode === 'light').map((o) => o.value)).toEqual(['paper', 'cloud']);
	});

	it("the default is Dave's mix, and the earlier looks are starting points", () => {
		expect(describeParts(DEFAULT_PARTS)).toBe('Green · Forest · Clean · Small · Lit · Soft · Bars · Roomy');
		expect(Object.keys(PRESETS)).toEqual(['Lumen', 'Signal', 'Forge', 'Slate']);
		for (const p of Object.values(PRESETS)) expect(isParts(p)).toBe(true);
		expect(presetOf(PRESETS.Forge)).toBe('Forge');
		expect(presetOf({ ...PRESETS.Forge, glow: 'strong' })).toBeNull();
	});

	it('someone who never picked gets the default, or its light twin if they were on light', () => {
		expect(partsFromOld('dark')).toEqual(DEFAULT_PARTS);
		expect(partsFromOld(undefined)).toEqual(DEFAULT_PARTS);
		expect(modeOf(partsFromOld('light'))).toBe('light');
		expect(partsFromOld('light').accent).toBe('green');
	});

	it('a shuffle is always a real mix', () => {
		for (let i = 0; i < 200; i++) expect(isParts(shuffleParts())).toBe(true);
		expect(shuffleParts(() => 0.999999)).toEqual({ accent: 'amber', base: 'cloud', type: 'terminal', corners: 'soft', mark: 'tick', glow: 'strong', icons: 'bars', density: 'compact' });
	});
});

describe('only known choices ever reach the page', () => {
	it('reads the cookie words and a saved mix; fills gaps one part at a time', () => {
		expect(parseParts('cyan.ink.sci-fi.square.lit.strong.line.compact')).toEqual(PRESETS.Signal);
		expect(parseParts({ ...PRESETS.Slate })).toEqual(PRESETS.Slate);
		expect(parseParts({ accent: 'pink' })).toEqual({ ...DEFAULT_PARTS, accent: 'pink' });
		expect(parseParts('pink.nowhere')).toEqual({ ...DEFAULT_PARTS, accent: 'pink' });
		expect(partsCookie(parseParts(partsCookie(PRESETS.Forge)))).toBe(partsCookie(PRESETS.Forge));
	});

	it('junk, code and odd shapes all become the default mix', () => {
		const allowed = new Set(PART_NAMES.flatMap((n) => PARTS[n].options.map((o) => o.value as string)));
		for (const bad of [undefined, null, '', 42, [], ['green'], '"><script>alert(1)</script>', 'green" onload="x', { accent: '"><img src=x>', base: { a: 1 }, __proto__: { type: 'bold' } }, 'a.b.c.d.e.f.g.h.i.j']) {
			const p = parseParts(bad);
			expect(isParts(p)).toBe(true);
			for (const v of Object.values(partsAttributes(p))) expect(allowed.has(v) || v === 'dark' || v === 'light').toBe(true);
		}
		expect(parseParts('"><script>')).toEqual(DEFAULT_PARTS);
	});

	it('what Settings may save is strict: all eight, all known, nothing extra', () => {
		expect(isParts(DEFAULT_PARTS)).toBe(true);
		expect(isParts({ ...DEFAULT_PARTS, accent: 'gold' })).toBe(false);
		expect(isParts({ ...DEFAULT_PARTS, extra: 'x' })).toBe(false);
		const { glow: _g, ...seven } = DEFAULT_PARTS;
		expect(isParts(seven)).toBe(false);
		expect(isParts(null)).toBe(false);
		expect(isParts('green.forest')).toBe(false);
	});

	it('the page gets its look only through that check, never the raw cookie', () => {
		const hooks = readFileSync('src/hooks.server.ts', 'utf8');
		expect(hooks).toMatch(/parseParts\(event\.cookies\.get\('parts'\)/);
		expect(hooks).toMatch(/partsAttributes\(parts\)/);
		expect(hooks.match(/cookies\.get\(/g)!.length).toBe(2); // 'parts' and the old 'theme': both go through parseParts
		expect(readFileSync('src/app.html', 'utf8')).toContain('<html lang="en" %around.look%>');
	});
});

describe('the style file matches the list', () => {
	it('every accent has its two shades, and the right text colour on top of each', () => {
		for (const a of PARTS.accent.options) {
			const b = block('accent', a.value);
			expect(cssVar(b, 'ac-d'), a.value).toBe(a.dark);
			expect(cssVar(b, 'ac-l'), a.value).toBe(a.light);
			expect(cssVar(b, 'on-ac-d'), a.value).toBe(onAccent(a.dark));
			expect(cssVar(b, 'on-ac-l'), a.value).toBe(onAccent(a.light));
			expect(cssVar(b, 'hot-d'), a.value).toBe(hotFor(a.value, 'dark'));
			expect(cssVar(b, 'hot-l'), a.value).toBe(hotFor(a.value, 'light'));
		}
	});

	it('every background has its colours and uses the matching accent shade', () => {
		for (const o of PARTS.base.options) {
			const b = block('base', o.value);
			expect(cssVar(b, 'bg'), o.value).toBe(o.bg);
			expect(cssVar(b, 'panel'), o.value).toBe(o.panel);
			expect(cssVar(b, 'panel-2'), o.value).toBe(o.panel2);
			expect(cssVar(b, 'line'), o.value).toBe(o.line);
			expect(cssVar(b, 'text'), o.value).toBe(o.text);
			expect(cssVar(b, 'muted'), o.value).toBe(o.muted);
			expect(b).toContain(`color-scheme: ${o.mode};`);
			expect(cssVar(b, 'accent'), o.value).toBe(o.mode === 'dark' ? 'var(--ac-d)' : 'var(--ac-l)');
		}
	});

	it('every other choice has its own rule, and the default mix is what shows with no setting', () => {
		for (const part of ['type', 'corners', 'glow'] as const) for (const o of PARTS[part].options) expect(css, `${part} ${o.value}`).toContain(`:root[data-${part}='${o.value}']`);
		expect(css).toContain(":root[data-density='compact']");
		expect(css).toContain(":root[data-mark='filled'] .mark.on");
		expect(css).toContain(":root[data-mark='tick'] .mark.on");
		expect(css).toContain(":root[data-icons='solid'] .sec-icon");
		for (const [part, value] of [['accent', 'green'], ['base', 'forest'], ['type', 'clean'], ['corners', 'small'], ['glow', 'soft']]) expect(css).toContain(`:root,\n:root[data-${part}='${value}']`);
	});

	it('corners are never pills', () => {
		expect(PARTS.corners.options.map((o) => cssVar(block('corners', o.value), 'radius'))).toEqual(['0px', '4px', '9px']);
	});

	it('the old fixed looks are gone from the app', () => {
		const walk = (d: string): string[] => readdirSync(d).flatMap((f) => (statSync(join(d, f)).isDirectory() ? walk(join(d, f)) : [join(d, f)]));
		for (const f of walk('src').filter((f) => /\.(svelte|ts|css|html)$/.test(f))) expect(readFileSync(f, 'utf8'), f).not.toMatch(/data-look|dataset\.look\b|parseAppearance/);
	});
});

describe('every mix is readable', () => {
	// WCAG AA: 4.5 to 1 for text.
	it('accent text, grey text and the "needs you" colour on every background', () => {
		const low: string[] = [];
		for (const b of PARTS.base.options) {
			for (const surface of [b.bg, b.panel, b.panel2]) {
				if (contrast(b.text, surface) < 7) low.push(`text on ${b.value} ${surface}`);
				if (contrast(b.muted, surface) < 4.5) low.push(`grey on ${b.value} ${surface}`);
				for (const a of PARTS.accent.options) {
					const shade = b.mode === 'dark' ? a.dark : a.light;
					if (contrast(shade, surface) < 4.5) low.push(`${a.value} on ${b.value} ${surface}`);
					if (contrast(hotFor(a.value, b.mode), surface) < 4.5) low.push(`needs-you (${a.value}) on ${b.value} ${surface}`);
				}
			}
		}
		expect(low).toEqual([]);
	});

	it('text on top of an accent block, for both shades of every accent', () => {
		for (const a of PARTS.accent.options) for (const shade of [a.dark, a.light]) expect(contrast(shade, onAccent(shade)), `${a.value} ${shade}`).toBeGreaterThanOrEqual(4.5);
	});
});

describe('done things light up: one shared mark', () => {
	const read = (f: string) => readFileSync(`src/lib/components/${f}.svelte`, 'utf8');
	it('tasks, sorting and habits all use it, with no tick characters of their own', () => {
		for (const f of ['TaskRow', 'SortRow', 'HabitTap']) {
			expect(read(f), f).toMatch(/<Mark on=\{/);
			expect(read(f), f).not.toMatch(/\? '✓' : ''/);
		}
	});
	it('it is a real button that says pressed or not, so it never relies on colour alone', () => {
		const mark = read('Mark');
		expect(mark).toMatch(/<button \{\.\.\.rest\} class="mark hit"/);
		expect(mark).toMatch(/aria-pressed=\{on\}/);
		expect(mark).toMatch(/aria-label=\{label\}/);
	});
	it('a chosen row in a scroll wheel lights up', () => {
		for (const f of ['WheelSelect', 'WheelPicker']) expect(read(f), f).toMatch(/\.on \{ color: var\(--accent-text\); font-weight: 700; text-shadow: 0 0 var\(--lit\) var\(--accent\); \}/);
	});
});

describe('saving a mix (Test Alice and Bob)', () => {
	let ids: Record<TestUser, string>;
	let alice: SupabaseClient;
	let bob: SupabaseClient;
	let before: { look_parts: unknown; theme: string }[] = [];
	const jar: Record<string, string> = {};
	const ev = (db: SupabaseClient, who: TestUser, body?: FormData) =>
		({ locals: { supabase: db, user: { id: ids[who] } }, request: new Request('http://localhost/settings', { method: 'POST', body }), cookies: { set: (k: string, v: string) => (jar[k] = v) } }) as never;
	const message = (r: unknown) => (r as { message?: string; data?: { message?: string } }).message ?? (r as { data?: { message?: string } }).data?.message;
	const status = (r: unknown) => (r as { status?: number }).status;
	const saved = async (who: TestUser) => (await adminClient().from('profiles').select('look_parts, theme').eq('id', ids[who]).single()).data as { look_parts: unknown; theme: string };

	beforeAll(async () => {
		ids = await ensureTestUsers();
		alice = await signInAs('alice');
		bob = await signInAs('bob');
		before = [await saved('alice'), await saved('bob')];
		await adminClient().from('profiles').update({ look_parts: null }).in('id', [ids.alice, ids.bob]);
	});
	afterAll(async () => {
		await adminClient().from('profiles').update(before[0]).eq('id', ids.alice);
		await adminClient().from('profiles').update(before[1]).eq('id', ids.bob);
	});

	it('the database has update 37 (or later)', async () => {
		expect(DB_VERSION).toBeGreaterThanOrEqual(37);
		expect((await alice.rpc('app_db_version')).data).toBe(DB_VERSION);
	});

	it('a mix saves to your profile and to the cookie, and says what it saved', async () => {
		const r = await settings.look(ev(alice, 'alice', form({ parts: partsCookie(PRESETS.Signal) })));
		expect(message(r)).toBe('Look saved: Cyan · Ink · Sci-fi · Square · Lit · Strong · Line · Compact.');
		expect((await saved('alice')).look_parts).toEqual(PRESETS.Signal);
		expect(jar.parts).toBe('cyan.ink.sci-fi.square.lit.strong.line.compact');
		// a light background keeps the old dark/light setting in step
		await settings.look(ev(alice, 'alice', form({ parts: partsCookie({ ...PRESETS.Signal, base: 'paper' }) })));
		expect((await saved('alice')).theme).toBe('light');
		await settings.look(ev(alice, 'alice', form({ parts: partsCookie(PRESETS.Lumen) })));
		expect((await saved('alice')).theme).toBe('dark');
	});

	it("Bob's look is untouched by Alice's", async () => {
		expect((await saved('bob')).look_parts).toBeNull();
		expect((await bob.from('profiles').select('look_parts')).data).toEqual([{ look_parts: null }]);
	});

	it('anything that is not a complete, known mix is refused and nothing changes', async () => {
		for (const bad of ['', 'green.forest', 'gold.forest.clean.small.lit.soft.bars.roomy', 'green.forest.clean.small.lit.soft.bars.roomy.extra', '"><script>.forest.clean.small.lit.soft.bars.roomy']) {
			const r = await settings.look(ev(alice, 'alice', form({ parts: bad })));
			expect(status(r), bad).toBe(400);
			expect(message(r)).toBe('Pick from the choices shown.');
		}
		expect((await saved('alice')).look_parts).toEqual(PRESETS.Lumen);
	});

	it('the database itself refuses a mix with anything but the eight part names', async () => {
		expect((await alice.from('profiles').update({ look_parts: { ...PRESETS.Lumen, evil: 'x' } }).eq('id', ids.alice)).error).not.toBeNull();
		expect((await alice.from('profiles').update({ look_parts: ['green'] }).eq('id', ids.alice)).error).not.toBeNull();
		expect((await alice.from('profiles').update({ look_parts: { accent: 'x'.repeat(2000) } }).eq('id', ids.alice)).error).not.toBeNull();
		expect((await saved('alice')).look_parts).toEqual(PRESETS.Lumen);
	});

	it("one person can't change another's look", async () => {
		await bob.from('profiles').update({ look_parts: PRESETS.Forge }).eq('id', ids.alice);
		expect((await saved('alice')).look_parts).toEqual(PRESETS.Lumen);
	});

	it('a saved mix with a choice the app no longer knows still loads (that part falls back)', () => {
		expect(parseParts({ ...PRESETS.Signal, accent: 'retired-colour' })).toEqual({ ...PRESETS.Signal, accent: 'green' });
	});
});
