// Safe cooking temperatures (batch M-0, ADD-LATER 75). Every figure is copied from an
// Australian food-safety body, with the page and the date we read it. No AI guesses and no
// figures from memory: if a food isn't here, the app says so rather than guessing.
// Cooking TIMES are not here: no Australian food-safety body publishes them. From batch N-0
// they live in cooking-times.ts, each labelled an estimate with its (US government or appliance
// maker's) source and date; these safe temperatures are shown beside them.
// Tested in tests/m0-food.test.ts.

export type Source = { name: string; url: string; pageDate: string; readOn: string };

export const SOURCES = {
	fsanz: {
		name: 'Food Standards Australia New Zealand: Food safety basics',
		url: 'https://www.foodstandards.gov.au/consumer/prevention-of-foodborne-illness/food-safety-basics',
		pageDate: 'page updated 8 Jul 2025',
		readOn: '2026-12-07'
	},
	fsic: {
		name: 'Food Safety Information Council: Safe cooking temperatures',
		url: 'https://www.foodsafety.asn.au/safe-cooking-temperatures/',
		pageDate: 'chart dated Oct 2024',
		readOn: '2026-12-07'
	},
	fsicPork: {
		name: 'Food Safety Information Council: Pork – how to cook it',
		url: 'https://foodsafety.asn.au/?p=6261',
		pageDate: 'no date on the page',
		readOn: '2026-12-07'
	},
	betterHealth: {
		name: 'Better Health Channel (Victorian Government): Food safety when cooking',
		url: 'https://www.betterhealth.vic.gov.au/health/healthyliving/food-safety-when-cooking',
		pageDate: 'reviewed Oct 2021',
		readOn: '2026-12-07'
	}
} as const satisfies Record<string, Source>;
export type SourceKey = keyof typeof SOURCES;

export type CookingGuide = {
	key: string;
	food: string;
	/** Words that find this guide in a recipe or a search (lower case, whole words). */
	words: readonly string[];
	/** What the centre must reach, in words, e.g. "75°C in the centre". */
	centre: string;
	rest?: string;
	note?: string;
	/** Must be safe right through (bacteria can be inside), not just to taste. */
	mustReach: boolean;
	source: SourceKey;
};

export const COOKING_GUIDES: readonly CookingGuide[] = Object.freeze([
	{
		key: 'poultry',
		food: 'Poultry: chicken, turkey, duck (whole, pieces or mince)',
		words: ['chicken', 'turkey', 'duck', 'poultry', 'spatchcock', 'drumstick', 'drumsticks', 'thigh', 'thighs', 'wings'],
		centre: '75°C in the centre',
		mustReach: true,
		source: 'fsanz'
	},
	{
		key: 'mince',
		food: 'Mince, sausages and burgers (beef, lamb, kangaroo or pork)',
		words: ['mince', 'minced', 'sausage', 'sausages', 'burger', 'burgers', 'hamburger', 'hamburgers', 'meatballs', 'rissoles', 'patties'],
		centre: '75°C in the centre',
		mustReach: true,
		source: 'fsanz'
	},
	{
		key: 'rolled',
		food: 'Rolled, stuffed or boned roasts',
		words: ['rolled roast', 'stuffed roast', 'boned roast', 'rolled lamb', 'rolled pork', 'rolled beef', 'stuffed lamb', 'stuffed pork'],
		centre: '75°C in the centre',
		mustReach: true,
		source: 'fsic'
	},
	{
		key: 'offal',
		food: 'Liver and other offal',
		words: ['liver', 'livers', 'offal', 'kidney', 'kidneys'],
		centre: '75°C in the centre',
		mustReach: true,
		source: 'fsanz'
	},
	{
		key: 'red-meat',
		food: 'Beef, lamb or kangaroo: steaks, chops and whole roasts',
		words: ['steak', 'steaks', 'beef', 'lamb', 'kangaroo', 'lamb chops', 'brisket', 'rump', 'sirloin', 'scotch fillet', 'eye fillet'],
		centre: 'to your taste: medium rare 63°C, medium 71°C, well done 77°C',
		rest: 'Rest 3 to 5 minutes',
		note: 'Germs sit on the outside, so brown the outside well. Rare or raw may risk toxoplasmosis (a concern when pregnant or with low immunity).',
		mustReach: false,
		source: 'fsic'
	},
	{
		key: 'pork',
		food: 'Pork: steaks, chops and pieces',
		words: ['pork'],
		centre: '70°C in the centre (roasts 70°C to 75°C)',
		rest: 'Rest 3 to 5 minutes',
		note: 'Minced, stuffed, rolled or boned pork: 75°C.',
		mustReach: false,
		source: 'fsicPork'
	},
	{
		key: 'fish',
		food: 'Fish fillets',
		words: ['fish', 'salmon', 'barramundi', 'snapper', 'cod', 'tuna', 'flathead', 'basa', 'trout', 'hake', 'whiting'],
		centre: 'around 63°C, or when the flesh flakes easily',
		mustReach: false,
		source: 'fsic'
	},
	{
		key: 'reheat',
		food: 'Reheating leftovers',
		words: ['leftover', 'leftovers', 'reheat', 'reheated', 'reheating'],
		centre: 'steaming hot: above 75°C, or preferably boiling',
		mustReach: true,
		source: 'betterHealth'
	},
	{
		key: 'keep-hot',
		food: 'Keeping cooked food hot (and cooked rice or pasta)',
		words: ['rice', 'pasta', 'noodles', 'spaghetti', 'penne', 'risotto', 'keep warm'],
		centre: 'keep it above 60°C, or cool it quickly and put it in the fridge',
		note: 'Cooked rice and pasta are high-risk foods: don’t leave them out between 5°C and 60°C.',
		mustReach: true,
		source: 'betterHealth'
	}
]);

const norm = (s: string) => ` ${s.toLowerCase().replace(/[^a-z0-9]+/g, ' ').trim()} `;
const has = (text: string, word: string) => text.includes(` ${word} `);

/** The guides that fit some text (a recipe's title and ingredients), in list order. */
export function guidesFor(texts: readonly string[]): CookingGuide[] {
	const t = norm(texts.join(' '));
	const found = COOKING_GUIDES.filter((g) => g.words.some((w) => has(t, w)));
	// "pork mince" is mince (75°C), and "pork sausages" too: the stricter one is enough.
	const mince = found.some((g) => g.key === 'mince' || g.key === 'rolled');
	// "pork steak" is pork, not beef: the red-meat guide needs beef, lamb or kangaroo named.
	const redNamed = ['beef', 'lamb', 'kangaroo'].some((w) => has(t, w));
	return found.filter(
		(g) =>
			!(mince && g.key === 'pork' && !has(t, 'chops') && !has(t, 'steak') && !has(t, 'roast')) &&
			!(g.key === 'red-meat' && has(t, 'pork') && !redNamed)
	);
}

/** Search the library ("chick", "steak", "75"): matches the food, its words and the figures. */
export function searchGuides(query: string): CookingGuide[] {
	const q = query.trim().toLowerCase();
	if (!q) return [...COOKING_GUIDES];
	return COOKING_GUIDES.filter((g) => [g.food, g.centre, g.note ?? '', ...g.words].some((s) => s.toLowerCase().includes(q)));
}

export const sourceOf = (g: CookingGuide): Source => SOURCES[g.source];
