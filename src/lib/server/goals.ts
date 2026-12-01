// Everything the Goals screen can do. The person's own manual edits;
// row-level security limits them to their own goals.
import type { SupabaseClient } from '@supabase/supabase-js';
import { defaultTargetDate, goalProgress, goalStatus, isGoalLevel, type GoalStatus } from '../goals.ts';
import { addDays, consistency, weekStart, type HabitRepeat } from '../recurrence.ts';
import { cleanTitle, todayFor, type TaskResult } from './tasks.ts';
import type { Tracker } from './load.ts';

const ok = (message: string, undo?: { kind: 'reach' | 'letgo'; id: string }): TaskResult => ({ ok: true, message, undo });
const no = (message: string): TaskResult => ({ ok: false, message });
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const DATE = /^\d{4}-\d{2}-\d{2}$/;

export interface GoalRow {
	id: string;
	title: string;
	level: string;
	category_id: string;
	parent_id: string | null;
	target_date: string;
	achieved_at: string | null;
	dropped_at: string | null;
	created_at: string;
}
export const GOAL_COLUMNS = 'id, title, level, category_id, parent_id, target_date, achieved_at, dropped_at, created_at';

/** Goals that can still be linked to (not reached, not let go). For the "Goal" choice on tasks and habits. */
export async function linkableGoals(supabase: SupabaseClient) {
	const { data } = await supabase
		.from('goals')
		.select('id, title, level')
		.is('achieved_at', null)
		.is('dropped_at', null)
		.order('created_at');
	return data ?? [];
}

interface GoalFields {
	title?: unknown;
	level?: unknown;
	category_id?: unknown;
	parent_id?: unknown;
	target_date?: unknown;
}

async function cleanGoal(supabase: SupabaseClient, f: GoalFields) {
	const title = cleanTitle(f.title);
	if (!title || title.length > 120) return { error: 'A goal needs a title (up to 120 characters).' } as const;
	if (!isGoalLevel(f.level)) return { error: 'Pick a level.' } as const;
	const category_id = String(f.category_id ?? '');
	if (!UUID.test(category_id)) return { error: 'Pick a category.' } as const;
	const parent = String(f.parent_id ?? '');
	if (parent && !UUID.test(parent)) return { error: 'Pick a bigger goal, or none.' } as const;
	let target = String(f.target_date ?? '');
	if (!target) target = defaultTargetDate(f.level, await todayFor(supabase));
	if (!DATE.test(target)) return { error: 'That date doesn’t look right.' } as const;
	return { values: { title, level: f.level, category_id, parent_id: parent || null, target_date: target } } as const;
}

const friendly = (message: string | undefined) =>
	message?.includes('bigger goal') || message?.includes('no longer be smaller')
		? 'A goal can only sit under a bigger goal.'
		: 'Could not save. Is that one of your categories and goals?';

export async function addGoal(supabase: SupabaseClient, f: GoalFields): Promise<TaskResult> {
	const clean = await cleanGoal(supabase, f);
	if ('error' in clean) return no(clean.error!);
	const { error } = await supabase.from('goals').insert(clean.values);
	return error ? no(friendly(error.message)) : ok(`Added “${clean.values.title}”.`);
}

export async function updateGoal(supabase: SupabaseClient, id: string, f: GoalFields): Promise<TaskResult> {
	if (!UUID.test(id)) return no('Goal not found.');
	const clean = await cleanGoal(supabase, f);
	if ('error' in clean) return no(clean.error!);
	const { data, error } = await supabase.from('goals').update(clean.values).eq('id', id).select('id');
	if (error) return no(friendly(error.message));
	return (data ?? []).length === 1 ? ok('Saved.') : no('Goal not found.');
}

async function stamp(supabase: SupabaseClient, id: string, field: 'achieved_at' | 'dropped_at', value: string | null) {
	if (!UUID.test(id)) return false;
	let q = supabase.from('goals').update({ [field]: value }).eq('id', id);
	if (value) q = q.is('achieved_at', null).is('dropped_at', null);
	const { data } = await q.select('id');
	return (data ?? []).length === 1;
}

export async function reachGoal(supabase: SupabaseClient, id: string): Promise<TaskResult> {
	return (await stamp(supabase, id, 'achieved_at', new Date().toISOString()))
		? ok('Reached! 🎉 Well done.', { kind: 'reach', id })
		: no('Could not mark that one.');
}

