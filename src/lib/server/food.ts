// Food on the server (batch H-0): meals, pantry, shopping list and recipes. Every read
// and write goes through the signed-in person's own Supabase client, so row-level
// security keeps each person to their own rows (0021_food_workouts.sql). The database
// also refuses doubles on the shopping list and nutrition without a source.
import type { SupabaseClient } from '@supabase/supabase-js';
import { WATER_GOAL_DEFAULT, clampGlasses, isAisle, isMealSlot, isPantryLevel, missingIngredients, needsBuying, parseTags, planDays, type Aisle } from '../food.ts';
import { addDays } from '../recurrence.ts';
import { UUID, isIsoDate } from '../checks.ts';
import { no, ok, type Result } from './result.ts';
import { todayFor } from './tasks.ts';
import { formId, formText } from './form-action.ts';
import type { Tracker } from './load.ts';


export interface Meal {
	id: string;
	day: string;
	slot: string;
	score: number;
	note: string;
}
export interface PantryItem {
	id: string;
	name: string;
	aisle: Aisle;
	level: string;
}
export interface ShoppingItem {
	id: string;
	name: string;
	amount: string;
	aisle: Aisle;
	pantry_item_id: string | null;
	bought_at: string | null;
}
export interface RecipeSummary {
	id: string;
	title: string;
	minutes: number | null;
	tags: string[];
	ingredients: string[];
}

// ---- loading the Food screen --------------------------------------------------------

export async function loadFood(db: SupabaseClient, today: string, track: Tracker) {
	const [meals, pantry, shopping, recipes, profile] = await Promise.all([
		db.from('meals').select('id, day, slot, score, note').gte('day', addDays(today, -6)).lte('day', today).order('day'),
		db.from('pantry_items').select('id, name, aisle, level').order('name'),
		db.from('shopping_items').select('id, name, amount, aisle, pantry_item_id, bought_at').order('created_at'),
		db.from('recipes').select('id, title, minutes, tags, recipe_ingredients(name)').order('title'),
		db.from('profiles').select('food_dislikes').maybeSingle()
	]);
	type RecipeRow = Omit<RecipeSummary, 'ingredients'> & { recipe_ingredients: { name: string }[] };
	return {
		meals: track.rows(meals, 'meals') as Meal[],
		pantry: track.rows(pantry, 'pantry') as PantryItem[],
		shopping: track.rows(shopping, 'shopping list') as ShoppingItem[],
		recipes: (track.rows(recipes, 'recipes') as unknown as RecipeRow[]).map(({ recipe_ingredients, ...r }) => ({
			...r,
			ingredients: (recipe_ingredients ?? []).map((i) => i.name)
		})) as RecipeSummary[],
		dislikes: (profile.data?.food_dislikes as string | undefined) ?? ''
	};
}

// ---- meals ------------------------------------------------------------------------

/** Logs (or changes) one meal: a day, a slot and a 0-100 score, with an optional note. */
export async function saveMeal(db: SupabaseClient, f: FormData): Promise<Result> {
	const today = await todayFor(db);
	const day = formText(f, 'day', 10) || today;
	const slot = formText(f, 'slot', 10);
	const score = Number(f.get('score'));
	const note = formText(f, 'note', 200);
	if (!isIsoDate(day) || day > today) return no('Pick today or an earlier day.');
	if (!isMealSlot(slot)) return no('Pick breakfast, lunch or dinner.');
	if (!Number.isInteger(score) || score < 0 || score > 100) return no('Slide the healthy line between 0 and 100.');

	// Already logged? Change it. Otherwise add it.
	const changed = await db.from('meals').update({ score, note }).eq('day', day).eq('slot', slot).select('id');
	if (changed.error) return no('Could not save that meal. Try again.');
	if (!(changed.data ?? []).length) {
		const { error } = await db.from('meals').insert({ day, slot, score, note });
		if (error) return no('Could not save that meal. Try again.');
	}
	return ok('Meal saved.');
}

export async function clearMeal(db: SupabaseClient, f: FormData): Promise<Result> {
	const { error } = await db.from('meals').delete().eq('day', formText(f, 'day', 10)).eq('slot', formText(f, 'slot', 10));
	return error ? no('Could not clear that meal.') : ok('Meal cleared.');
}

// ---- water (batch L-1) --------------------------------------------------------------

