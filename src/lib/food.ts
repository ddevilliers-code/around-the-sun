// Food (batch H-0, Dave, 3 Dec 2026): the plain logic, shared by the screens and the
// server, kept here so it's easy to test. No calorie counting: meals are a quick
// feel on a 0-100 slider, in four grades from batch L-1 (50 is still the healthy line).

export const AISLES = [
	{ value: 'fruit_veg', label: 'Fruit & veg' },
	{ value: 'meat_seafood', label: 'Meat & seafood' },
	{ value: 'dairy_eggs', label: 'Dairy & eggs' },
	{ value: 'bakery', label: 'Bakery' },
	{ value: 'pantry', label: 'Pantry' },
	{ value: 'frozen', label: 'Frozen' },
	{ value: 'drinks', label: 'Drinks' },
	{ value: 'household', label: 'Household' },
	{ value: 'other', label: 'Other' }
] as const;
export type Aisle = (typeof AISLES)[number]['value'];
export const isAisle = (v: unknown): v is Aisle => AISLES.some((a) => a.value === v);
export const aisleLabel = (v: string) => AISLES.find((a) => a.value === v)?.label ?? 'Other';

/** Groups items by aisle, in shop order, leaving out empty aisles. */
export function groupByAisle<T extends { aisle: string }>(items: T[]): { aisle: Aisle; label: string; items: T[] }[] {
	return AISLES.map((a) => ({ aisle: a.value, label: a.label, items: items.filter((i) => (isAisle(i.aisle) ? i.aisle : 'other') === a.value) })).filter(
		(g) => g.items.length
	);
}

// ---- meals ------------------------------------------------------------------------

export const MEAL_SLOTS = [
	{ value: 'breakfast', label: 'Breakfast' },
	{ value: 'lunch', label: 'Lunch' },
	{ value: 'dinner', label: 'Dinner' }
] as const;
export type MealSlot = (typeof MEAL_SLOTS)[number]['value'];
export const isMealSlot = (v: unknown): v is MealSlot => MEAL_SLOTS.some((s) => s.value === v);

/** Batch L-1: the meal plan covers the next 7 days, today first. */
export const PLAN_DAYS = 7;
export const planDays = (today: string, addDays: (d: string, n: number) => string) => Array.from({ length: PLAN_DAYS }, (_, i) => addDays(today, i));

/**
 * Batch L-1: which ingredients still need buying for the planned recipes. Skips anything
 * already on the shopping list, anything the pantry has (not low or out), and doubles.
 */
export function missingIngredients<T extends { name: string }>(ingredients: T[], onList: string[], pantry: { name: string; level: string }[]): T[] {
	const key = (s: string) => s.trim().toLowerCase();
	const have = new Set(onList.map(key));
	for (const p of pantry) if (!needsBuying(p.level)) have.add(key(p.name));
	const out: T[] = [];
	for (const g of ingredients) {
		const k = key(g.name);
		if (!k || have.has(k)) continue;
		have.add(k);
		out.push(g);
	}
	return out;
}

/** 50 is the line: at or above is healthy. */
export const HEALTHY_LINE = 50;
export const isHealthy = (score: number) => score >= HEALTHY_LINE;

/**
 * Four grades (Dave, 7 Dec 2026, batch L-1): junk food, not healthy, healthy, very healthy.
 * Each covers a quarter of the slider; a tap starts in the middle of its quarter.
 * Meals already logged keep their number and just read the new name.
 */
export const GRADES = [
	{ value: 'junk', label: 'Junk food', from: 0, tap: 12 },
	{ value: 'unhealthy', label: 'Not healthy', from: 25, tap: 37 },
	{ value: 'healthy', label: 'Healthy', from: 50, tap: 62 },
	{ value: 'very', label: 'Very healthy', from: 75, tap: 87 }
] as const;
export type Grade = (typeof GRADES)[number]['value'];

