// The cooking guide by appliance (batch N-0, Dave, 10 Dec 2026). Rough cooking TIMES and
// settings, each copied from a page we read, with its source and date, and always shown as
// an ESTIMATE. Safe inside temperatures still come only from the Australian food-safety
// bodies (cooking.ts); a time never replaces checking the centre with a thermometer.
//
// Where a page gives °F, the °C shown is the nearest 10°C (as oven dials go); 325/350/400°F →
// 160/180/200°C are the pairs Philips prints in its own manuals. Pounds and ounces are shown
// in metric with the page's own figure kept beside it. "per kg" times are the page's "per lb"
// times × 2.2. Nothing here is from memory. Foods with no source we have read (South African
// staples such as boerewors and pap, for example) aren't listed rather than guessed.
// Tested in tests/n0.test.ts.

import type { Source } from './cooking.ts';

export const COOK_SOURCES = {
	usdaChicken: {
		name: 'USDA Food Safety and Inspection Service: Chicken from Farm to Table (Approximate Chicken Cooking Times)',
		url: 'https://www.fsis.usda.gov/food-safety/safe-food-handling-and-preparation/poultry/chicken-farm-table',
		pageDate: 'last updated 30 Sep 2024',
		readOn: '2026-12-10'
	},
	usdaBeef: {
		name: 'USDA Food Safety and Inspection Service: Beef from Farm to Table (Approximate Beef Cooking Times)',
		url: 'https://www.fsis.usda.gov/food-safety/safe-food-handling-and-preparation/meat/beef-farm-table',
		pageDate: 'last updated 4 Dec 2024',
		readOn: '2026-12-10'
	},
	usdaPork: {
		name: 'USDA Food Safety and Inspection Service: Fresh Pork from Farm to Table (Safe Cooking Chart)',
		url: 'https://www.fsis.usda.gov/food-safety/safe-food-handling-and-preparation/meat/fresh-pork-farm-table',
		pageDate: 'last updated 10 Dec 2024',
		readOn: '2026-12-10'
	},
	usdaLamb: {
		name: 'USDA Food Safety and Inspection Service: Lamb from Farm to Table',
		url: 'https://www.fsis.usda.gov/food-safety/safe-food-handling-and-preparation/meat/lamb-farm-table',
		pageDate: 'last updated 3 Dec 2024',
		readOn: '2026-12-10'
	},
	philipsAirfryer: {
		name: 'Philips: Air Fryer Cooking Times & Temperature Chart (Airfryer XXL Collection)',
		url: 'https://acc.usa.philips.com/c-e/ho/cooking/cooking-tips/airfryer.html',
		pageDate: 'no date on the page',
		readOn: '2026-12-10'
	},
	instantAirfryer: {
		name: 'Instant Pot Australia: Air Frying and Pressure Cooking Time Tool (air frying rows)',
		url: 'https://www.instantpot.com.au/pages/air-frying-and-pressure-cooking-time-tool',
		pageDate: 'no date on the page',
		readOn: '2026-12-11'
	},
	cosoriAirfryer: {
		name: 'Cosori: The Cosori Iconic Air Fryer Cooking Times Guide (chart for the Iconic air fryer)',
		url: 'https://cosori.com/blogs/blog/air-fryer-cooking-times',
		pageDate: '13 April 2026',
		readOn: '2026-12-11'
	},
	sharpMicrowave: {
		name: 'Sharp R-322B(ST) microwave (900 W) operation manual: Manual chart guides A-2 to A-4',
		url: 'https://www.appliancesonline.com.au/ak/2/0/3/9/20399bd09ad3979e0576754a5dfb5784076d1d0c_Sharp_R32BST_Microwave_900W_User_Manual.pdf',
		pageDate: 'no date in the manual',
		readOn: '2026-12-10'
	},
	brevilleToastie: {
		name: 'Breville the Power Toastie (LTS425GRY) instruction book',
		url: 'https://assets.breville.com/BTS425/LTS425GRY_ANZ_IB_E22_FA.pdf',
		pageDate: 'booklet code E22',
		readOn: '2026-12-10'
	},
	brevilleToaster: {
		name: 'Breville the Lift & Look (BTA360/BTA380) toaster instruction book',
		url: 'https://assets.breville.com/Instruction-Booklets/ANZ/BTA360_ANZ_IB_B15_WEB.pdf',
		pageDate: 'booklet code B15',
		readOn: '2026-12-10'
	},
	brevilleKettle: {
		name: 'Breville the Smart Kettle Pure (BKE830) instruction booklet: variable temperature control table',
		url: 'https://assets.breville.com/Instruction-Booklets/ANZ/Kettles/BKE830_ANZ_IB_G17_WEB.pdf',
		pageDate: 'booklet code G17',
		readOn: '2026-12-10'
	}
} as const satisfies Record<string, Source>;
export type CookSourceKey = keyof typeof COOK_SOURCES;

export const APPLIANCES = [
	{ value: 'oven', label: 'Oven', icon: '♨️' },
	{ value: 'airfryer', label: 'Air fryer', icon: '🌀' },
	{ value: 'microwave', label: 'Microwave', icon: '📡' },
	{ value: 'stove', label: 'Stove', icon: '🍳' },
	{ value: 'grill', label: 'Grill or barbecue', icon: '🔥' },
	{ value: 'toastie', label: 'Toastie maker', icon: '🥪' },
	{ value: 'toaster', label: 'Toaster', icon: '🍞' },
	{ value: 'kettle', label: 'Kettle', icon: '🫖' }
] as const;
export type Appliance = (typeof APPLIANCES)[number]['value'];

export const COOK_CATEGORIES = [
	{ value: 'poultry', label: 'Poultry' },
	{ value: 'red-meat', label: 'Red meat' },
	{ value: 'pork', label: 'Pork' },
	{ value: 'fish', label: 'Fish and seafood' },
	{ value: 'veg', label: 'Vegetables and potatoes' },
	{ value: 'eggs', label: 'Eggs' },
	{ value: 'bread', label: 'Bread and toasties' },
	{ value: 'baking', label: 'Baking' },
	{ value: 'frozen', label: 'Frozen and snacks' },
	{ value: 'grains', label: 'Rice, pasta, oats and hot drinks' }
] as const;
export type CookCategory = (typeof COOK_CATEGORIES)[number]['value'];

/** Keys of the safe inside temperatures in cooking.ts. */
type SafeKey = 'poultry' | 'mince' | 'rolled' | 'red-meat' | 'pork' | 'fish' | 'reheat';

export type CookTime = {
	key: string;
	food: string;
	icon: string;
	category: CookCategory;
	appliance: Appliance;
	/** How much or how big, as on the source (metric first). */
	amount?: string;
	/** Temperature or setting, e.g. "180°C", "100% power", "browning 2–3 of 6". */
	setting: string;
	/** Rough time, as on the source. */
	time: string;
	note?: string;
	/** The Australian safe inside temperature to show beside it (cooking.ts). */
	safeTempKey?: SafeKey;
	source: CookSourceKey;
	/** Always true: a time is a rough guide, never a promise. */
	estimate: true;
};

