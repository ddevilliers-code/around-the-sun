// The Food section (batch H-0): meals, shopping list, pantry and recipes.
import { fail, redirect } from '@sveltejs/kit';
import type { Actions, PageServerLoad } from './$types';
import * as food from '#lib/server/food.ts';
import { readRecipe } from '#lib/server/ai/recipe-reader.ts';
import { budget } from '#lib/server/ai/claude.ts';
import { loadTracker } from '#lib/server/load.ts';
import { todayFor } from '#lib/server/tasks.ts';
import { formAction } from '#lib/server/form-action.ts';
import { FOOD_GROUPS, FOOD_SOURCE, searchFoods, servingKcal } from '#lib/server/food-list.ts';

const FOODS_PER_PAGE = 50;

/** The food list (batch N-0), searched here from the address bar: ?fq=&group=&hp=1&lc=1&letter=&fp= */
function foodListFor(url: URL) {
	const p = url.searchParams;
	const q = (p.get('fq') ?? '').slice(0, 60);
	const group = FOOD_GROUPS.includes(p.get('group') ?? '') ? (p.get('group') as string) : '';
	const letter = /^[A-Za-z]$/.test(p.get('letter') ?? '') ? (p.get('letter') as string).toUpperCase() : '';
	const highProtein = p.get('hp') === '1';
	const lowCal = p.get('lc') === '1';
	const asked = Math.max(1, Math.min(200, Math.floor(Number(p.get('fp')) || 1)));
	const r = searchFoods(q, { group: group || undefined, highProtein, lowCal, letter: letter || undefined }, asked - 1, FOODS_PER_PAGE);
	const page = r.foods.length || asked === 1 ? asked - 1 : 0;
	const foods = page === asked - 1 ? r.foods : searchFoods(q, { group: group || undefined, highProtein, lowCal, letter: letter || undefined }, 0, FOODS_PER_PAGE).foods;
	return { foods: foods.map((f) => ({ ...f, servingKcal: servingKcal(f) })), total: r.total, page, perPage: FOODS_PER_PAGE, groups: FOOD_GROUPS, q, group, highProtein, lowCal, letter, source: FOOD_SOURCE };
}

export const load: PageServerLoad = async ({ locals, url }) => {
	if (!locals.user) redirect(303, '/login');
	const db = locals.supabase;
	const track = loadTracker();
	const today = await todayFor(db);
	const [data, b, water, plan] = await Promise.all([food.loadFood(db, today, track), budget(db), food.loadWater(db, today), food.loadMealPlan(db, today, track)]);
	return { today, ...data, water, plan, foodList: foodListFor(url), ai: { on: b.capUsd > 0 && b.readable, percent: b.percent }, couldNotLoad: track.list };
};

export const actions: Actions = {
	saveMeal: formAction(food.saveMeal),
	clearMeal: formAction(food.clearMeal),
	changeWater: formAction(food.changeWater),
	addShopping: formAction(food.addShopping),
	setBought: formAction(food.setBought),
	clearBought: formAction((db) => food.clearBought(db)),
	removeShopping: formAction(food.removeShopping),
	addPantry: formAction(food.addPantry),
	setPantryLevel: formAction(food.setPantryLevel),
	removePantry: formAction(food.removePantry),
	recipeToList: formAction(food.recipeToList),
	saveMealPlan: formAction(food.saveMealPlan),
	planToList: formAction((db) => food.planToList(db)),

	// "Paste a recipe": the AI fills in a draft. Nothing is saved until you press Save.
	readRecipe: async ({ locals, request }) => {
		if (!locals.user) redirect(303, '/login');
		const r = await readRecipe(locals.supabase, String((await request.formData()).get('text') ?? ''));
		if (!r.ok) return fail(r.blocked ? 403 : 400, { message: r.reason, draft: null });
		return { message: '', draft: r.draft, containedInstructions: r.containedInstructions, costUsd: r.costUsd };
	},
	createRecipe: async ({ locals, request }) => {
		if (!locals.user) redirect(303, '/login');
		const r = await food.createRecipe(locals.supabase, await request.formData());
		if (!r.ok) return fail(400, { message: r.message, draft: null });
		redirect(303, `/food/recipes/${r.id}`);
	}
};
