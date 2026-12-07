// Batch M-0 (Dave, 7 Dec 2026): the safe cooking temperatures library and the "rich in B1/B12"
// tags. Every figure has a source; nothing is guessed. The weekly review's B1/B12 line uses the
// person's own meals only (Test Alice, TEST project, made-up data).
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import type { SupabaseClient } from '@supabase/supabase-js';
import { adminClient, ensureTestUsers, signInAs, type TestUser } from './test-supabase.ts';
import { COOKING_GUIDES, SOURCES, guidesFor, searchGuides, sourceOf } from '../src/lib/cooking.ts';
import { AFCD, AFCD_FOODS, RDI, amountText, foodsIn, isRich, richIn, weekVitaminNote } from '../src/lib/nutrients.ts';
import { weekMealTexts } from '../src/lib/server/review.ts';
import { reviewWeek } from '../src/lib/review.ts';
import { todayFor } from '../src/lib/server/tasks.ts';

describe('Safe cooking temperatures (library)', () => {
	it('every guide has a real source with a date, and a °C figure', () => {
		for (const g of COOKING_GUIDES) {
			const s = sourceOf(g);
			expect(s.url, g.key).toMatch(/^https:\/\/(www\.)?(foodstandards\.gov\.au|foodsafety\.asn\.au|betterhealth\.vic\.gov\.au)\//);
			expect(s.readOn).toMatch(/^\d{4}-\d{2}-\d{2}$/);
			expect(s.pageDate.length).toBeGreaterThan(3);
			expect(g.centre, g.key).toMatch(/\d+°C/);
		}
		expect(Object.keys(SOURCES).length).toBeGreaterThanOrEqual(3);
	});
	it('the figures are the sources’ figures', () => {
		const by = Object.fromEntries(COOKING_GUIDES.map((g) => [g.key, g]));
		expect(by.poultry.centre).toBe('75°C in the centre');
		expect(by.mince.centre).toBe('75°C in the centre');
		expect(by['red-meat'].centre).toContain('medium rare 63°C, medium 71°C, well done 77°C');
		expect(by.pork.centre).toContain('70°C');
		expect(by.fish.centre).toContain('63°C');
		expect(by.reheat.centre).toContain('75°C');
	});
	it('a recipe finds the right guides, whole words only', () => {
		const keys = (t: string[]) => guidesFor(t).map((g) => g.key);
		expect(keys(['Lemon chicken traybake', 'chicken thighs', 'lemon'])).toEqual(['poultry']);
		expect(keys(['Spaghetti bolognese', 'beef mince', 'spaghetti'])).toEqual(['mince', 'red-meat', 'keep-hot']);
		expect(keys(['Pork sausages and mash'])).toEqual(['mince']); // minced pork: 75°C is the one that counts
		expect(keys(['Pork chops', 'apple'])).toEqual(['pork']);
		expect(keys(['Pork steak'])).toEqual(['pork']);
		expect(keys(['Lamb chops'])).toEqual(['red-meat']);
		expect(keys(['Overnight oats', 'rolled oats', 'milk'])).toEqual([]); // "rolled" alone isn't a rolled roast
		expect(keys(['Chickpea salad', 'chickpeas'])).toEqual([]); // "chickpea" isn't chicken
		expect(keys(['Salmon with greens'])).toEqual(['fish']);
	});
	it('search finds by name or figure; nothing found means no figure', () => {
		expect(searchGuides('chick').map((g) => g.key)).toEqual(['poultry']);
		expect(searchGuides('steak').map((g) => g.key)).toContain('red-meat');
		expect(searchGuides('').length).toBe(COOKING_GUIDES.length);
		expect(searchGuides('ostrich')).toEqual([]);
	});
});

describe('Rich in B1 / B12 (AFCD figures)', () => {
	it('every food has an AFCD key and only read figures', () => {
		for (const f of AFCD_FOODS) {
			expect(f.key, f.afcdName).toMatch(/^F\d{6}$/);
			expect(f.b1 !== undefined || f.b12 !== undefined).toBe(true);
		}
		expect(new Set(AFCD_FOODS.map((f) => f.key)).size).toBe(AFCD_FOODS.length);
		expect(AFCD.url).toMatch(/^https:\/\/www\.foodstandards\.gov\.au\//);
		expect(RDI).toEqual({ b1: 1.1, b12: 2.0 });
	});
	it('the rule: at least a quarter of the daily amount in 100 g', () => {
		const f = (key: string) => AFCD_FOODS.find((x) => x.key === key)!;
		expect(isRich(f('F007037'), 'b1')).toBe(true); // pork 0.73 mg ≥ 0.275
		expect(isRich(f('F007037'), 'b12')).toBe(true); // pork 0.5 µg ≥ 0.5
		expect(isRich(f('F005634'), 'b12')).toBe(false); // milk 0.4 µg < 0.5
		expect(isRich(f('F002594'), 'b1')).toBe(false); // chicken 0.12 mg
		expect(amountText(f('F007827'), 'b12')).toBe('2.2 µg per 100 g');
	});
	it('tags a recipe from its ingredients', () => {
		expect(richIn(['Pork and lentil stew', 'pork shoulder', 'red lentils']).map((t) => t.label)).toEqual(['Rich in B1', 'Rich in B12']);
		expect(richIn(['Veggie stir fry', 'tofu', 'broccoli'])).toEqual([]);
		expect(richIn(['Porridge', 'rolled oats', 'milk']).map((t) => t.label)).toEqual(['Rich in B1']);
		expect(foodsIn(['Weet-Bix with milk']).map((f) => f.key)).toEqual(['F005634', 'F001844']);
		expect(foodsIn(['Hamburger']).map((f) => f.key)).toEqual([]); // "ham" is a whole word only
	});
	it('the weekly note: quiet when nothing is logged or both are covered', () => {
		expect(weekVitaminNote([]).line).toBe('');
		expect(weekVitaminNote(['salmon and brown rice', 'oats']).line).toBe('');
		const n = weekVitaminNote(['veggie curry', 'tofu']);
		expect(n.missing).toEqual(['b1', 'b12']);
		expect(n.line).toMatch(/Not much B1 or B12/);
		expect(weekVitaminNote(['oats', 'veggie curry']).missing).toEqual(['b12']);
	});
});

describe('Weekly review B1/B12 line (Test Alice)', () => {
	let ids: Record<TestUser, string>;
	let alice: SupabaseClient;
	let week: { start: string; end: string };
	beforeAll(async () => {
		ids = await ensureTestUsers();
		alice = await signInAs('alice');
		week = reviewWeek(await todayFor(alice));
		await adminClient().from('meals').delete().in('user_id', [ids.alice, ids.bob]);
		await adminClient().from('meal_plan').delete().in('user_id', [ids.alice, ids.bob]);
	}, 60_000);
	afterAll(async () => {
		await adminClient().from('meals').delete().in('user_id', [ids.alice, ids.bob]);
	});

	it('reads only my own meals this week', async () => {
		await adminClient().from('meals').insert([
			{ user_id: ids.alice, day: week.start, slot: 'dinner', score: 70, note: 'Tofu curry' },
			{ user_id: ids.bob, day: week.start, slot: 'dinner', score: 70, note: 'Pork and eggs' }
		]);
		const texts = await weekMealTexts(alice, week.start, week.end);
		expect(texts).toEqual(['Tofu curry']);
		expect(weekVitaminNote(texts).missing).toEqual(['b1', 'b12']);
	});
});
