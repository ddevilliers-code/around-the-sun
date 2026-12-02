// One recipe (batch H-0): read it, change it, put its ingredients on the shopping list.
import { error, fail, redirect } from '@sveltejs/kit';
import type { Actions, PageServerLoad } from './$types';
import * as food from '#lib/server/food.ts';
import { formAction, withPageId } from '#lib/server/form-action.ts';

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

export const actions: Actions = {
	save: formAction(withPageId(food.updateRecipe)),
	toList: formAction(withPageId(food.recipeToList)),
	delete: async (event) => {
		if (!event.locals.user) redirect(303, '/login');
		const f = new FormData();
		f.set('id', event.params.id);
		const r = await food.deleteRecipe(event.locals.supabase, f);
		if (!r.ok) return fail(400, { message: r.message });
		redirect(303, '/food');
	}
};
