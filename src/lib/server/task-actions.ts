// Form actions shared by the Dump and Today screens.
import { fail, redirect, type RequestEvent } from '@sveltejs/kit';
import * as tasks from './tasks.ts';
import * as habits from './habits.ts';
import * as plan from './plan.ts';
import * as work from './work.ts';
import type { Tracker } from './load.ts';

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
	capture: action((db, f) => tasks.capture(db, f.get('title'), f.get('due_date'))),
	// "Make this a habit" from the edit box (only on your press of "Create habit").
	taskToHabit: action((db, f) =>
		habits.habitFromTask(db, id(f), {
			routine: f.get('routine'),
			repeat_kind: f.get('repeat_kind'),
			repeat_days: f.getAll('repeat_days'),
			allowance_minutes: f.get('allowance_minutes')
		})
	),
	update: action((db, f) =>
		tasks.updateTask(db, id(f), {
			title: optional(f, 'title'),
			category_id: optional(f, 'category_id'),
			rank: optional(f, 'rank'),
			due_date: optional(f, 'due_date'),
			repeat_kind: optional(f, 'repeat_kind'),
			repeat_days: f.getAll('repeat_days'),
			estimate_minutes: optional(f, 'estimate_minutes'),
			goal_id: optional(f, 'goal_id'),
			quantity: optional(f, 'quantity')
		})
	),
	today: action((db, f) => tasks.planToday(db, id(f))),
	acceptSuggestion: action((db, f) => tasks.acceptSuggestion(db, id(f))),
	acceptAll: action((db) => tasks.acceptAllSuggestions(db)),
	offToday: action((db, f) => tasks.takeOffToday(db, id(f))),
	frog: action((db, f) => tasks.crownFrog(db, id(f))),
	tick: action((db, f) => tasks.tick(db, id(f))),
	remove: action((db, f) => tasks.remove(db, id(f))),
	undo: action((db, f) =>
		f.get('kind') === 'event' ? plan.undoRemoveEvent(db, id(f)) : tasks.undo(db, String(f.get('kind') ?? ''), id(f))
	)
};

/** Ticking habits from Today. */
export const habitTickActions = {
	habitTick: action((db, f) => habits.tickHabit(db, id(f), f.get('rating'))),
	habitUntick: action((db, f) => habits.untickHabit(db, id(f)))
};

/** The Plan screen and nightly review. */
export const planActions = {
	planOn: action((db, f) => tasks.planOn(db, id(f), f.get('day'))),
	sortAndPlan: action((db, f) =>
		tasks.sortAndPlan(db, id(f), { category_id: f.get('category_id'), rank: f.get('rank') }, f.get('day'))
	),
	littleFrog: action((db, f) => tasks.crownLittleFrog(db, id(f))),
	shiftRank: action((db, f) => tasks.shiftRank(db, id(f), f.get('direction'))),
	addEvent: action((db, f) => plan.addEvent(db, eventFields(f))),
	updateEvent: action((db, f) => plan.updateEvent(db, id(f), eventFields(f))),
	removeEvent: action((db, f) => plan.removeEvent(db, id(f))),
	awake: action((db, f) => plan.setAwake(db, String(f.get('day') ?? ''), f.get('wake'), f.get('sleep'), f.get('usual') === 'on')),
	awakeReset: action((db, f) => plan.resetAwake(db, String(f.get('day') ?? ''))),
	confirmDay: action((db, f) => plan.confirmDay(db, String(f.get('day') ?? ''))),
	reorderDay: action((db, f) => tasks.reorderDay(db, f.get('day'), f.getAll('ids')))
};

/** Work blocks (batch C): Plan, Today and the Calendar tab. */
export const workActions = {
	addBlock: action((db, f) => work.addBlock(db, blockFields(f))),
	updateBlock: action((db, f) => work.updateBlock(db, id(f), blockFields(f))),
	deleteBlock: action((db, f) => work.deleteBlock(db, id(f), f.get('scope') === 'later' ? 'later' : 'one')),
	tickBlock: action((db, f) => work.tickBlock(db, id(f))),
	untickBlock: action((db, f) => work.untickBlock(db, id(f))),
	nestTask: action((db, f) => work.nestTask(db, id(f), String(f.get('block') ?? ''))),
	unnestTask: action((db, f) => work.unnestTask(db, id(f)))
};

const blockFields = (f: FormData): work.BlockFields => ({
	kind: f.get('kind'),
	title: f.get('title'),
	day: f.get('day'),
	timing: f.get('timing'),
	starts: f.get('starts'),
	ends: f.get('ends'),
	hours: f.get('hours'),
	mins: f.get('mins'),
	repeat: f.get('repeat'),
	weekdays: f.getAll('weekdays'),
	until: f.get('until')
});

const eventFields = (f: FormData) => ({
	title: f.get('title'),
	category_id: f.get('category_id'),
	day: f.get('day'),
	starts: f.get('starts'),
	ends: f.get('ends')
});

/** Your tasks' categories (latest 500), for the most-used quick buttons in the category picker. */
export async function loadCategoryUse(db: RequestEvent['locals']['supabase']) {
	const { data } = await db
		.from('tasks')
		.select('category_id')
		.is('deleted_at', null)
		.not('category_id', 'is', null)
		.order('created_at', { ascending: false })
		.limit(500);
	return (data ?? []) as { category_id: string | null }[];
}

export async function loadCategories(db: RequestEvent['locals']['supabase'], track?: Tracker) {
	const { data, error } = await db.from('categories').select('id, name, hidden').order('position');
	if (track) return track.rows({ data, error }, 'categories');
	return data ?? [];
}