export interface Water {
	glasses: number;
	goal: number;
}

/** Today's glasses and your own goal. */
export async function loadWater(db: SupabaseClient, day: string): Promise<Water> {
	const [w, p] = await Promise.all([
		db.from('water_days').select('glasses').eq('day', day).maybeSingle(),
		db.from('profiles').select('water_goal').maybeSingle()
	]);
	return { glasses: Number(w.data?.glasses ?? 0), goal: Number(p.data?.water_goal ?? WATER_GOAL_DEFAULT) };
}

/** One glass more (step 1) or one less (step -1), for today only. */
export async function changeWater(db: SupabaseClient, f: FormData): Promise<Result> {
	const step = Number(f.get('step'));
	if (step !== 1 && step !== -1) return no('Add or take away one glass.');
	const day = await todayFor(db);
	const now = await db.from('water_days').select('glasses').eq('day', day).maybeSingle();
	if (now.error) return no('Could not save that. Try again.');
	const glasses = clampGlasses(Number(now.data?.glasses ?? 0) + step);
	const { error } = now.data
		? await db.from('water_days').update({ glasses, updated_at: new Date().toISOString() }).eq('day', day)
		: await db.from('water_days').insert({ day, glasses });
	return error ? no('Could not save that. Try again.') : ok(`Water: ${glasses} glass${glasses === 1 ? '' : 'es'}.`);
}

// ---- shopping list ------------------------------------------------------------------

export async function addShopping(db: SupabaseClient, f: FormData): Promise<Result> {
	const name = formText(f, 'name', 80);
	const aisle = formText(f, 'aisle', 20) || 'other';
	if (!name) return no('Type what to buy.');
	if (!isAisle(aisle)) return no('Pick an aisle.');
	const { error } = await db.from('shopping_items').insert({ name, amount: formText(f, 'amount', 40), aisle });
	if (error?.code === '23505') return no(`${name} is already on the list.`);
	return error ? no('Could not add that. Try again.') : ok(`${name} added.`);
}

/** Ticks an item as bought (or not). Buying a pantry item sets the pantry back to plenty. */
export async function setBought(db: SupabaseClient, f: FormData): Promise<Result> {
	const bought = f.get('bought') === 'true';
	const { data, error } = await db
		.from('shopping_items')
		.update({ bought_at: bought ? new Date().toISOString() : null })
		.eq('id', formId(f))
		.select('pantry_item_id');
	if (error?.code === '23505') return no('That one is on the list again already.');
	if (error || !data?.length) return no('Could not tick that.');
	const pantryId = data[0].pantry_item_id as string | null;
	if (bought && pantryId) {
		await db.from('pantry_items').update({ level: 'plenty', updated_at: new Date().toISOString() }).eq('id', pantryId);
	}
	return ok('');
}

export async function clearBought(db: SupabaseClient): Promise<Result> {
	const { error } = await db.from('shopping_items').delete().not('bought_at', 'is', null);
	return error ? no('Could not clear the bought items.') : ok('Bought items cleared.');
}

export async function removeShopping(db: SupabaseClient, f: FormData): Promise<Result> {
	const { error } = await db.from('shopping_items').delete().eq('id', formId(f));
	return error ? no('Could not remove that.') : ok('');
}

// ---- pantry -----------------------------------------------------------------------

/** Puts a pantry item on the shopping list, once. Already there (or the same name is): fine. */
async function putOnList(db: SupabaseClient, item: { id: string; name: string; aisle: string }) {
	const { error } = await db.from('shopping_items').insert({ name: item.name, aisle: item.aisle, pantry_item_id: item.id });
	return !error || error.code === '23505';
}

export async function addPantry(db: SupabaseClient, f: FormData): Promise<Result> {
	const name = formText(f, 'name', 80);
	const aisle = formText(f, 'aisle', 20) || 'other';
	const level = formText(f, 'level', 10) || 'plenty';
	if (!name) return no('Type the pantry item.');
	if (!isAisle(aisle)) return no('Pick an aisle.');
	if (!isPantryLevel(level)) return no('Pick plenty, low or out.');
	const { data, error } = await db.from('pantry_items').insert({ name, aisle, level }).select('id').single();
	if (error?.code === '23505') return no(`${name} is already in your pantry.`);
	if (error || !data) return no('Could not add that. Try again.');
	if (needsBuying(level)) await putOnList(db, { id: data.id, name, aisle });
	return ok(`${name} added to the pantry.`);
}

