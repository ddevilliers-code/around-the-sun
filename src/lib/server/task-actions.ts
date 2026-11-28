// Form actions shared by the Dump and Today screens.
import { fail, redirect, type RequestEvent } from '@sveltejs/kit';
import * as tasks from './tasks.ts';
import * as habits from './habits.ts';

type Handler = (event: RequestEvent) => Promise<unknown>;

function action(run: (db: RequestEvent['locals']['supabase'], form: FormData) => Promise<tasks.TaskResult>): Handler {
	return async ({ locals, request }) => {
		if (!locals.user) redirect(303, '/login');
		const r = await run(locals.supabase, await request.formData());
		return r.ok ? { message: r.message, undo: r.undo ?? null } : fail(400, { message: r.message, undo: null });
	};
}

const id = (f: FormData) => String(f.get('id') ?? '');
const optional = (f: FormData, name: string) => (f.has(name) ? f.get(name) : undefined);

export const taskActions = {
	capture: action((db, f) => tasks.capture(db, f.get('title'))),
	update: action((db, f) =>
		tasks.updateTask(db, id(f), {
			title: optional(f, 'title'),
			category_id: optional(f, 'category_id'),
			rank: optional(f, 'rank'),
			due_date: optional(f, 'due_date'),
			repeat_kind: optional(f, 'repeat_kind'),
			repeat_days: f.getAll('repeat_days')
		})
	),
	today: action((db, f) => tasks.planToday(db, id(f))),
	offToday: action((db, f) => tasks.takeOffToday(db, id(f))),
	frog: action((db, f) => tasks.crownFrog(db, id(f))),
	tick: action((db, f) => tasks.tick(db, id(f))),
	remove: action((db, f) => tasks.remove(db, id(f))),
	undo: action((db, f) => tasks.undo(db, String(f.get('kind') ?? ''), id(f)))
};

/** Ticking habits from Today. */
export const habitTickActions = {
	habitTick: action((db, f) => habits.tickHabit(db, id(f), f.get('rating'))),
	habitUntick: action((db, f) => habits.untickHabit(db, id(f)))
};

export async function loadCategories(db: RequestEvent['locals']['supabase']) {
	const { data } = await db.from('categories').select('id, name').order('position');
	return data ?? [];
}