type Row = Omit<CookTime, 'key' | 'estimate' | 'appliance' | 'source'>;
const slug = (s: string) => s.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '');
/** `maker` goes on the end of the key when two makers list the same food for one appliance. */
const rows = (appliance: Appliance, source: CookSourceKey, list: Row[], maker = ''): CookTime[] =>
	list.map((r) => ({ ...r, key: `${appliance}-${slug(r.food)}-${slug(r.amount ?? '')}`.replace(/-+$/, '') + (maker ? `-${maker}` : ''), appliance, source, estimate: true }));

const UNSTUFFED = 'Unstuffed. If stuffed, add another 15 to 30 minutes.';
const SHARP_FRESH = 'Cover. Stand for 3 minutes.';
const SHARP_FROZEN = 'Cover; stir halfway. Stand for 2 minutes.';

export const COOK_TIMES: readonly CookTime[] = Object.freeze([
	// ---- Oven: USDA (°F on the page) ----
	...rows('oven', 'usdaChicken', [
		{ food: 'Whole chicken', icon: '🍗', category: 'poultry', amount: '1.4–1.8 kg (3–4 lb)', setting: '180°C (350°F)', time: '1¼–1½ hours', note: UNSTUFFED, safeTempKey: 'poultry' },
		{ food: 'Whole large chicken (roasting hen)', icon: '🍗', category: 'poultry', amount: '2.3–3.2 kg (5–7 lb)', setting: '180°C (350°F)', time: '2–2¼ hours', note: UNSTUFFED, safeTempKey: 'poultry' },
		{ food: 'Small whole chicken (Cornish hen)', icon: '🍗', category: 'poultry', amount: '510–680 g (18–24 oz)', setting: '180°C (350°F)', time: '50–60 min', note: UNSTUFFED, safeTempKey: 'poultry' },
		{ food: 'Chicken breast, bone-in', icon: '🍗', category: 'poultry', amount: '170–225 g each (6–8 oz)', setting: '180°C (350°F)', time: '30–40 min', safeTempKey: 'poultry' },
		{ food: 'Chicken breast, boneless', icon: '🍗', category: 'poultry', amount: '115 g each (4 oz)', setting: '180°C (350°F)', time: '20–30 min', safeTempKey: 'poultry' },
		{ food: 'Chicken legs or thighs', icon: '🍗', category: 'poultry', amount: '115–225 g each (4–8 oz)', setting: '180°C (350°F)', time: '40–50 min', safeTempKey: 'poultry' },
		{ food: 'Chicken drumsticks', icon: '🍗', category: 'poultry', amount: '115 g each (4 oz)', setting: '180°C (350°F)', time: '35–45 min', safeTempKey: 'poultry' },
		{ food: 'Chicken wings', icon: '🍗', category: 'poultry', amount: '55–85 g each (2–3 oz)', setting: '180°C (350°F)', time: '30–40 min', safeTempKey: 'poultry' }
	]),
	...rows('oven', 'usdaBeef', [
		{ food: 'Beef rib roast, bone-in', icon: '🥩', category: 'red-meat', amount: '1.8–2.7 kg (4–6 lb)', setting: '160°C (325°F)', time: 'about 51–55 min per kg (23–25 min per lb)', safeTempKey: 'red-meat' },
		{ food: 'Beef rib roast, boneless rolled', icon: '🥩', category: 'red-meat', amount: '1.8–2.7 kg (4–6 lb)', setting: '160°C (325°F)', time: 'as bone-in, plus about 11–18 min per kg (5–8 min per lb)', safeTempKey: 'rolled' },
		{ food: 'Beef round or rump roast', icon: '🥩', category: 'red-meat', amount: '1.1–1.8 kg (2½–4 lb)', setting: '160°C (325°F)', time: 'about 66–77 min per kg (30–35 min per lb)', safeTempKey: 'red-meat' },
		{ food: 'Beef tenderloin (eye fillet), whole', icon: '🥩', category: 'red-meat', amount: '1.8–2.7 kg (4–6 lb)', setting: '220°C (425°F)', time: '45–60 min in all', safeTempKey: 'red-meat' },
		{ food: 'Beef chuck roast or brisket, braised', icon: '🥩', category: 'red-meat', amount: '1.4–1.8 kg (3–4 lb)', setting: '160°C (325°F), covered with some liquid', time: '1½–2½ hours', safeTempKey: 'red-meat' },
		{ food: 'Beef short ribs, braised', icon: '🥩', category: 'red-meat', amount: '10 cm long, 5 cm thick (4 × 2 in)', setting: '160°C (325°F), covered with some liquid', time: '1½–2½ hours', safeTempKey: 'red-meat' }
	]),
	...rows('oven', 'usdaPork', [
		{ food: 'Pork loin roast', icon: '🥓', category: 'pork', amount: '0.9–2.3 kg (2–5 lb)', setting: '180°C (350°F), shallow pan, uncovered', time: 'about 44 min per kg (20 min per lb)', safeTempKey: 'pork' },
		{ food: 'Pork shoulder (Boston butt)', icon: '🥓', category: 'pork', amount: '1.4–2.7 kg (3–6 lb)', setting: '180°C (350°F), shallow pan, uncovered', time: 'about 99 min per kg (45 min per lb)', safeTempKey: 'pork' },
		{ food: 'Pork leg, half, bone-in', icon: '🥓', category: 'pork', amount: '2.3–3.6 kg (5–8 lb)', setting: '180°C (350°F), shallow pan, uncovered', time: 'about 51–55 min per kg (22–25 min per lb)', safeTempKey: 'pork' },
		{ food: 'Pork tenderloin', icon: '🥓', category: 'pork', amount: '225–680 g (½–1½ lb)', setting: '220–230°C (425–450°F)', time: '20–27 min in all', safeTempKey: 'pork' },
		{ food: 'Pork ribs', icon: '🥓', category: 'pork', amount: '0.9–1.8 kg (2–4 lb)', setting: '180°C (350°F)', time: '1½–2 hours, or until fork tender', safeTempKey: 'pork' }
	]),
	...rows('oven', 'usdaLamb', [
		{ food: 'Lamb leg, bone-in', icon: '🍖', category: 'red-meat', amount: '2.3–3.2 kg (5–7 lb)', setting: '160°C (325°F)', time: 'about 44–55 min per kg (20–25 min per lb)', safeTempKey: 'red-meat' },
		{ food: 'Lamb leg, bone-in, large', icon: '🍖', category: 'red-meat', amount: '3.2–4.1 kg (7–9 lb)', setting: '160°C (325°F)', time: 'about 33–44 min per kg (15–20 min per lb)', safeTempKey: 'red-meat' },
		{ food: 'Lamb leg, boneless rolled', icon: '🍖', category: 'red-meat', amount: '1.8–3.2 kg (4–7 lb)', setting: '160°C (325°F)', time: 'about 55–66 min per kg (25–30 min per lb)', safeTempKey: 'rolled' },
		{ food: 'Lamb shoulder roast', icon: '🍖', category: 'red-meat', amount: '1.4–1.8 kg (3–4 lb)', setting: '160°C (325°F)', time: 'about 66–77 min per kg (30–35 min per lb)', safeTempKey: 'red-meat' }
	]),

	// ---- Air fryer: Philips (°F on the page; Philips' own °C pairs) ----
	...rows('airfryer', 'philipsAirfryer', [
		{ food: 'Frozen fries', icon: '🍟', category: 'frozen', amount: '200–800 g', setting: '180°C (350°F)', time: '11–25 min' },
		{ food: 'Homemade fries', icon: '🍟', category: 'veg', amount: '200–800 g', setting: '180°C (350°F)', time: '12–25 min' },
		{ food: 'Potato wedges', icon: '🥔', category: 'veg', amount: '200–800 g', setting: '180°C (350°F)', time: '15–27 min' },
		{ food: 'Frozen snacks (spring rolls, nuggets)', icon: '🥟', category: 'frozen', amount: '100–400 g', setting: '180°C (350°F)', time: '6–10 min', note: 'Check the packet too.' },
		{ food: 'Pork chops', icon: '🥓', category: 'pork', amount: '100–500 g', setting: '200°C (400°F)', time: '8–14 min', safeTempKey: 'pork' },
		{ food: 'Hamburger patties', icon: '🍔', category: 'red-meat', amount: '100–500 g', setting: '160°C (325°F)', time: '7–14 min', safeTempKey: 'mince' },
		{ food: 'Sausages', icon: '🌭', category: 'red-meat', amount: '100–500 g', setting: '160°C (325°F)', time: '3–15 min', safeTempKey: 'mince' },
		{ food: 'Chicken drumsticks', icon: '🍗', category: 'poultry', amount: '100–500 g', setting: '180°C (350°F)', time: '15–22 min', safeTempKey: 'poultry' },
		{ food: 'Chicken breast', icon: '🍗', category: 'poultry', amount: '100–500 g', setting: '180°C (350°F)', time: '10–15 min', safeTempKey: 'poultry' },
		{ food: 'Quiche', icon: '🥧', category: 'baking', amount: '300 g', setting: '160°C (325°F)', time: '20–25 min' },
		{ food: 'Muffins', icon: '🧁', category: 'baking', amount: '80–300 g', setting: '180°C (350°F)', time: '8–13 min' },
		{ food: 'Cake', icon: '🍰', category: 'baking', amount: '200–400 g', setting: '160°C (325°F)', time: '15–25 min' },
		{ food: 'Mixed vegetables', icon: '🥕', category: 'veg', amount: '100–500 g', setting: '180°C (350°F)', time: '8–12 min' },
		{ food: 'Toast or pre-baked bread rolls', icon: '🍞', category: 'bread', amount: '50–100 g', setting: '200°C (400°F)', time: '3–6 min' },
		{ food: 'Fresh bread or rolls', icon: '🥖', category: 'bread', amount: '100–500 g', setting: '180°C (350°F)', time: '12–25 min' },
		{ food: 'Fish', icon: '🐟', category: 'fish', amount: '150–400 g', setting: '200°C (400°F)', time: '10–18 min', safeTempKey: 'fish' },
		{ food: 'Shellfish', icon: '🦐', category: 'fish', amount: '100–400 g', setting: '180°C (350°F)', time: '7–15 min', safeTempKey: 'fish' },
		{ food: 'Crumbed schnitzel', icon: '🍗', category: 'poultry', amount: '100–300 g', setting: '180°C (350°F)', time: '8–15 min', safeTempKey: 'poultry' }
	]),

	// ---- Air fryer: Instant Pot Australia (°C on the page; words changed to Australian ones) ----
	...rows('airfryer', 'instantAirfryer', [
		{ food: 'Asparagus', icon: '🥦', category: 'veg', setting: '180°C', time: '8–12 min', note: 'Instant setting: Grill.' },
		{ food: 'Eggplant halves', icon: '🍆', category: 'veg', setting: '160°C', time: '20–25 min' },
		{ food: 'Broccoli florets', icon: '🥦', category: 'veg', setting: '200°C', time: '5–6 min' },
		{ food: 'Brussels sprouts', icon: '🥬', category: 'veg', setting: '170°C', time: '14–16 min' },
		{ food: 'Butternut pumpkin', icon: '🎃', category: 'veg', amount: '2.5 cm cubes', setting: '180°C', time: '16–18 min', note: 'The page calls it butternut squash.' },
		{ food: 'Carrots', icon: '🥕', category: 'veg', amount: '2 cm batons', setting: '180°C', time: '14–16 min' },
		{ food: 'Cauliflower florets', icon: '🥦', category: 'veg', setting: '180°C', time: '10–14 min' },
		{ food: 'Corn on the cob', icon: '🌽', category: 'veg', amount: 'whole', setting: '200°C', time: '8–10 min' },
		{ food: 'Zucchini fries', icon: '🥒', category: 'veg', amount: '1.5 cm thick', setting: '180°C', time: '12–15 min' },
		{ food: 'Mushrooms, sliced', icon: '🍄', category: 'veg', setting: '180°C', time: '8–10 min' },
		{ food: 'Mushrooms, large and flat', icon: '🍄', category: 'veg', setting: '205°C', time: '7–9 min', note: 'Instant setting: Grill.' },
		{ food: 'Capsicum, diced', icon: '🫑', category: 'veg', amount: '2–3 cm cubes', setting: '205°C', time: '10–12 min', note: 'Instant setting: Grill.' },
		{ food: 'New potatoes', icon: '🥔', category: 'veg', setting: '180°C', time: '20–25 min' },
		{ food: 'Hasselback potatoes', icon: '🥔', category: 'veg', setting: '180°C', time: '20–25 min' },
		{ food: 'Jacket potatoes', icon: '🥔', category: 'veg', setting: '200°C', time: '45–60 min', note: 'Instant setting: Roast.' },
		{ food: 'Hot chips (from fresh potato)', icon: '🍟', category: 'veg', setting: '200°C', time: '18–20 min' },
		{ food: 'Roast potatoes', icon: '🥔', category: 'veg', amount: 'par-boiled first', setting: '205°C', time: '20–25 min', note: 'Instant setting: Roast.' },
		{ food: 'Sweet potato chips', icon: '🍠', category: 'veg', setting: '190°C', time: '10–15 min' },
		{ food: 'Sweet potato, baked whole', icon: '🍠', category: 'veg', setting: '200°C', time: '35–45 min', note: 'Instant setting: Roast.' },
		{ food: 'Bacon, back (short cut)', icon: '🥓', category: 'pork', setting: '180°C', time: '8–10 min', safeTempKey: 'pork' },
		{ food: 'Bacon, streaky', icon: '🥓', category: 'pork', setting: '205°C', time: '5–7 min', note: 'Instant setting: Grill.', safeTempKey: 'pork' },
		{ food: 'Bacon pieces (lardons)', icon: '🥓', category: 'pork', setting: '180°C', time: '4 min', safeTempKey: 'pork' },
		{ food: 'Burgers', icon: '🍔', category: 'red-meat', setting: '205°C', time: '10–12 min', note: 'Instant setting: Grill.', safeTempKey: 'mince' },
		{ food: 'Whole chicken', icon: '🍗', category: 'poultry', setting: '180°C', time: '40–60 min', note: 'Instant setting: Roast.', safeTempKey: 'poultry' },
		{ food: 'Chicken breast, boneless', icon: '🍗', category: 'poultry', setting: '180°C', time: '12–14 min', safeTempKey: 'poultry' },
		{ food: 'Chicken thighs, boneless', icon: '🍗', category: 'poultry', setting: '200°C', time: '12–14 min', safeTempKey: 'poultry' },
		{ food: 'Chicken tenderloins (mini fillets)', icon: '🍗', category: 'poultry', setting: '180°C', time: '9–12 min', safeTempKey: 'poultry' },
		{ food: 'Chicken wings or drumsticks', icon: '🍗', category: 'poultry', setting: '200°C', time: '10–15 min', safeTempKey: 'poultry' },
		{ food: 'Lamb chops', icon: '🍖', category: 'red-meat', setting: '200°C', time: '5–8 min', safeTempKey: 'red-meat' },
		{ food: 'Meatballs', icon: '🧆', category: 'red-meat', setting: '180°C', time: '8–12 min', safeTempKey: 'mince' },
		{ food: 'Pork chops', icon: '🥩', category: 'pork', setting: '180°C', time: '10–12 min', safeTempKey: 'pork' },
		{ food: 'Pork schnitzel, uncrumbed (escalope)', icon: '🥩', category: 'pork', setting: '180°C', time: '6–7 min', safeTempKey: 'pork' },
		{ food: 'Steak', icon: '🥩', category: 'red-meat', setting: '205°C', time: '5–10 min', note: 'Instant setting: Grill.', safeTempKey: 'red-meat' },
		{ food: 'Thin sausages (chipolatas)', icon: '🌭', category: 'red-meat', setting: '180°C', time: '12–15 min', safeTempKey: 'mince' },
		{ food: 'Sausages, thick', icon: '🌭', category: 'red-meat', setting: '180°C', time: '16–20 min', safeTempKey: 'mince' },
		{ food: 'White fish fillet', icon: '🐟', category: 'fish', setting: '180°C', time: '5–10 min', note: 'Depends on thickness.', safeTempKey: 'fish' },
		{ food: 'Prawns', icon: '🦐', category: 'fish', setting: '180°C', time: '4–6 min', safeTempKey: 'fish' },
		{ food: 'Salmon fillet', icon: '🐟', category: 'fish', setting: '180°C', time: '8–12 min', note: 'Instant setting: Bake.', safeTempKey: 'fish' },
		{ food: 'Scallops', icon: '🦪', category: 'fish', setting: '200°C', time: '3–4 min', note: 'Turn once.', safeTempKey: 'fish' },
		{ food: 'Tuna steak', icon: '🐟', category: 'fish', setting: '200°C', time: '8–10 min', note: 'Turn once.', safeTempKey: 'fish' },
		{ food: 'Frozen chicken nuggets', icon: '🍗', category: 'frozen', setting: '180°C', time: '13–16 min', note: 'Check the packet too.', safeTempKey: 'poultry' },
		{ food: 'Frozen chips', icon: '🍟', category: 'frozen', setting: '180°C', time: '15–18 min' },
		{ food: 'Frozen French fries (thin)', icon: '🍟', category: 'frozen', setting: '180°C', time: '13–16 min' },
		{ food: 'Frozen pizza', icon: '🍕', category: 'frozen', setting: '180°C', time: '6–9 min' },
		{ food: 'Frozen sweet potato chips', icon: '🍠', category: 'frozen', setting: '180°C', time: '13–16 min' },
		{ food: 'Frozen fish fingers', icon: '🐟', category: 'frozen', setting: '180°C', time: '10–12 min', note: 'Check the packet too.', safeTempKey: 'fish' },
		{ food: 'Pastry, from raw', icon: '🥐', category: 'baking', setting: '176°C', time: '8–13 min', note: 'Instant setting: Bake.' },
		{ food: 'Cake', icon: '🍰', category: 'baking', amount: '15 cm round tin', setting: '176°C', time: '20–30 min', note: 'Instant setting: Bake. Cover with foil for the last 10 minutes.' },
		{ food: 'Biscuits (cookies)', icon: '🍪', category: 'baking', setting: '160°C', time: '6–12 min', note: 'Instant setting: Bake. Depends on size.' },
		{ food: 'Fresh pizza', icon: '🍕', category: 'baking', setting: '176°C', time: '5–7 min', note: 'Instant setting: Bake.' },
		{ food: 'Oat slice (flapjack)', icon: '🍪', category: 'baking', amount: '15–20 cm square tin', setting: '160°C', time: '20–30 min', note: 'Instant setting: Bake. Cover with foil for the first 15 minutes.' },
		{ food: 'Toast', icon: '🍞', category: 'bread', setting: '205°C', time: '3–4 min', note: 'Instant setting: Grill.' },
		{ food: 'Cheese on toast or nachos', icon: '🧀', category: 'bread', setting: '205°C', time: '3–4 min', note: 'Instant setting: Grill.' }
	], 'instant'),

	// ---- Air fryer: Cosori Iconic (°F on the page; °C to the nearest 10; inches, ounces and pounds in metric with the page's figure beside) ----
	...rows('airfryer', 'cosoriAirfryer', [
		{ food: 'Broccoli', icon: '🥦', category: 'veg', amount: 'small florets', setting: '220°C (425°F)', time: '5–9 min', note: 'Shake halfway.' },
		{ food: 'Brussels sprouts', icon: '🥬', category: 'veg', amount: 'quartered', setting: '210°C (415°F)', time: '8–16 min', note: 'Shake halfway.' },
		{ food: 'Carrots', icon: '🥕', category: 'veg', amount: 'sliced', setting: '220°C (425°F)', time: '10–16 min', note: 'Shake halfway.' },
		{ food: 'Cauliflower', icon: '🥦', category: 'veg', amount: 'florets', setting: '220°C (425°F)', time: '8–14 min', note: 'Shake halfway.' },
		{ food: 'Corn on the cob', icon: '🌽', category: 'veg', amount: 'whole', setting: '190°C (380°F)', time: '10–18 min', note: 'Turn halfway.' },
		{ food: 'Green beans', icon: '🫛', category: 'veg', amount: 'whole', setting: '210°C (415°F)', time: '4–8 min', note: 'Shake halfway.' },
		{ food: 'Mushrooms', icon: '🍄', category: 'veg', amount: 'whole', setting: '190°C (380°F)', time: '8–14 min', note: 'Shake halfway.' },
		{ food: 'Capsicum', icon: '🫑', category: 'veg', amount: '2.5 cm dice (1 inch)', setting: '200°C (385°F)', time: '6–12 min', note: 'Shake halfway.' },
		{ food: 'Potatoes, cubed', icon: '🥔', category: 'veg', amount: '2.5 cm (1 inch)', setting: '200°C (390°F)', time: '8–16 min', note: 'Shake halfway.' },
		{ food: 'Potatoes, baked whole', icon: '🥔', category: 'veg', amount: '255–285 g each (9–10 oz)', setting: '200°C (385°F)', time: '50–60 min' },
		{ food: 'Sweet potato, baked whole', icon: '🍠', category: 'veg', amount: '255–285 g each (9–10 oz)', setting: '200°C (385°F)', time: '45–60 min' },
		{ food: 'Zucchini or squash', icon: '🥒', category: 'veg', amount: '2.5 cm slices (1 inch)', setting: '200°C (385°F)', time: '8–14 min', note: 'Shake halfway.' },
		{ food: 'Asparagus', icon: '🥦', category: 'veg', amount: 'whole spears', setting: '190°C (365°F)', time: '5–8 min' },
		{ food: 'Eggplant', icon: '🍆', category: 'veg', amount: 'halved', setting: '220°C (435°F)', time: '10–18 min' },
		{ food: 'Chicken breast, boneless', icon: '🍗', category: 'poultry', amount: '225–285 g each (8–10 oz)', setting: '200°C (390°F)', time: '15–22 min', note: 'Flip halfway.', safeTempKey: 'poultry' },
		{ food: 'Chicken breast, bone-in', icon: '🍗', category: 'poultry', amount: '285 g each (10 oz)', setting: '200°C (395°F)', time: '24–34 min', note: 'Flip halfway.', safeTempKey: 'poultry' },
		{ food: 'Chicken breast, thin-cut', icon: '🍗', category: 'poultry', amount: '140 g each (5 oz)', setting: '200°C (390°F)', time: '10–18 min', note: 'Flip halfway.', safeTempKey: 'poultry' },
		{ food: 'Chicken tenderloins', icon: '🍗', category: 'poultry', amount: '450 g (1 lb)', setting: '200°C (395°F)', time: '8–12 min', note: 'Flip halfway.', safeTempKey: 'poultry' },
		{ food: 'Chicken wings', icon: '🍗', category: 'poultry', amount: '900 g (2 lb)', setting: '200°C (400°F)', time: '16–22 min', note: 'Shake halfway.', safeTempKey: 'poultry' },
		{ food: 'Chicken drumsticks', icon: '🍗', category: 'poultry', amount: '6 pieces', setting: '200°C (395°F)', time: '18–24 min', note: 'Flip halfway.', safeTempKey: 'poultry' },
		{ food: 'Chicken thighs, bone-in', icon: '🍗', category: 'poultry', setting: '200°C (390°F)', time: '18–24 min', note: 'Flip halfway.', safeTempKey: 'poultry' },
		{ food: 'Chicken thighs, boneless', icon: '🍗', category: 'poultry', setting: '200°C (390°F)', time: '8–14 min', note: 'Flip halfway.', safeTempKey: 'poultry' },
		{ food: 'Whole chicken', icon: '🍗', category: 'poultry', amount: '2 kg (4.5 lb)', setting: '180°C (355°F)', time: '55–60 min', safeTempKey: 'poultry' },
		{ food: 'Sirloin steak (New York strip)', icon: '🥩', category: 'red-meat', amount: '2.5 cm thick (1 inch)', setting: '230°C (450°F)', time: '6–12 min', note: 'Flip halfway.', safeTempKey: 'red-meat' },
		{ food: 'Scotch fillet steak (boneless ribeye)', icon: '🥩', category: 'red-meat', amount: '2.5 cm thick (1 inch)', setting: '230°C (450°F)', time: '6–12 min', note: 'Flip halfway.', safeTempKey: 'red-meat' },
		{ food: 'Rib eye steak, bone-in', icon: '🥩', category: 'red-meat', amount: '2–3 cm thick (¾–1¼ inch)', setting: '230°C (450°F)', time: '6–14 min', note: 'Flip halfway.', safeTempKey: 'red-meat' },
		{ food: 'Flank steak', icon: '🥩', category: 'red-meat', amount: '2.5 cm thick (1 inch)', setting: '230°C (450°F)', time: '8–14 min', note: 'Flip halfway.', safeTempKey: 'red-meat' },
		{ food: 'Hamburger patties', icon: '🍔', category: 'red-meat', amount: '115 g each, 1.3–2 cm thick (4 oz, ½–¾ inch)', setting: '230°C (450°F)', time: '6–14 min', note: 'Flip halfway.', safeTempKey: 'mince' },
		{ food: 'Pork chops, boneless', icon: '🥩', category: 'pork', setting: '230°C (450°F)', time: '6–14 min', note: 'Flip halfway.', safeTempKey: 'pork' },
		{ food: 'Pork chops, bone-in', icon: '🥩', category: 'pork', setting: '230°C (450°F)', time: '8–16 min', note: 'Flip halfway.', safeTempKey: 'pork' },
		{ food: 'Pork fillet (tenderloin)', icon: '🥩', category: 'pork', amount: '450 g (1 lb)', setting: '200°C (385°F)', time: '18–25 min', safeTempKey: 'pork' },
		{ food: 'Meatballs', icon: '🧆', category: 'red-meat', amount: '5 cm (2 inch)', setting: '200°C (390°F)', time: '10–14 min', note: 'Shake halfway.', safeTempKey: 'mince' },
		{ food: 'Bacon, regular', icon: '🥓', category: 'pork', setting: '200°C (385°F)', time: '5–8 min', note: 'Flip halfway.', safeTempKey: 'pork' },
		{ food: 'Bacon, thick cut', icon: '🥓', category: 'pork', setting: '200°C (385°F)', time: '6–10 min', note: 'Flip halfway.', safeTempKey: 'pork' },
		{ food: 'Sausages, raw', icon: '🌭', category: 'red-meat', amount: '5 cm (2 inch)', setting: '210°C (410°F)', time: '7–12 min', note: 'Turn halfway.', safeTempKey: 'mince' },
		{ food: 'Salmon fillet', icon: '🐟', category: 'fish', amount: '2.5 cm thick (1 inch)', setting: '190°C (380°F)', time: '6–12 min', safeTempKey: 'fish' },
		{ food: 'Salmon fillet, thin', icon: '🐟', category: 'fish', amount: '1.3–2 cm thick (½–¾ inch)', setting: '190°C (380°F)', time: '6–8 min', safeTempKey: 'fish' },
		{ food: 'White fish fillet', icon: '🐟', category: 'fish', amount: '2.5–5 cm thick (1–2 inches)', setting: '190°C (380°F)', time: '8–12 min', safeTempKey: 'fish' },
		{ food: 'Prawns, large', icon: '🦐', category: 'fish', setting: '230°C (450°F)', time: '3–5 min', note: 'Shake halfway.', safeTempKey: 'fish' },
		{ food: 'Scallops', icon: '🦪', category: 'fish', setting: '230°C (450°F)', time: '3–7 min', safeTempKey: 'fish' },
		{ food: 'Lobster tail', icon: '🦞', category: 'fish', setting: '190°C (380°F)', time: '8–10 min', safeTempKey: 'fish' },
		{ food: 'Calamari rings', icon: '🦑', category: 'fish', amount: '6 mm rings (¼ inch)', setting: '230°C (450°F)', time: '5–9 min', note: 'Shake halfway.', safeTempKey: 'fish' },
		{ food: 'Frozen chicken nuggets', icon: '🍗', category: 'frozen', setting: '200°C (385°F)', time: '7–12 min', note: 'Shake halfway. Check the packet too.', safeTempKey: 'poultry' },
		{ food: 'Frozen chicken tenders', icon: '🍗', category: 'frozen', setting: '200°C (385°F)', time: '8–12 min', note: 'Flip halfway. Check the packet too.', safeTempKey: 'poultry' },
		{ food: 'Frozen mozzarella sticks', icon: '🧀', category: 'frozen', setting: '200°C (395°F)', time: '6–9 min', note: 'Flip halfway.' },
		{ food: 'Frozen onion rings', icon: '🧅', category: 'frozen', setting: '200°C (390°F)', time: '10–16 min', note: 'Shake halfway.' },
		{ food: 'Frozen fries, thin cut', icon: '🍟', category: 'frozen', setting: '200°C (395°F)', time: '14–18 min', note: 'Shake halfway.' },
		{ food: 'Frozen chips, thick cut', icon: '🍟', category: 'frozen', setting: '200°C (395°F)', time: '16–22 min', note: 'Shake halfway.' },
		{ food: 'Frozen sweet potato fries', icon: '🍠', category: 'frozen', setting: '200°C (395°F)', time: '14–18 min', note: 'Shake halfway.' },
		{ food: 'Frozen potato gems (tater tots)', icon: '🥔', category: 'frozen', setting: '200°C (400°F)', time: '16–24 min', note: 'Shake halfway.' },
		{ food: 'Frozen fish fingers', icon: '🐟', category: 'frozen', setting: '200°C (395°F)', time: '6–14 min', note: 'Flip halfway. Check the packet too.', safeTempKey: 'fish' },
		{ food: 'Frozen spring rolls', icon: '🥟', category: 'frozen', setting: '200°C (400°F)', time: '6–10 min', note: 'Flip halfway.' },
		{ food: 'Frozen dumplings', icon: '🥟', category: 'frozen', setting: '200°C (385°F)', time: '6–12 min' },
		{ food: 'Frozen taquitos', icon: '🌯', category: 'frozen', setting: '190°C (375°F)', time: '6–12 min' },
		{ food: 'Frozen burrito', icon: '🌯', category: 'frozen', amount: 'wrapped in foil', setting: '160°C (320°F)', time: '14–20 min', note: 'Flip halfway.' },
		{ food: 'Frozen crumbed prawns', icon: '🦐', category: 'frozen', setting: '200°C (390°F)', time: '7–12 min', note: 'Shake halfway. Check the packet too.', safeTempKey: 'fish' },
		{ food: 'Frozen fish fillets', icon: '🐟', category: 'frozen', setting: '200°C (400°F)', time: '8–16 min', note: 'Flip halfway. Check the packet too.', safeTempKey: 'fish' },
		{ food: 'Biscuits (cookies)', icon: '🍪', category: 'baking', setting: '150°C (300°F)', time: '10–14 min', note: 'Use baking paper.' },
		{ food: 'Cake', icon: '🍰', category: 'baking', amount: '20 cm round (8 inch)', setting: '150°C (300°F)', time: '20–30 min', note: 'Cover with foil if the top browns too fast.' },
		{ food: 'Cupcakes or muffins', icon: '🧁', category: 'baking', amount: '¼ cup batter each', setting: '150°C (300°F)', time: '10–15 min' },
		{ food: 'Cheesecake', icon: '🍰', category: 'baking', amount: '15 cm (6 inch)', setting: '140°C (280°F)', time: '20–30 min', note: 'Cover with foil if needed.' },
		{ food: 'Quick bread, mini loaf', icon: '🍞', category: 'baking', amount: '7.5 × 13 × 5 cm tin (3 × 5 × 2 inch)', setting: '150°C (300°F)', time: '25–35 min' },
		{ food: 'Scones (American biscuits)', icon: '🥐', category: 'baking', amount: '7.5 cm round (3 inch)', setting: '170°C (330°F)', time: '11–15 min' },
		{ food: 'Cinnamon scrolls', icon: '🥐', category: 'baking', setting: '170°C (330°F)', time: '10–15 min' }
	], 'cosori'),

	// ---- Microwave: Sharp R-322B(ST), 900 W ----
	...rows('microwave', 'sharpMicrowave', [
		{ food: 'Asparagus (halved)', icon: '🥦', category: 'veg', amount: '250 g + 1 tbsp water', setting: '100% power', time: '4–5 min', note: SHARP_FRESH },
		{ food: 'Green beans (topped and tailed)', icon: '🫛', category: 'veg', amount: '500 g + 1 tbsp water', setting: '100% power', time: '5–7 min', note: SHARP_FRESH },
		{ food: 'Broccoli (even florets)', icon: '🥦', category: 'veg', amount: '500 g + 1 tbsp water', setting: '100% power', time: '5–7 min', note: SHARP_FRESH },
		{ food: 'Brussels sprouts', icon: '🥬', category: 'veg', amount: '250 g + 1 tbsp water', setting: '100% power', time: '4–6 min', note: SHARP_FRESH },
		{ food: 'Cabbage (shredded)', icon: '🥬', category: 'veg', amount: '500 g + 2 tbsp water', setting: '100% power', time: '7–9 min', note: SHARP_FRESH },
		{ food: 'Carrots (sliced)', icon: '🥕', category: 'veg', amount: '500 g', setting: '100% power', time: '6–8 min', note: `${SHARP_FRESH} Longer for less crunch.` },
		{ food: 'Cauliflower (even florets)', icon: '🥦', category: 'veg', amount: '500 g + 1 tbsp water', setting: '100% power', time: '6–8 min', note: SHARP_FRESH },
		{ food: 'Corn on the cob', icon: '🌽', category: 'veg', amount: '2 pieces', setting: '100% power', time: '6½–8½ min', note: SHARP_FRESH },
		{ food: 'Mushrooms (quartered)', icon: '🍄', category: 'veg', amount: '500 g + 2 tbsp butter', setting: '100% power', time: '5–7 min', note: SHARP_FRESH },
		{ food: 'Potatoes (peeled, cut in eighths)', icon: '🥔', category: 'veg', amount: '4 medium + 1 cup water', setting: '100% power', time: '10–12 min', note: SHARP_FRESH },
		{ food: 'Pumpkin (2 cm cubes)', icon: '🎃', category: 'veg', amount: '500 g', setting: '100% power', time: '6–8 min', note: SHARP_FRESH },
		{ food: 'Spinach (shredded)', icon: '🥬', category: 'veg', amount: '250 g + 2 tbsp water', setting: '100% power', time: '6–8 min', note: SHARP_FRESH },
		{ food: 'Snow peas (topped and tailed)', icon: '🫛', category: 'veg', amount: '250 g + 1 tbsp water', setting: '100% power', time: '3–4 min', note: SHARP_FRESH },
		{ food: 'Squash (whole, pierced)', icon: '🎃', category: 'veg', amount: '250 g', setting: '100% power', time: '4–5 min', note: SHARP_FRESH },
		{ food: 'Sweet potato (2 cm cubes)', icon: '🍠', category: 'veg', amount: '500 g + 2 tbsp water', setting: '100% power', time: '7–9 min', note: SHARP_FRESH },
		{ food: 'Zucchini (sliced)', icon: '🥒', category: 'veg', amount: '500 g + 1 tbsp water', setting: '100% power', time: '5–7 min', note: SHARP_FRESH },
		{ food: 'Frozen green beans', icon: '🫛', category: 'frozen', amount: '500 g', setting: '100% power', time: '9–10 min', note: SHARP_FROZEN },
		{ food: 'Frozen broccoli', icon: '🥦', category: 'frozen', amount: '500 g', setting: '100% power', time: '9–10 min', note: SHARP_FROZEN },
		{ food: 'Frozen carrots (whole)', icon: '🥕', category: 'frozen', amount: '500 g', setting: '100% power', time: '9–11 min', note: SHARP_FROZEN },
		{ food: 'Frozen cauliflower', icon: '🥦', category: 'frozen', amount: '500 g', setting: '100% power', time: '9–11 min', note: SHARP_FROZEN },
		{ food: 'Frozen corn on the cob', icon: '🌽', category: 'frozen', amount: '4 pieces', setting: '100% power', time: '7–8 min', note: SHARP_FROZEN },
		{ food: 'Frozen peas', icon: '🫛', category: 'frozen', amount: '500 g', setting: '100% power', time: '9–10 min', note: SHARP_FROZEN },
		{ food: 'Frozen spinach', icon: '🥬', category: 'frozen', amount: '250 g', setting: '100% power', time: '5–6 min', note: SHARP_FROZEN },
		{ food: 'Frozen mixed vegetables', icon: '🥕', category: 'frozen', amount: '500 g', setting: '100% power', time: '9–11 min', note: SHARP_FROZEN },
		{ food: 'White rice (washed)', icon: '🍚', category: 'grains', amount: '1 cup + 2 cups hot water', setting: '100% power, uncovered', time: '19 min', note: 'Stir halfway. Stand 2 minutes, then drain.' },
		{ food: 'White rice (washed)', icon: '🍚', category: 'grains', amount: '2 cups + 4 cups hot water', setting: '100% power, uncovered', time: '22 min', note: 'Stir halfway. Stand 2 minutes, then drain.' },
		{ food: 'Pasta', icon: '🍝', category: 'grains', amount: '1 cup + 2 cups hot water', setting: '100% power, uncovered', time: '15 min', note: 'Stir halfway. Stand 2 minutes, then drain.' },
		{ food: 'Pasta', icon: '🍝', category: 'grains', amount: '2 cups + 4 cups hot water', setting: '100% power, uncovered', time: '18 min', note: 'Stir halfway. Stand 2 minutes, then drain.' },
		{ food: 'Quick oats (porridge)', icon: '🥣', category: 'grains', amount: '1 cup + 1½ cups milk', setting: '100% power, uncovered', time: '5 min', note: 'Stir halfway.' },
		{ food: 'Scrambled eggs', icon: '🥚', category: 'eggs', amount: '1 egg, 1 tsp butter, 1 tbsp milk', setting: '80% (medium high)', time: '1½ min', note: 'Beat together; stir halfway.' },
		{ food: 'Scrambled eggs', icon: '🥚', category: 'eggs', amount: '2 eggs, 2 tsp butter, 1 tbsp milk', setting: '80% (medium high)', time: '2½ min', note: 'Beat together; stir halfway.' },
		{ food: 'Scrambled eggs', icon: '🥚', category: 'eggs', amount: '3 eggs, 1 tbsp butter, 2 tbsp milk', setting: '80% (medium high)', time: '3½ min', note: 'Beat together; stir halfway.' },
		{ food: 'Scrambled eggs', icon: '🥚', category: 'eggs', amount: '4 eggs, 1 tbsp butter, ¼ cup milk', setting: '80% (medium high)', time: '5 min', note: 'Beat together; stir halfway.' }
	]),

	// ---- Stove: USDA ----
	...rows('stove', 'usdaChicken', [
		{ food: 'Whole chicken, simmered', icon: '🍗', category: 'poultry', amount: '1.4–1.8 kg (3–4 lb)', setting: 'simmer', time: '60–75 min', safeTempKey: 'poultry' },
		{ food: 'Chicken breast, bone-in, simmered', icon: '🍗', category: 'poultry', amount: '170–225 g each (6–8 oz)', setting: 'simmer', time: '35–45 min', safeTempKey: 'poultry' },
		{ food: 'Chicken breast, boneless, simmered', icon: '🍗', category: 'poultry', amount: '115 g each (4 oz)', setting: 'simmer', time: '25–30 min', safeTempKey: 'poultry' },
		{ food: 'Chicken legs or thighs, simmered', icon: '🍗', category: 'poultry', amount: '115–225 g each (4–8 oz)', setting: 'simmer', time: '40–50 min', safeTempKey: 'poultry' },
		{ food: 'Chicken drumsticks, simmered', icon: '🍗', category: 'poultry', amount: '115 g each (4 oz)', setting: 'simmer', time: '40–50 min', safeTempKey: 'poultry' }
	]),
	...rows('stove', 'usdaBeef', [
		{ food: 'Beef burger patties, fried', icon: '🍔', category: 'red-meat', amount: '115 g each (4 oz)', setting: 'frying pan', time: '3–5 min per side', safeTempKey: 'mince' },
		{ food: 'Beef stew or cross-cuts, simmered', icon: '🥩', category: 'red-meat', amount: '2.5–4 cm thick (1–1½ in)', setting: 'covered with liquid; simmer', time: '2–3 hours', safeTempKey: 'red-meat' }
	]),
	...rows('stove', 'usdaPork', [
		{ food: 'Pork loin chops or cutlets', icon: '🥓', category: 'pork', amount: '6 mm or 2 cm thick (¼ or ¾ in)', setting: 'frying pan', time: '3–4 or 7–8 min in all', safeTempKey: 'pork' },
		{ food: 'Pork tenderloin medallions', icon: '🥓', category: 'pork', amount: '6–13 mm thick (¼–½ in)', setting: 'frying pan', time: '4–8 min in all', safeTempKey: 'pork' },
		{ food: 'Pork mince patties', icon: '🍔', category: 'pork', amount: '13 mm thick (½ in)', setting: 'frying pan', time: '8–10 min in all', safeTempKey: 'mince' },
		{ food: 'Pork loin chops, braised', icon: '🥓', category: 'pork', amount: '6 mm–2 cm thick (¼–¾ in)', setting: 'covered, simmered in liquid', time: '6–8 min in all', safeTempKey: 'pork' },
		{ food: 'Pork shoulder, boneless, braised', icon: '🥓', category: 'pork', amount: '1.4–2.7 kg (3–6 lb)', setting: 'covered, simmered in liquid', time: '2–2½ hours', safeTempKey: 'pork' },
		{ food: 'Pork stew cubes', icon: '🥓', category: 'pork', amount: '2.5 cm cubes (1 in)', setting: 'covered, simmered in liquid', time: '45–60 min, or until tender', safeTempKey: 'pork' }
	]),
	...rows('stove', 'usdaLamb', [
		{ food: 'Lamb stew pieces', icon: '🍖', category: 'red-meat', amount: '2.5–4 cm thick (1–1½ in)', setting: 'covered with liquid; simmer', time: '1½–2 hours', safeTempKey: 'red-meat' },
		{ food: 'Lamb shanks', icon: '🍖', category: 'red-meat', amount: '340–450 g each (¾–1 lb)', setting: 'covered with liquid; simmer', time: '1½–2 hours', safeTempKey: 'red-meat' }
	]),

	// ---- Grill or barbecue: USDA ----
	...rows('grill', 'usdaChicken', [
		{ food: 'Whole chicken', icon: '🍗', category: 'poultry', amount: '1.4–1.8 kg (3–4 lb)', setting: 'indirect heat, over a drip pan', time: '60–75 min', note: UNSTUFFED, safeTempKey: 'poultry' },
		{ food: 'Chicken breast, bone-in', icon: '🍗', category: 'poultry', amount: '170–225 g each (6–8 oz)', setting: 'grill', time: '10–15 min per side', safeTempKey: 'poultry' },
		{ food: 'Chicken breast, boneless', icon: '🍗', category: 'poultry', amount: '115 g each (4 oz)', setting: 'grill', time: '6–8 min per side', safeTempKey: 'poultry' },
		{ food: 'Chicken legs or thighs', icon: '🍗', category: 'poultry', amount: '115–225 g each (4–8 oz)', setting: 'grill', time: '10–15 min per side', safeTempKey: 'poultry' },
		{ food: 'Chicken drumsticks', icon: '🍗', category: 'poultry', amount: '115 g each (4 oz)', setting: 'grill', time: '8–12 min per side', safeTempKey: 'poultry' },
		{ food: 'Chicken wings', icon: '🍗', category: 'poultry', amount: '55–85 g each (2–3 oz)', setting: 'grill', time: '8–12 min per side', safeTempKey: 'poultry' }
	]),
	...rows('grill', 'usdaBeef', [
		{ food: 'Beef steaks', icon: '🥩', category: 'red-meat', amount: '2 cm thick (¾ in)', setting: 'grill', time: '4–5 min per side', safeTempKey: 'red-meat' },
		{ food: 'Beef burger patties', icon: '🍔', category: 'red-meat', amount: '115 g each (4 oz)', setting: 'grill', time: '3–5 min per side', safeTempKey: 'mince' }
	]),
	...rows('grill', 'usdaPork', [
		{ food: 'Pork loin chops', icon: '🥓', category: 'pork', amount: '2 cm or 4 cm thick (¾ or 1½ in)', setting: 'medium direct heat; turn once', time: '8–9 or 12–16 min in all', safeTempKey: 'pork' },
		{ food: 'Pork kebabs', icon: '🍢', category: 'pork', amount: '2.5 cm cubes (1 in)', setting: 'medium direct heat; turn once', time: '10–15 min in all', safeTempKey: 'pork' },
		{ food: 'Pork tenderloin', icon: '🥓', category: 'pork', amount: '225–680 g (½–1½ lb)', setting: 'medium direct heat; turn once', time: '20 min in all', safeTempKey: 'pork' },
		{ food: 'Pork ribs', icon: '🥓', category: 'pork', amount: '0.9–1.8 kg (2–4 lb)', setting: 'indirect heat', time: '1½–2 hours', safeTempKey: 'pork' },
		{ food: 'Pork mince patties', icon: '🍔', category: 'pork', amount: '13 mm thick (½ in)', setting: 'direct heat', time: '8–10 min in all', safeTempKey: 'mince' }
	]),
	...rows('grill', 'usdaLamb', [
		{ food: 'Lamb chops (rib or loin)', icon: '🍖', category: 'red-meat', amount: '2.5–4 cm thick (1–1½ in)', setting: 'grill', time: '7–11 min', safeTempKey: 'red-meat' },
		{ food: 'Lamb kebabs', icon: '🍢', category: 'red-meat', amount: '2.5–4 cm cubes (1–1½ in)', setting: 'grill', time: '8–12 min', safeTempKey: 'red-meat' },
		{ food: 'Lamb leg steaks', icon: '🍖', category: 'red-meat', amount: '2 cm thick (¾ in)', setting: 'grill, 10 cm from the heat', time: '14–18 min', safeTempKey: 'red-meat' }
	]),

	// ---- Small appliances: Breville ----
	...rows('toastie', 'brevilleToastie', [
		{ food: 'Toasted sandwich (toastie)', icon: '🥪', category: 'bread', setting: 'lid closed and locked', time: 'about 6 min', note: 'Depends on the bread and the filling.' }
	]),
	...rows('toaster', 'brevilleToaster', [
		{ food: 'Bread (first time with a new toaster)', icon: '🍞', category: 'bread', setting: 'browning 2–3 (of 1 lightest to 6 darkest)', time: 'one cycle', note: 'Fruit bread and light white bread need a lower setting; heavy rye bread a darker one.' },
		{ food: 'Frozen bread', icon: '🍞', category: 'frozen', setting: 'your usual browning, then press FROZEN', time: 'one longer cycle (set by the toaster)' }
	]),
	...rows('kettle', 'brevilleKettle', [
		{ food: 'Green tea', icon: '🍵', category: 'grains', setting: '80°C (ideal 75–85°C)', time: 'heat to temperature', note: 'Boiling water can scald green, white and oolong tea and make it bitter.' },
		{ food: 'White tea', icon: '🍵', category: 'grains', setting: '85°C (ideal 80–90°C)', time: 'heat to temperature' },
		{ food: 'Oolong tea', icon: '🍵', category: 'grains', setting: '90°C (ideal 85–95°C)', time: 'heat to temperature' },
		{ food: 'Coffee (instant or plunger)', icon: '☕', category: 'grains', setting: '95°C (ideal 90–100°C)', time: 'heat to temperature' },
		{ food: 'Black tea, herbal tea, tea bags', icon: '🫖', category: 'grains', setting: '100°C (boil)', time: 'boil' }
	])
]);