/** Plenty / low / out. Low and out go onto the shopping list; back to plenty takes it off. */
export async function setPantryLevel(db: SupabaseClient, f: FormData): Promise<Result> {
	const level = formText(f, 'level', 10);
	if (!isPantryLevel(level)) return no('Pick plenty, low or out.');
	const { data, error } = await db
		.from('pantry_items')
		.update({ level, updated_at: new Date().toISOString() })
		.eq('id', formId(f))
		.select('id, name, aisle');
	if (error || !data?.length) return no('Could not change that.');
	const item = data[0] as { id: string; name: string; aisle: string };
	if (needsBuying(level)) {
		if (!(await putOnList(db, item))) return no('Saved, but it could not be added to the shopping list.');
		return ok(`${item.name} is on the shopping list.`);
	}
	await db.from('shopping_items').delete().eq('pantry_item_id', item.id).is('bought_at', null);
	return ok('');
}

export async function removePantry(db: SupabaseClient, f: FormData): Promise<Result> {
	const { error } = await db.from('pantry_items').delete().eq('id', formId(f));
	return error ? no('Could not remove that.') : ok('Removed from the pantry.');
}

// ---- recipes ----------------------------------------------------------------------

export interface RecipeFields {
	title: string;
	serves: number | null;
	minutes: number | null;
	steps: string;
	tags: string[];
	source: string;
	serving_g: number | null;
	kcal: number | null;
	protein_g: number | null;
	carbs_g: number | null;
	fat_g: number | null;
	nutrition_source: string | null;
	nutrition_date: string | null;
	nutrition_estimate: boolean;
}
export interface IngredientInput {
	name: string;
	amount: string;
	aisle: Aisle;
}
export interface Recipe extends RecipeFields {
	id: string;
	ingredients: (IngredientInput & { id: string })[];
}

const RECIPE_COLUMNS =
	'id, title, serves, minutes, steps, tags, source, serving_g, kcal, protein_g, carbs_g, fat_g, nutrition_source, nutrition_date, nutrition_estimate';

/** A whole number in range, or null when blank. `undefined` = not a valid number. */
function wholeOrBlank(raw: FormDataEntryValue | null, min: number, max: number): number | null | undefined {
	const s = String(raw ?? '').trim();
	if (!s) return null;
	const n = Number(s);
	return Number.isInteger(n) && n >= min && n <= max ? n : undefined;
}
function decimalOrBlank(raw: FormDataEntryValue | null, max: number): number | null | undefined {
	const s = String(raw ?? '').trim();
	if (!s) return null;
	const n = Number(s);
	return /^\d{1,4}(\.\d)?$/.test(s) && n <= max ? n : undefined;
}

