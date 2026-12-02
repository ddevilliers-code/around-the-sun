import { redirect } from '@sveltejs/kit';
import type { Actions, PageServerLoad } from './$types';
import { GOAL_LEVELS, defaultTargetDate } from '#lib/goals.ts';
import * as goals from '#lib/server/goals.ts';
import { loadCategories } from '#lib/server/task-actions.ts';
import { loadTracker } from '#lib/server/load.ts';
import { formAction, formId } from '#lib/server/form-action.ts';

export const load: PageServerLoad = async ({ locals }) => {
	if (!locals.user) redirect(303, '/login');
	const db = locals.supabase;
	const track = loadTracker();
	const [{ today, goals: all }, categories] = await Promise.all([goals.loadLadder(db, track), loadCategories(db, track)]);

	const open = all.filter((g) => g.status === 'active' || g.status === 'missed');
	return {
		today,
		categories,
		levels: GOAL_LEVELS.map((l) => ({
			...l,
			defaultDate: defaultTargetDate(l.value, today),
			goals: open.filter((g) => g.level === l.value)
		})),
		// Bigger goals a new goal could sit under.
		parents: open.map((g) => ({ id: g.id, title: g.title, level: g.level })),
		achievements: all
			.filter((g) => g.status === 'reached')
			.sort((a, b) => (b.achieved_at ?? '').localeCompare(a.achieved_at ?? '')),
		letGo: all.filter((g) => g.status === 'let-go'),
		couldNotLoad: track.list
	};
};

const fields = (f: FormData) => ({
	title: f.get('title'),
	level: f.get('level'),
	category_id: f.get('category_id'),
	parent_id: f.get('parent_id'),
	target_date: f.get('target_date')
});

export const actions: Actions = {
	add: formAction((db, f) => goals.addGoal(db, fields(f))),
	update: formAction((db, f) => goals.updateGoal(db, formId(f), fields(f))),
	reach: formAction((db, f) => goals.reachGoal(db, formId(f))),
	letGo: formAction((db, f) => goals.letGoGoal(db, formId(f))),
	newDate: formAction((db, f) => goals.newDate(db, formId(f), f.get('target_date'))),
	undo: formAction((db, f) => goals.undoGoal(db, String(f.get('kind') ?? ''), formId(f)))
};
