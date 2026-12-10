// The searchable food list: about 1,600 foods from FSANZ's Australian Food Composition
// Database (Release 3), with one common serving each from AUSNUT 2023 food measures.
// The data file is built by scripts/build-food-list.ts; see FOOD_SOURCE for where it came from.
// All figures are per 100 g. © Food Standards Australia New Zealand, CC BY 4.0.

// Loaded through Vite (bundled into the server build like a normal import). A plain
// `import data from './food-list.json'` would need resolveJsonModule in tsconfig.
const data = Object.values(
	import.meta.glob('./food-list.json', { eager: true, import: 'default' })
)[0];
if (!data) throw new Error('food-list.json is missing: run scripts/build-food-list.ts.');

export type Food = {
	/** FSANZ "Public Food Key", e.g. F002963. */
	key: string;
	name: string;
	group: string;
	/** Per 100 g. Only null if FSANZ has no value (the build skips foods with no energy). */
	kcal: number | null;
	kj: number;
	protein: number | null;
	fat: number | null;
	carbs: number | null;
	sugars: number | null;
	/** One common household measure from AUSNUT 2023, or null if FSANZ lists none. */
	serving: { name: string; g: number } | null;
};

type FoodListFile = {
	source: {
		afcd: { name: string; url: string; release: string; readOn: string };
		measures: { name: string; url: string; readOn: string };
		licence: string;
		attribution: string;
		energy: string;
		carbs: string;
		groups: string;
	};
	/** True when kcal was worked out as kJ / 4.184 because the file only gives kJ. */
	kcalComputed: boolean;
	foods: Food[];
};

const file = data as unknown as FoodListFile;
const FOODS: readonly Food[] = file.foods; // already sorted A–Z by the build script
const LOWER_NAMES = FOODS.map((f) => f.name.toLowerCase());

export const FOOD_SOURCE = { ...file.source, kcalComputed: file.kcalComputed };

export const FOOD_GROUPS: string[] = [...new Set(FOODS.map((f) => f.group))].sort((a, b) =>
	a.localeCompare(b, 'en')
);

export type FoodFilters = {
	group?: string;
	/** At least 20 g protein per 100 g. */
	highProtein?: boolean;
	/** At most 100 kcal per 100 g. */
	lowCal?: boolean;
	/** A–Z jump: only names starting with this letter. */
	letter?: string;
};

/** Finds foods whose name contains every word typed (any order, any case), A–Z, one page at a time. */
export function searchFoods(
	q: string,
	f: FoodFilters = {},
	page = 0,
	perPage = 50
): { foods: Food[]; total: number } {
	const words = q.toLowerCase().split(/\s+/).filter(Boolean);
	const letter = f.letter?.trim().toLowerCase().slice(0, 1) ?? '';

	const matches: Food[] = [];
	for (let i = 0; i < FOODS.length; i++) {
		const food = FOODS[i];
		const name = LOWER_NAMES[i];
		if (letter && !name.startsWith(letter)) continue;
		if (f.group && food.group !== f.group) continue;
		if (f.highProtein && !(food.protein !== null && food.protein >= 20)) continue;
		if (f.lowCal && !(food.kcal !== null && food.kcal <= 100)) continue;
		if (!words.every((w) => name.includes(w))) continue;
		matches.push(food);
	}

	const size = Math.max(1, Math.floor(perPage));
	const start = Math.max(0, Math.floor(page)) * size;
	return { foods: matches.slice(start, start + size), total: matches.length };
}

/** Calories in the food's common serving (kcal × grams / 100), or null if there is no serving. */
export function servingKcal(food: Food): number | null {
	if (!food.serving || food.kcal === null) return null;
	return Math.round((food.kcal * food.serving.g) / 100);
}