/** Reads a recipe form (title, numbers, steps, tags, source, nutrition and name[]/amount[]/aisle[] rows). */
export function readRecipeForm(f: FormData): { fields: RecipeFields; ingredients: IngredientInput[] } | { problem: string } {
	const title = formText(f, 'title', 120);
	if (!title) return { problem: 'Give the recipe a title.' };
	const serves = wholeOrBlank(f.get('serves'), 1, 50);
	const minutes = wholeOrBlank(f.get('minutes'), 1, 1440);
	if (serves === undefined) return { problem: 'Serves should be a number from 1 to 50.' };
	if (minutes === undefined) return { problem: 'Time needed should be minutes, like 25.' };

	const serving_g = wholeOrBlank(f.get('serving_g'), 1, 5000);
	const kcal = wholeOrBlank(f.get('kcal'), 0, 5000);
	const protein_g = decimalOrBlank(f.get('protein_g'), 1000);
	const carbs_g = decimalOrBlank(f.get('carbs_g'), 1000);
	const fat_g = decimalOrBlank(f.get('fat_g'), 1000);
	if ([serving_g, kcal, protein_g, carbs_g, fat_g].includes(undefined)) return { problem: 'Nutrition figures should be plain numbers (one decimal at most).' };
	const anyNutrition = [serving_g, kcal, protein_g, carbs_g, fat_g].some((v) => v !== null);
	const nutrition_source = formText(f, 'nutrition_source', 300);
	const nutrition_date = formText(f, 'nutrition_date', 10);
	// CLAUDE.md §8: figures show where they came from and when.
	if (anyNutrition && (!nutrition_source || !isIsoDate(nutrition_date))) return { problem: 'Nutrition needs a source (where the figures came from) and a date.' };

	const names = f.getAll('ing_name').map(String);
	const amounts = f.getAll('ing_amount').map(String);
	const aisles = f.getAll('ing_aisle').map(String);
	const ingredients: IngredientInput[] = [];
	for (let i = 0; i < names.length; i++) {
		const name = names[i].trim().slice(0, 80);
		if (!name) continue;
		const aisle = aisles[i] ?? 'other';
		ingredients.push({ name, amount: (amounts[i] ?? '').trim().slice(0, 40), aisle: isAisle(aisle) ? aisle : 'other' });
	}
	if (ingredients.length > 60) return { problem: 'A recipe can have up to 60 ingredients.' };

	return {
		fields: {
			title,
			serves,
			minutes,
			steps: String(f.get('steps') ?? '').trim().slice(0, 6000),
			tags: parseTags(formText(f, 'tags', 400)),
			source: formText(f, 'source', 300),
			serving_g: serving_g ?? null,
			kcal: kcal ?? null,
			protein_g: protein_g ?? null,
			carbs_g: carbs_g ?? null,
			fat_g: fat_g ?? null,
			nutrition_source: anyNutrition ? nutrition_source : null,
			nutrition_date: anyNutrition ? nutrition_date : null,
			nutrition_estimate: anyNutrition && f.get('nutrition_estimate') === 'on'
		},
		ingredients
	};
}

async function replaceIngredients(db: SupabaseClient, recipeId: string, ingredients: IngredientInput[]): Promise<boolean> {
	const del = await db.from('recipe_ingredients').delete().eq('recipe_id', recipeId);
	if (del.error) return false;
	if (!ingredients.length) return true;
	const ins = await db.from('recipe_ingredients').insert(ingredients.map((g, position) => ({ ...g, recipe_id: recipeId, position })));
	return !ins.error;
}

export async function createRecipe(db: SupabaseClient, f: FormData): Promise<Result> {
	const r = readRecipeForm(f);
	if ('problem' in r) return no(r.problem);
	const { data, error } = await db.from('recipes').insert(r.fields).select('id').single();
	if (error || !data) return no('Could not save the recipe. Try again.');
	if (!(await replaceIngredients(db, data.id, r.ingredients))) return no('The recipe was saved, but not its ingredients. Open it and add them again.');
	return { ok: true, message: `${r.fields.title} saved.`, id: data.id };
}

export async function updateRecipe(db: SupabaseClient, f: FormData): Promise<Result> {
	const r = readRecipeForm(f);
	if ('problem' in r) return no(r.problem);
	const { data, error } = await db
		.from('recipes')
		.update({ ...r.fields, updated_at: new Date().toISOString() })
		.eq('id', formId(f))
		.select('id');
	if (error || !data?.length) return no('Could not save the recipe. Try again.');
	if (!(await replaceIngredients(db, formId(f), r.ingredients))) return no('Saved, but the ingredients could not be updated. Try again.');
	return ok('Recipe saved.');
}

export async function deleteRecipe(db: SupabaseClient, f: FormData): Promise<Result> {
	const { data, error } = await db.from('recipes').delete().eq('id', formId(f)).select('id');
	return error || !data?.length ? no('Could not delete that recipe.') : ok('Recipe deleted.');
}

export async function loadRecipe(db: SupabaseClient, recipeId: string) {
	if (!UUID.test(recipeId)) return { error: false as const, recipe: null };
	const [r, ings] = await Promise.all([
		db.from('recipes').select(RECIPE_COLUMNS).eq('id', recipeId).maybeSingle(),
		db.from('recipe_ingredients').select('id, name, amount, aisle').eq('recipe_id', recipeId).order('position')
	]);
	if (r.error || ings.error) return { error: true as const, recipe: null };
	if (!r.data) return { error: false as const, recipe: null };
	const num = (v: unknown) => (v === null || v === undefined ? null : Number(v));
	const d = r.data as Record<string, unknown>;
	return {
		error: false as const,
		recipe: {
			...(d as unknown as RecipeFields & { id: string }),
			protein_g: num(d.protein_g),
			carbs_g: num(d.carbs_g),
			fat_g: num(d.fat_g),
			ingredients: (ings.data ?? []) as Recipe['ingredients']
		} as Recipe
	};
}

