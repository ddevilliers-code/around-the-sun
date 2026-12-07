// "Rich in B1 / B12" tags (batch M-0, ADD-LATER 75). Every figure below is copied from the
// Australian Food Composition Database (AFCD Release 3.0, FSANZ), read on 7 Dec 2026, with its
// food key so anyone can check it. No AI guesses, no figures from memory.
//
// "Rich in" is the app's own simple rule, not a legal nutrition claim: at least a quarter of the
// adult daily amount in 100 g. Daily amounts: thiamin (B1) 1.1 mg, vitamin B12 2.0 µg (Food
// Standards Code, Schedule 1 RDIs). Tested in tests/m0-food.test.ts.

export const AFCD = {
	name: 'Australian Food Composition Database, Release 3.0 (FSANZ)',
	url: 'https://www.foodstandards.gov.au/science-data/food-nutrient-databases/afcd/search',
	readOn: '2026-12-07'
} as const;
export const RDI_SOURCE = {
	name: 'Food Standards Code, Schedule 1: RDIs and ESADDIs',
	url: 'https://www.legislation.gov.au/F2015L00491/latest/text',
	readOn: '2026-12-07'
} as const;

export const RDI = { b1: 1.1, b12: 2.0 } as const; // mg, µg
export const RICH_SHARE = 0.25;
export type Vitamin = keyof typeof RDI;
export const VITAMIN_LABEL: Record<Vitamin, string> = { b1: 'B1', b12: 'B12' };
const UNIT: Record<Vitamin, string> = { b1: 'mg', b12: 'µg' };

export type AfcdFood = {
	/** AFCD public food key, e.g. F007037. */
	key: string;
	/** The AFCD food name, word for word. */
	afcdName: string;
	/** Words that find it in a recipe, a meal note or a pantry item (lower case, whole words). */
	words: readonly string[];
	/** Per 100 g: B1 in mg, B12 in µg. Only figures we read are here (a missing one = not checked). */
	b1?: number;
	b12?: number;
};

export const AFCD_FOODS: readonly AfcdFood[] = Object.freeze([
	{ key: 'F007037', afcdName: 'Pork, loin roast, lean, raw', words: ['pork'], b1: 0.73, b12: 0.5 },
	{ key: 'F000228', afcdName: 'Bacon, middle rasher, untrimmed, raw', words: ['bacon'], b1: 0.525 },
	{ key: 'F004299', afcdName: 'Ham, leg, lean', words: ['ham'], b1: 0.386 },
	{ key: 'F000739', afcdName: 'Beef, rump steak, lean, raw', words: ['beef', 'steak', 'rump'], b1: 0.03, b12: 1.3 },
	{ key: 'F004954', afcdName: 'Lamb, fillet, lean, raw', words: ['lamb'], b1: 0.09, b12: 1.3 },
	{ key: 'F009791', afcdName: 'Kangaroo, steak, as purchased, raw', words: ['kangaroo'], b12: 1.2 },
	{ key: 'F002594', afcdName: 'Chicken, breast, lean flesh, raw', words: ['chicken'], b1: 0.12, b12: 0.1 },
	{ key: 'F002709', afcdName: 'Chicken, liver, raw', words: ['liver', 'livers', 'pate'], b12: 16.6 },
	{ key: 'F007827', afcdName: 'Salmon, Atlantic, fillet, raw', words: ['salmon'], b1: 0.09, b12: 2.2 },
	{ key: 'F009285', afcdName: 'Tuna, canned in brine, drained', words: ['tuna'], b1: 0, b12: 1.1 },
	{ key: 'F007973', afcdName: 'Sardine, Australian, whole, raw', words: ['sardine', 'sardines'], b1: 0.019, b12: 8.3 },
	{ key: 'F005968', afcdName: 'Mussel, blue, steamed', words: ['mussel', 'mussels'], b1: 0, b12: 20 },
	{ key: 'F007433', afcdName: 'Prawn, flesh, raw (green)', words: ['prawn', 'prawns', 'shrimp'], b12: 1 },
	{ key: 'F003729', afcdName: 'Egg, chicken, whole, raw', words: ['egg', 'eggs', 'omelette', 'frittata'], b1: 0.07, b12: 1.4 },
	{ key: 'F005634', afcdName: 'Milk, cow, fluid, regular fat (~3.5%)', words: ['milk'], b1: 0.023, b12: 0.4 },
	{ key: 'F002414', afcdName: 'Cheese, cheddar, natural, regular fat', words: ['cheddar', 'cheese'], b1: 0.012, b12: 1.7 },
	{ key: 'F009694', afcdName: 'Yoghurt, natural, regular fat (~3%)', words: ['yoghurt', 'yogurt'], b1: 0.021, b12: 0.5 },
	{ key: 'F008215', afcdName: 'Seed, sunflower', words: ['sunflower'], b1: 0.875 },
	{ key: 'F001553', afcdName: 'Bread, from wholemeal flour', words: ['wholemeal'], b1: 0.553 },
	{ key: 'F006143', afcdName: 'Oats, rolled, uncooked', words: ['oats', 'porridge', 'oat'], b1: 0.39 },
	{ key: 'F007648', afcdName: 'Rice, brown, uncooked', words: ['brown rice'], b1: 0.37 },
	{ key: 'F005184', afcdName: 'Lentil, red, hulled, dry', words: ['lentil', 'lentils', 'dal', 'dahl'], b1: 0.44 },
	{ key: 'F002881', afcdName: 'Chickpea, dried', words: ['chickpea', 'chickpeas'], b1: 0.57 },
	{ key: 'F006536', afcdName: 'Pea, green, fresh, raw', words: ['peas'], b1: 0.33 },
	{ key: 'F001844', afcdName: 'Breakfast cereal, whole wheat, biscuit, added vitamins & minerals (Sanitarium Weet Bix)', words: ['weet bix', 'weetbix', 'weet-bix'], b1: 2.567, b12: 0 },
	{ key: 'F009606', afcdName: 'Yeast, dry powder', words: ['yeast'], b1: 0.59, b12: 0 },
	{ key: 'F009176', afcdName: 'Tofu (soy bean curd), firm, as purchased', words: ['tofu'], b1: 0.1, b12: 0 }
]);

