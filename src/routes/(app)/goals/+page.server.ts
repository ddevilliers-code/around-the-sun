import { fail, redirect, type RequestEvent } from '@sveltejs/kit';
import type { Actions, PageServerLoad } from './$types';
import { GOAL_LEVELS, defaultTargetDate } from '#lib/goals.ts';
import * as goals from '#lib/server/goals.ts';
import { loadCategories } from '#lib/server/task-actions.ts';
import { loadTracker } from '#lib/server/load.ts';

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

type Work = (db: App.Locals['supabase'], f: FormData) => Promise<{ ok: boolean; message: string; undo?: { kind: string; id: string } }>;
async function run(event: RequestEvent, work: Work) {
	if (!event.locals.user) redirect(303, '/login');
	const r = await work(event.locals.supabase, await event.request.formData());
	return r.ok ? { message: r.message, undo: r.undo ?? null } : fail(400, { message: r.message, undo: null });
}

const id = (f: FormData) => String(f.get('id') ?? '');
const fields = (f: FormData) => ({
	title: f.get('title'),
	level: f.get('level'),
	category_id: f.get('category_id'),
	parent_id: f.get('parent_id'),
	target_date: f.get('target_date')
});

export const actions: Actions = {
	add: (e) => run(e, (db, f) => goals.addGoal(db, fields(f))),
	update: (e) => run(e, (db, f) => goals.updateGoal(db, id(f), fields(f))),
	reach: (e) => run(e, (db, f) => goals.reachGoal(db, id(f))),
	letGo: (e) => run(e, (db, f) => goals.letGoGoal(db, id(f))),
	newDate: (e) => run(e, (db, f) => goals.newDate(db, id(f), f.get('target_date'))),
	undo: (e) => run(e, (db, f) => goals.undoGoal(db, String(f.get('kind') ?? ''), id(f)))
};