/** Cooking times matching the words typed (all of them, any order), for one appliance and category if picked. */
export function searchCookTimes(query: string, appliance?: Appliance | '', category?: CookCategory | ''): CookTime[] {
	const words = query.toLowerCase().split(/\s+/).filter(Boolean);
	return COOK_TIMES.filter(
		(t) =>
			(!appliance || t.appliance === appliance) &&
			(!category || t.category === category) &&
			words.every((w) => `${t.food} ${t.amount ?? ''} ${t.note ?? ''}`.toLowerCase().includes(w))
	);
}

export const cookSourceOf = (t: CookTime): Source => COOK_SOURCES[t.source];

/**
 * Batch Q-1: one combined line where two or more sources list the same food for the same
 * appliance: "Makers say 12 to 22 min at 180 to 200°C". It is only the lowest and highest of
 * what the sources print, never a made-up middle. If any of the rows can't be read as plain
 * minutes and °C, there is no combined line (each row still shows on its own).
 */
export interface CookRange {
	sources: number;
	text: string;
}

const minutesOf = (time: string): [number, number] | null => {
	const m = /^(\d+)(?:\s*[–-]\s*(\d+))?\s*min\b/.exec(time.trim());
	return m ? [Number(m[1]), Number(m[2] ?? m[1])] : null;
};
const celsiusOf = (setting: string): [number, number] | null => {
	const all = [...setting.matchAll(/(\d+)\s*°C/g)].map((m) => Number(m[1]));
	return all.length ? [Math.min(...all), Math.max(...all)] : null;
};
export const cookRangeKey = (t: Pick<CookTime, 'appliance' | 'food'>) => `${t.appliance}|${t.food.trim().toLowerCase()}`;

export function cookRanges(rows: readonly CookTime[]): Map<string, CookRange> {
	const groups = new Map<string, CookTime[]>();
	for (const t of rows) groups.set(cookRangeKey(t), [...(groups.get(cookRangeKey(t)) ?? []), t]);
	const out = new Map<string, CookRange>();
	for (const [key, list] of groups) {
		const sources = new Set(list.map((t) => t.source)).size;
		if (sources < 2) continue;
		const mins = list.map((t) => minutesOf(t.time));
		const temps = list.map((t) => celsiusOf(t.setting));
		if (mins.some((m) => !m) || temps.some((c) => !c)) continue;
		const lo = Math.min(...mins.map((m) => m![0]));
		const hi = Math.max(...mins.map((m) => m![1]));
		const cLo = Math.min(...temps.map((c) => c![0]));
		const cHi = Math.max(...temps.map((c) => c![1]));
		const span = (a: number, b: number, unit: string) => (a === b ? `${a}${unit}` : `${a} to ${b}${unit}`);
		out.set(key, { sources, text: `Makers say ${span(lo, hi, ' min')} at ${span(cLo, cHi, '°C')}` });
	}
	return out;
}