export const isRich = (f: AfcdFood, v: Vitamin) => (f[v] ?? 0) >= RDI[v] * RICH_SHARE;
export const amountText = (f: AfcdFood, v: Vitamin) => (f[v] === undefined ? '' : `${f[v]} ${UNIT[v]} per 100 g`);

const norm = (s: string) => ` ${s.toLowerCase().replace(/-/g, ' ').replace(/[^a-z0-9 ]+/g, ' ').replace(/\s+/g, ' ').trim()} `;

/** The AFCD foods mentioned in some text (whole words), in list order. */
export function foodsIn(texts: readonly string[]): AfcdFood[] {
	const t = norm(texts.join(' '));
	return AFCD_FOODS.filter((f) => f.words.some((w) => t.includes(norm(w))));
}

export type RichTag = { vitamin: Vitamin; label: string; foods: AfcdFood[] };

/** "Rich in B1 / B12" for some text: which vitamins, and the AFCD foods that make it so. */
export function richIn(texts: readonly string[]): RichTag[] {
	const found = foodsIn(texts);
	return (['b1', 'b12'] as const)
		.map((v) => ({ vitamin: v, label: `Rich in ${VITAMIN_LABEL[v]}`, foods: found.filter((f) => isRich(f, v)) }))
		.filter((t) => t.foods.length > 0);
}

/** The weekly review note: which vitamins none of the week's meals had a rich food for. */
export function weekVitaminNote(texts: readonly string[]): { missing: Vitamin[]; line: string } {
	if (!texts.some((t) => t.trim())) return { missing: [], line: '' }; // nothing logged: say nothing
	const have = new Set(richIn(texts).map((t) => t.vitamin));
	const missing = (['b1', 'b12'] as const).filter((v) => !have.has(v));
	if (!missing.length) return { missing, line: '' };
	const ideas: Record<Vitamin, string> = { b1: 'pork, wholemeal bread, oats or lentils', b12: 'eggs, fish, red meat, cheese or yoghurt' };
	const line = `Not much ${missing.map((v) => VITAMIN_LABEL[v]).join(' or ')} in this week’s meals that the app could see. Foods rich in it (AFCD): ${missing.map((v) => ideas[v]).join('; ')}.`;
	return { missing, line };
}
