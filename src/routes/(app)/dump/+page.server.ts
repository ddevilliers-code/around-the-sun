import { fail, redirect } from '@sveltejs/kit';
import type { Actions, PageServerLoad } from './$types';
import { compareDump, needsSorting } from '#lib/ranking.ts';
import { TASK_COLUMNS, todayFor, type Task } from '#lib/server/tasks.ts';
import { loadCategories, planActions, taskActions } from '#lib/server/task-actions.ts';
import { linkableGoals } from '#lib/server/goals.ts';
import { timingHistory } from '#lib/server/timers.ts';
import { budget } from '#lib/server/ai/claude.ts';
import { sortDump, type DumpSource } from '#lib/server/ai/dump-sorter.ts';
import { applySuggestions } from '#lib/server/ai/apply.ts';
import { weekday } from '#lib/recurrence.ts';

const DAY_NAMES = ['Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday', 'Sunday'];

export const load: PageServerLoad = async ({ locals }) => {
	if (!locals.user) redirect(303, '/login');
	const db = locals.supabase;
	// All in one go (one wait instead of several).
	const [today, categories, open, goals, timing, ai] = await Promise.all([
		todayFor(db),
		loadCategories(db),
		db.from('tasks').select(TASK_COLUMNS).is('deleted_at', null).is('done_at', null).returns<Task[]>(),
		linkableGoals(db),
		timingHistory(db),
		budget(db)
	]);

	// Tasks on today or a later day live on those days. Unfinished tasks from
	// earlier days drop back into the Dump automatically.
	const inDump = timing.apply(open.data ?? []).filter((t) => !t.planned_for || t.planned_for < today);

	return {
		categories,
		goals,
		ai: { on: ai.capUsd > 0, percent: ai.percent, resetsOn: ai.resetsOn },
		toSort: inDump.filter(needsSorting).sort((a, b) => a.created_at.localeCompare(b.created_at)),
		ranked: inDump.filter((t) => !needsSorting(t)).sort(compareDump)
	};
};

export const actions: Actions = {
	...taskActions,
	removeEvent: planActions.removeEvent,

	// Voice dump / paste in: the AI suggests items; only the dump agent (through
	// the safety gate) adds them, and only to your own Dump or in-app calendar.
	voiceDump: async ({ locals, request }) => {
		if (!locals.user) redirect(303, '/login');
		const db = locals.supabase;
		const form = await request.formData();
		const source: DumpSource = form.get('source') === 'paste' ? 'paste' : 'voice';
		const text = String(form.get('text') ?? '');
		const [today, categories] = await Promise.all([todayFor(db), loadCategories(db)]);

		const sorted = await sortDump(db, {
			text,
			source,
			today,
			weekday: DAY_NAMES[weekday(today) - 1],
			categoryNames: categories.map((c) => c.name)
		});
		if (!sorted.ok) return fail(sorted.blocked ? 403 : 400, { message: sorted.reason, voice: null });

		const items = await applySuggestions(db, sorted.items, source);
		return {
			message: '',
			voice: { items, containedInstructions: sorted.containedInstructions, costUsd: sorted.costUsd, source }
		};
	}
};
