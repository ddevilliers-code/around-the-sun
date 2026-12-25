// Form actions shared by the Dump and Today screens.
import * as tasks from './tasks.ts';
import * as habits from './habits.ts';
import * as plan from './plan.ts';
import * as work from './work.ts';
import type { Tracker } from './load.ts';
import { formAction, formId, type Db } from './form-action.ts';
import { fail, redirect, type RequestEvent } from '@sveltejs/kit';
import { breakDown, stepsAsItems } from './ai/break-down.ts';
import { applySuggestions } from './ai/apply.ts';

const optional = (f: FormData, name: string) => (f.has(name) ? f.get(name) : undefined);

export const taskActions = {
	// (Batch Z-2: Today's "Add a task for today" sends day=today, which puts it on today's list too.)
	capture: formAction((db, f) => tasks.capture(db, f.get('title'), f.get('due_date'), f.get('day') === 'today')),
	// "Make this a habit" from the edit box (only on your press of "Create habit").
	taskToHabit: formAction((db, f) =>
		habits.habitFromTask(db, formId(f), {
			routine: f.get('routine'),
			repeat_kind: f.get('repeat_kind'),
			repeat_days: f.getAll('repeat_days'),
			allowance_minutes: f.get('allowance_minutes')
		})
	),
	update: formAction((db, f) =>
		tasks.updateTask(db, formId(f), {
			title: optional(f, 'title'),
			category_id: optional(f, 'category_id'),
			rank: optional(f, 'rank'),
			due_date: optional(f, 'due_date'),
			repeat_kind: optional(f, 'repeat_kind'),
			repeat_days: f.getAll('repeat_days'),
			repeat_every: optional(f, 'repeat_every'),
			repeat_unit: optional(f, 'repeat_unit'),
			repeat_from: optional(f, 'repeat_from'),
			estimate_minutes: optional(f, 'estimate_minutes'),
			goal_id: optional(f, 'goal_id'),
			quantity: optional(f, 'quantity'),
			energy: optional(f, 'energy'),
			waiting_on: optional(f, 'waiting_on'),
			show_early_days: optional(f, 'show_early_days')
		})
	),
	// Batch L-1: Someday, "Still want this?" → Keep, and done waiting.
	someday: formAction((db, f) => tasks.setSomeday(db, formId(f), f.get('on') !== 'off')),
	keep: formAction((db, f) => tasks.keepTask(db, formId(f))),
	stopWaiting: formAction((db, f) => tasks.stopWaiting(db, formId(f))),
	// Batch L-1: "Break it down". The AI only suggests steps; addSteps adds the ones you ticked.
	breakDown: async ({ locals, request }: RequestEvent) => {
		if (!locals.user) redirect(303, '/login');
		const f = await request.formData();
		const r = await breakDown(locals.supabase, f.get('title'));
		if (!r.ok) return fail(r.blocked ? 403 : 400, { message: r.reason, steps: null, stepsFor: formId(f) });
		return { message: '', steps: r.steps, stepsFor: formId(f), costUsd: r.costUsd };
	},
	addSteps: async ({ locals, request }: RequestEvent) => {
		if (!locals.user) redirect(303, '/login');
		const items = stepsAsItems((await request.formData()).getAll('step'));
		if (!items.length) return fail(400, { message: 'Nothing ticked, so nothing added.', steps: null });
		const added = (await applySuggestions(locals.supabase, items, 'paste')).filter((a) => a.status === 'added').length;
		return { message: `${added} step${added === 1 ? '' : 's'} added to To sort.`, steps: null };
	},
	today: formAction((db, f) => tasks.planToday(db, formId(f))),
	acceptSuggestion: formAction((db, f) => tasks.acceptSuggestion(db, formId(f))),
	acceptAll: formAction((db) => tasks.acceptAllSuggestions(db)),
	offToday: formAction((db, f) => tasks.takeOffToday(db, formId(f))),
	frog: formAction((db, f) => tasks.crownFrog(db, formId(f))),
	tick: formAction((db, f) => tasks.tick(db, formId(f))),
	remove: formAction((db, f) => tasks.remove(db, formId(f))),
	undo: formAction((db, f) =>
		f.get('kind') === 'skip' ? habits.undoSkips(db, formId(f)) : f.get('kind') === 'event' ? plan.undoRemoveEvent(db, formId(f)) : tasks.undo(db, String(f.get('kind') ?? ''), formId(f))
	)
};

