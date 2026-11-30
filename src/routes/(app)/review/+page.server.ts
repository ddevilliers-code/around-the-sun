import { fail, redirect, type RequestEvent } from '@sveltejs/kit';
import type { Actions, PageServerLoad } from './$types';
import * as review from '#lib/server/review.ts';
import { remove } from '#lib/server/tasks.ts';

export const load: PageServerLoad = async ({ locals }) => {
	if (!locals.user) redirect(303, '/login');
	return review.loadWeeklyReview(locals.supabase);
};

type Work = (db: App.Locals['supabase'], f: FormData) => Promise<{ ok: boolean; message: string }>;
async function run(e: RequestEvent, work: Work) {
	if (!e.locals.user) redirect(303, '/login');
	const r = await work(e.locals.supabase, await e.request.formData());
	return r.ok ? { message: r.message } : fail(400, { message: r.message });
}

export const actions: Actions = {
	balance: (e) =>
		run(e, (db, f) => {
			const ratings: Record<string, unknown> = {};
			for (const [k, v] of f.entries()) if (k.startsWith('r_')) ratings[k.slice(2)] = v;
			return review.saveBalance(db, String(f.get('week') ?? ''), ratings);
		}),
	finish: (e) => run(e, (db, f) => review.finishWeek(db, String(f.get('week') ?? ''), { weight_kg: f.get('weight_kg'), note: f.get('note') })),
	dismiss: (e) => run(e, (db, f) => review.dismissSuggestion(db, f.get('kind'), f.get('key'))),
	makeHabit: (e) => run(e, (db, f) => review.habitFromPattern(db, f.get('title'))),
	// Duplicates: delete the extra one (the usual delete, so it can be undone from the Dump).
	removeDuplicate: (e) => run(e, (db, f) => remove(db, String(f.get('id') ?? '')))
};