// ---- meal plan (batch L-1) -------------------------------------------------------------

export interface PlannedMeal {
	day: string;
	slot: string;
	recipe_id: string;
}

export async function loadMealPlan(db: SupabaseClient, today: string, track: Tracker): Promise<PlannedMeal[]> {
	const days = planDays(today, addDays);
	const r = await db.from('meal_plan').select('day, slot, recipe_id').gte('day', days[0]).lte('day', days.at(-1)!);
	return track.rows(r, 'meal plan') as PlannedMeal[];
}

/** Saves the whole 7-day plan from one form: plan_<day>_<slot> = a recipe id, or blank. */
export async function saveMealPlan(db: SupabaseClient, f: FormData): Promise<Result> {
	const today = await todayFor(db);
	const days = planDays(today, addDays);
	const rows: PlannedMeal[] = [];
	for (const day of days)
		for (const slot of ['breakfast', 'lunch', 'dinner']) {
			const v = String(f.get(`plan_${day}_${slot}`) ?? '');
			if (!v) continue;
			if (!UUID.test(v) || !isMealSlot(slot)) return no('Pick recipes from the lists.');
			rows.push({ day, slot, recipe_id: v });
		}
	const del = await db.from('meal_plan').delete().gte('day', days[0]).lte('day', days.at(-1)!);
	if (del.error) return no('Could not save the plan. Try again.');
	if (rows.length) {
		const ins = await db.from('meal_plan').insert(rows);
		if (ins.error) return no('Could not save the plan. Try again.');
	}
	return ok(rows.length ? `Meal plan saved: ${rows.length} meal${rows.length === 1 ? '' : 's'} planned.` : 'Meal plan cleared.');
}

/** The planned recipes' ingredients onto the shopping list, only what you don't already have. */
export async function planToList(db: SupabaseClient): Promise<Result> {
	const today = await todayFor(db);
	const days = planDays(today, addDays);
	const plan = await db.from('meal_plan').select('recipe_id').gte('day', days[0]).lte('day', days.at(-1)!);
	if (plan.error) return no('Could not load the plan. Try again.');
	const ids = [...new Set((plan.data ?? []).map((p) => String(p.recipe_id)))];
	if (!ids.length) return no('Plan some meals first.');
	const [ings, open, pantry] = await Promise.all([
		db.from('recipe_ingredients').select('name, amount, aisle').in('recipe_id', ids).order('position'),
		db.from('shopping_items').select('name').is('bought_at', null),
		db.from('pantry_items').select('name, level')
	]);
	if (ings.error || open.error || pantry.error) return no('Could not load that. Try again.');
	const all = (ings.data ?? []) as IngredientInput[];
	const fresh = missingIngredients(all, (open.data ?? []).map((i) => String(i.name)), (pantry.data ?? []) as { name: string; level: string }[]);
	if (fresh.length) {
		const { error } = await db.from('shopping_items').insert(fresh);
		if (error) return no('Could not add the ingredients. Try again.');
	}
	return ok(fresh.length ? `Added ${fresh.length} to the shopping list (you already have the rest).` : 'You already have everything for the plan.');
}

/** One tap: a recipe's ingredients onto the shopping list. Anything already on it is skipped. */
export async function recipeToList(db: SupabaseClient, f: FormData): Promise<Result> {
	const recipeId = formId(f);
	const [ings, open] = await Promise.all([
		db.from('recipe_ingredients').select('name, amount, aisle').eq('recipe_id', recipeId).order('position'),
		db.from('shopping_items').select('name').is('bought_at', null)
	]);
	if (ings.error || open.error) return no('Could not load that. Try again.');
	if (!ings.data?.length) return no('This recipe has no ingredients yet.');
	const fresh = missingIngredients(ings.data as IngredientInput[], (open.data ?? []).map((i) => String(i.name)), []);
	if (fresh.length) {
		const { error } = await db.from('shopping_items').insert(fresh);
		if (error) return no('Could not add the ingredients. Try again.');
	}
	const skipped = ings.data.length - fresh.length;
	return ok(`Added ${fresh.length} to the shopping list${skipped ? ` (${skipped} already on it)` : ''}.`);
}
