// One recipe (batch H-0): read it, change it, put its ingredients on the shopping list.
import { error, fail, redirect } from '@sveltejs/kit';
import type { Actions, PageServerLoad } from './$types';
import * as food from '#lib/server/food.ts';
import { formAction, type Db, type Work } from '#lib/server/form-action.ts';
import type { Result } from '#lib/server/result.ts';

export const load: PageServerLoad = async ({ locals, params }) => {
	if (!locals.user) redirect(303, '/login');
	const [one, profile] = await Promise.all([
		food.loadRecipe(locals.supabase, params.id),
		locals.supabase.from('profiles').select('food_dislikes').maybeSingle()
	]);
	if (one.error) return { recipe: null, dislikes: '', couldNotLoad: ['recipe'] };
	if (!one.recipe) error(404, 'No such recipe.');
	return { recipe: one.recipe, dislikes: (profile.data?.food_dislikes as string | undefined) ?? '', couldNotLoad: [] as string[] };
};

/** The recipe in the address bar is always the one being changed. */
const thisRecipe =
	(work: (db: Db, f: FormData) => Promise<Result>): Work =>
	(db, f, event) => {
		f.set('id', event.params.id ?? '');
		return work(db, f);
	};

export const actions: Actions = {
	save: formAction(thisRecipe(food.updateRecipe)),
	toList: formAction(thisRecipe(food.recipeToList)),
	delete: async (event) => {
		if (!event.locals.user) redirect(303, '/login');
		const f = new FormData();
		f.set('id', event.params.id);
		const r = await food.deleteRecipe(event.locals.supabase, f);
		if (!r.ok) return fail(400, { message: r.message });
		redirect(303, '/food');
	}
};