export function gradeOf(score: number): (typeof GRADES)[number] {
	let g: (typeof GRADES)[number] = GRADES[0];
	for (const x of GRADES) if (score >= x.from) g = x;
	return g;
}
export const scoreLabel = (score: number) => gradeOf(score).label;

/** How many meals of each grade (for the 7-day strip and the nightly review). */
export function gradeCounts(scores: number[]): Record<Grade, number> {
	const out = { junk: 0, unhealthy: 0, healthy: 0, very: 0 } as Record<Grade, number>;
	for (const s of scores) out[gradeOf(s).value]++;
	return out;
}

// ---- pantry -----------------------------------------------------------------------

export const PANTRY_LEVELS = [
	{ value: 'plenty', label: 'Plenty' },
	{ value: 'low', label: 'Low' },
	{ value: 'out', label: 'Out' }
] as const;
export type PantryLevel = (typeof PANTRY_LEVELS)[number]['value'];
export const isPantryLevel = (v: unknown): v is PantryLevel => PANTRY_LEVELS.some((l) => l.value === v);
/** Low and out go onto the shopping list. */
export const needsBuying = (level: string) => level === 'low' || level === 'out';

// ---- recipes ----------------------------------------------------------------------

/**
 * Which of your dislikes (Settings → Food, separated by commas or new lines) a recipe
 * contains. Whole words only and ignoring case, so "broccoli" flags "Broccoli florets"
 * but not "broccolini". A leading "no" is ignored ("no mushrooms" → mushrooms).
 */
export function dislikedIn(texts: string[], dislikes: string): string[] {
	const words = dislikes
		.split(/[,\n;]/)
		.map((w) => w.trim().replace(/^no\s+/i, ''))
		.filter((w) => w.length >= 2);
	const hay = texts.join(' \n ');
	const escape = (w: string) => w.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
	return [...new Set(words.filter((w) => new RegExp(`(^|[^a-z])${escape(w.toLowerCase())}s?($|[^a-z])`, 'i').test(hay)))];
}

/** "air fryer, quick" → ["air fryer", "quick"] (up to 10 tags of up to 30 characters). */
export const parseTags = (raw: string) =>
	[...new Set(raw.split(',').map((t) => t.trim().toLowerCase().slice(0, 30)).filter(Boolean))].slice(0, 10);

// ---- water (batch L-1) ---------------------------------------------------------------

/** One glass, in millilitres (a standard cup). */
export const GLASS_ML = 250;
export const WATER_MAX = 40;
export const WATER_GOAL_DEFAULT = 8;

/**
 * The official figure shown beside your own goal (never invented; source and date with it).
 * Checked 7 Dec 2026 against eatforhealth.gov.au (Nutrient Reference Values, Water).
 */
export const WATER_GUIDE = {
	text: 'Official guide for adults: about 2.1 L (women) to 2.6 L (men) of drinks a day, roughly 8 to 10 glasses. More in hot weather or when active.',
	source: 'Nutrient Reference Values for Australia and New Zealand (NHMRC), Water',
	url: 'https://www.eatforhealth.gov.au/nutrient-reference-values/nutrients/water',
	checked: '2026-12-07'
} as const;

export const clampGlasses = (n: number) => Math.max(0, Math.min(WATER_MAX, Math.round(n)));
export const waterLine = (glasses: number, goal: number) =>
	`${glasses} of ${goal} glass${goal === 1 ? '' : 'es'}${glasses >= goal ? ' ✓' : ''}`;

/** The nightly review's one line about food today (batch L-1). */
export function foodSummary(scores: number[], glasses: number, goal: number): string {
	const c = gradeCounts(scores);
	const parts = [...GRADES].reverse()
		.filter((g) => c[g.value])
		.map((g) => `${c[g.value]} ${g.label.toLowerCase()}`);
	const meals = scores.length ? `${scores.length} of ${MEAL_SLOTS.length} meals logged: ${parts.join(', ')}` : 'No meals logged yet';
	return `${meals} · water ${waterLine(glasses, goal)}${glasses < goal ? ` (${goal - glasses} to go)` : ''}`;
}