export async function letGoGoal(supabase: SupabaseClient, id: string): Promise<TaskResult> {
	return (await stamp(supabase, id, 'dropped_at', new Date().toISOString()))
		? ok('Let go. It stays in your history.', { kind: 'letgo', id })
		: no('Could not let that one go.');
}

export async function undoGoal(supabase: SupabaseClient, kind: string, id: string): Promise<TaskResult> {
	const field = kind === 'reach' ? 'achieved_at' : kind === 'letgo' ? 'dropped_at' : null;
	if (!field) return no('Could not undo.');
	return (await stamp(supabase, id, field, null)) ? ok('Undone.') : no('Could not undo.');
}

/** A missed goal gets a new date. The miss is recorded first (it stays on record). */
export async function newDate(supabase: SupabaseClient, id: string, rawDate: unknown): Promise<TaskResult> {
	const date = String(rawDate ?? '');
	if (!UUID.test(id) || !DATE.test(date)) return no('Pick a new date.');
	const today = await todayFor(supabase);
	if (date < today) return no('The new date can’t be in the past.');
	const { data: g } = await supabase.from('goals').select(GOAL_COLUMNS).eq('id', id).maybeSingle<GoalRow>();
	if (!g) return no('Goal not found.');
	if (goalStatus(g, today) !== 'missed') return no('Only a missed goal gets a new date this way. Use Edit instead.');

	const miss = await supabase.from('goal_misses').insert({ goal_id: id, due_date: g.target_date });
	if (miss.error) return no('Could not record the miss.');
	const { error } = await supabase.from('goals').update({ target_date: date }).eq('id', id);
	return error ? no('Could not save the new date.') : ok('New date set. The miss stays on record.');
}

// ---- loading the ladder with progress ------------------------------------------

export interface GoalView extends GoalRow {
	status: GoalStatus;
	progress: ReturnType<typeof goalProgress>;
	parentTitle: string | null;
	misses: number;
}

export async function loadLadder(supabase: SupabaseClient, track?: Tracker): Promise<{ today: string; goals: GoalView[] }> {
	const today = await todayFor(supabase);
	const from = weekStart(addDays(today, -27));
	const [goals, tasks, habits, ticks, misses] = await Promise.all([
		supabase.from('goals').select(GOAL_COLUMNS).order('target_date').returns<GoalRow[]>(),
		supabase.from('tasks').select('goal_id, done_at').not('goal_id', 'is', null).is('deleted_at', null),
		supabase
			.from('habits')
			.select('id, goal_id, repeat_kind, repeat_days, times_per_week, created_at')
			.not('goal_id', 'is', null)
			.eq('active', true),
		supabase.from('habit_ticks').select('habit_id, day').gte('day', from).lte('day', today),
		supabase.from('goal_misses').select('goal_id')
	]);
	const all = track ? track.rows(goals, 'goals') : (goals.data ?? []);
	const byId = new Map(all.map((g) => [g.id, g]));

	const views = all.map((g) => {
		const linkedTasks = (tasks.data ?? []).filter((t) => t.goal_id === g.id);
		const linkedHabits = (habits.data ?? []).filter((h) => h.goal_id === g.id);
		const children = all.filter((c) => c.parent_id === g.id && !c.dropped_at);
		const habitPercents = linkedHabits.map((h) => {
			const days = (ticks.data ?? []).filter((t) => t.habit_id === h.id).map((t) => t.day);
			const since = h.created_at.slice(0, 10) > today ? today : h.created_at.slice(0, 10);
			return consistency(
				{ repeat_kind: h.repeat_kind as HabitRepeat, repeat_days: h.repeat_days, times_per_week: h.times_per_week },
				days,
				today,
				since
			);
		});
		return {
			...g,
			status: goalStatus(g, today),
			parentTitle: g.parent_id ? (byId.get(g.parent_id)?.title ?? null) : null,
			misses: (misses.data ?? []).filter((m) => m.goal_id === g.id).length,
			progress: goalProgress({
				tasksTotal: linkedTasks.length,
				tasksDone: linkedTasks.filter((t) => t.done_at).length,
				habitPercents,
				childrenTotal: children.length,
				childrenReached: children.filter((c) => c.achieved_at).length
			})
		};
	});
	return { today, goals: views };
}
