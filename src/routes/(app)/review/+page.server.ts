import { redirect } from '@sveltejs/kit';
import type { Actions, PageServerLoad } from './$types';
import * as review from '#lib/server/review.ts';
import { remove } from '#lib/server/tasks.ts';
import { formAction, formId } from '#lib/server/form-action.ts';

export const load: PageServerLoad = async ({ locals }) => {
	if (!locals.user) redirect(303, '/login');
	return review.loadWeeklyReview(locals.supabase);
};

export const actions: Actions = {
	balance: formAction((db, f) => {
		const ratings: Record<string, unknown> = {};
		for (const [k, v] of f.entries()) if (k.startsWith('r_')) ratings[k.slice(2)] = v;
		return review.saveBalance(db, String(f.get('week') ?? ''), ratings);
	}),
	finish: formAction((db, f) => review.finishWeek(db, String(f.get('week') ?? ''), { weight_kg: f.get('weight_kg'), note: f.get('note') })),
	dismiss: formAction((db, f) => review.dismissSuggestion(db, f.get('kind'), f.get('key'))),
	makeHabit: formAction((db, f) => review.habitFromPattern(db, f.get('title'))),
	// Duplicates: delete the extra one (the usual delete, so it can be undone from the Dump).
	removeDuplicate: formAction((db, f) => remove(db, formId(f)))
};