/** Ticking habits from Today. */
export const habitTickActions = {
	habitTick: formAction((db, f) => habits.tickHabit(db, formId(f), f.get('rating'))),
	habitUntick: formAction((db, f) => habits.untickHabit(db, formId(f))),
	// Batch T-1: skip one habit, a routine or the whole day, and take a skip back.
	habitSkip: formAction((db, f) => habits.skipHabit(db, formId(f), f.get('day'))),
	routineSkip: formAction((db, f) => habits.skipRoutine(db, f.get('which'), f.get('day'))),
	habitUnskip: formAction((db, f) => habits.unskip(db, f.get('which'), f.get('day')))
};

/** The Plan screen and nightly review. */
export const planActions = {
	planOn: formAction((db, f) => tasks.planOn(db, formId(f), f.get('day'))),
	sortAndPlan: formAction((db, f) =>
		tasks.sortAndPlan(db, formId(f), { category_id: f.get('category_id'), rank: f.get('rank') }, f.get('day'))
	),
	littleFrog: formAction((db, f) => tasks.crownLittleFrog(db, formId(f))),
	shiftRank: formAction((db, f) => tasks.shiftRank(db, formId(f), f.get('direction'))),
	addEvent: formAction((db, f) => plan.addEvent(db, eventFields(f))),
	updateEvent: formAction((db, f) => plan.updateEvent(db, formId(f), eventFields(f))),
	removeEvent: formAction((db, f) => plan.removeEvent(db, formId(f))),
	awake: formAction((db, f) => plan.setAwake(db, String(f.get('day') ?? ''), f.get('wake'), f.get('sleep'), f.get('usual') === 'on')),
	awakeReset: formAction((db, f) => plan.resetAwake(db, String(f.get('day') ?? ''))),
	confirmDay: formAction((db, f) => plan.confirmDay(db, String(f.get('day') ?? ''))),
	reorderDay: formAction((db, f) => tasks.reorderDay(db, f.get('day'), f.getAll('ids')))
};

/** Batch O-3: the week board's buttons and the morning check-in. */
export const weekActions = {
	weekPick: formAction((db, f) => tasks.weekPick(db, formId(f))),
	weekDrop: formAction((db, f) => tasks.weekDrop(db, formId(f))),
	weekToday: formAction((db, f) => tasks.weekToday(db, formId(f))),
	weekNotToday: formAction((db, f) => tasks.weekNotToday(db, formId(f)))
};
export const checkinActions = {
	lightUp: formAction(async (db, f, e) => {
		const r = await tasks.lightUp(db, f.getAll('ids'));
		if (!r.ok) return r;
		const done = await tasks.checkinDone(db, e.locals.user?.id ?? '');
		return done.ok ? { ...done, message: `${r.message} ${done.message}` } : done;
	}),
	checkinSkip: formAction((db, _f, e) => tasks.checkinDone(db, e.locals.user?.id ?? ''))
};

/** Work blocks (batch C): Plan, Today and the Calendar tab. */
export const workActions = {
	addBlock: formAction((db, f) => work.addBlock(db, blockFields(f))),
	updateBlock: formAction((db, f) => work.updateBlock(db, formId(f), blockFields(f))),
	deleteBlock: formAction((db, f) => work.deleteBlock(db, formId(f), f.get('scope') === 'later' ? 'later' : 'one')),
	tickBlock: formAction((db, f) => work.tickBlock(db, formId(f))),
	untickBlock: formAction((db, f) => work.untickBlock(db, formId(f))),
	nestTask: formAction((db, f) => work.nestTask(db, formId(f), String(f.get('block') ?? ''))),
	unnestTask: formAction((db, f) => work.unnestTask(db, formId(f)))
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
export async function loadCategoryUse(db: Db) {
	const { data } = await db
		.from('tasks')
		.select('category_id')
		.is('deleted_at', null)
		.not('category_id', 'is', null)
		.order('created_at', { ascending: false })
		.limit(500);
	return (data ?? []) as { category_id: string | null }[];
}

export async function loadCategories(db: Db, track?: Tracker) {
	const { data, error } = await db.from('categories').select('id, name, hidden').order('position');
	if (track) return track.rows({ data, error }, 'categories');
	return data ?? [];
}
