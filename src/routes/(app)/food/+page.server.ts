// The Food section (batch H-0): meals, shopping list, pantry and recipes.
import { fail, redirect } from '@sveltejs/kit';
import type { Actions, PageServerLoad } from './$types';
import * as food from '#lib/server/food.ts';
import { readRecipe } from '#lib/server/ai/recipe-reader.ts';
import { budget } from '#lib/server/ai/claude.ts';
import { loadTracker } from '#lib/server/load.ts';
import { todayFor } from '#lib/server/tasks.ts';
import { formAction } from '#lib/server/form-action.ts';

export const load: PageServerLoad = async ({ locals }) => {
	if (!locals.user) redirect(303, '/login');
	const db = locals.supabase;
	const track = loadTracker();
	const today = await todayFor(db);
	const [data, b] = await Promise.all([food.loadFood(db, today, track), budget(db)]);
	return { today, ...data, ai: { on: b.capUsd > 0 && b.readable, percent: b.percent }, couldNotLoad: track.list };
};

export const actions: Actions = {
	saveMeal: formAction(food.saveMeal),
	clearMeal: formAction(food.clearMeal),
	addShopping: formAction(food.addShopping),
	setBought: formAction(food.setBought),
	clearBought: formAction((db) => food.clearBought(db)),
	removeShopping: formAction(food.removeShopping),
	addPantry: formAction(food.addPantry),
	setPantryLevel: formAction(food.setPantryLevel),
	removePantry: formAction(food.removePantry),
	recipeToList: formAction(food.recipeToList),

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
