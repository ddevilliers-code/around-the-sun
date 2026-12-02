// Food (batch H-0, Dave, 3 Dec 2026): the plain logic, shared by the screens and the
// server, kept here so it's easy to test. No calorie counting: meals are a quick
// healthy / not-so-healthy feel on a 0-100 slider (50 = the line between).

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

/** 50 is the line: at or above is healthy. */
export const HEALTHY_LINE = 50;
/** Where the slider starts after a tap on "Healthy" or "Not so healthy". */
export const TAP_SCORE = { healthy: 75, unhealthy: 25 } as const;
export const isHealthy = (score: number) => score >= HEALTHY_LINE;
export const scoreLabel = (score: number) => (isHealthy(score) ? 'Healthy' : 'Not so healthy');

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
