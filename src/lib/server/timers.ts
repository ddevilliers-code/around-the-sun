// Timers: start, stop, undo a stop, remove a run; and the timed history that
// estimates learn from. The person's own actions; row-level security limits
// them to their own runs.
import type { SupabaseClient } from '@supabase/supabase-js';
import { MAX_SANE_RUN_MINUTES, estimateFor, learn, type Estimate, type FinishedSample } from '../estimates.ts';
import type { TaskResult } from './tasks.ts';

const ok = (message: string): TaskResult => ({ ok: true, message });
const no = (message: string): TaskResult => ({ ok: false, message });
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export interface RunningTimer {
	id: string;
	started_at: string;
	label: string;
	task_id: string | null;
	habit_id: string | null;
}

/** The timer that's running now, if any (shown in the bar at the top). */
export async function runningTimer(supabase: SupabaseClient): Promise<RunningTimer | null> {
	const { data } = await supabase
		.from('time_logs')
		.select('id, started_at, task_id, habit_id, task:tasks(title), habit:habits(name)')
		.is('ended_at', null)
		.maybeSingle();
	if (!data) return null;
	const task = data.task as unknown as { title: string } | null;
	const habit = data.habit as unknown as { name: string } | null;
	return {
		id: data.id,
		started_at: data.started_at,
		task_id: data.task_id,
		habit_id: data.habit_id,
		label: task?.title ?? habit?.name ?? 'Timer'
	};
}

export async function startTimer(supabase: SupabaseClient, what: { task?: unknown; habit?: unknown }): Promise<TaskResult> {
	const task = String(what.task ?? '');
	const habit = String(what.habit ?? '');
	if (!!task === !!habit || (task && !UUID.test(task)) || (habit && !UUID.test(habit))) return no('Could not start the timer.');
	const { error } = await supabase.rpc('start_timer', { p_task: task || null, p_habit: habit || null });
	return error ? no('Could not start the timer.') : ok('');
}

export async function stopTimer(supabase: SupabaseClient): Promise<TaskResult & { stoppedId?: string | null }> {
	const { data, error } = await supabase.rpc('stop_timer');
	return error ? no('Could not stop the timer.') : { ok: true, message: '', stoppedId: (data as string | null) ?? null };
}

/** Stops the timer if it's running on this task (used when the task is ticked done). */
export async function stopIfTiming(supabase: SupabaseClient, taskId: string) {
	await supabase.from('time_logs').update({ ended_at: new Date().toISOString() }).eq('task_id', taskId).is('ended_at', null);
}

/** Undo a stop: the run carries on (only if nothing else has started since). */
export async function undoStop(supabase: SupabaseClient, id: string): Promise<TaskResult> {
	if (!UUID.test(id)) return no('Could not undo.');
	const { data, error } = await supabase.from('time_logs').update({ ended_at: null }).eq('id', id).select('id');
	if (error) return no('Another timer is running now, so this one can’t carry on.');
	return (data ?? []).length === 1 ? ok('') : no('Could not undo.');
}

/** Removes a run started by accident. */
export async function removeRun(supabase: SupabaseClient, id: string): Promise<TaskResult> {
	if (!UUID.test(id)) return no('Run not found.');
	const { data } = await supabase.from('time_logs').delete().eq('id', id).select('id');
	return (data ?? []).length === 1 ? ok('Run removed.') : no('Run not found.');
}

// ---- history: time worked per task, and what estimates learn from ----------------

export interface Run {
	id: string;
	minutes: number;
	/** Over 12 hours: probably a forgotten timer. Not learned from. */
	check: boolean;
}

export interface TaskTiming {
	estimate: Estimate;
	/** Total timed minutes on this task so far (finished runs). */
	worked: number;
	runs: Run[];
}

type Timeable = { id: string; title: string; estimate_minutes: number | null; quantity: number | null; ai_estimate_minutes?: number | null };

/**
 * Loads the person's timed history once. Use it in the same Promise.all as the
 * page's other queries, then call .apply(tasks) to add to each task its
 * estimate (with its source), the time worked and its runs.
 */
export async function timingHistory(supabase: SupabaseClient) {
	const { data } = await supabase
		.from('time_logs')
		.select('id, task_id, minutes, ended_at, task:tasks(title, quantity, done_at)')
		.not('task_id', 'is', null)
		.not('ended_at', 'is', null)
		.order('ended_at', { ascending: false })
		.limit(2000);
	const rows = (data ?? []).map((r) => ({
		id: r.id as string,
		task_id: r.task_id as string,
		minutes: Number(r.minutes),
		task: r.task as unknown as { title: string; quantity: number | null; done_at: string | null } | null
	}));

	// Learn from finished tasks: each task's sane runs added up.
	const perTask = new Map<string, FinishedSample>();
	for (const r of rows) {
		if (!r.task?.done_at || r.minutes > MAX_SANE_RUN_MINUTES) continue;
		const prev = perTask.get(r.task_id);
		perTask.set(r.task_id, {
			title: r.task.title,
			quantity: r.task.quantity,
			at: r.task.done_at,
			minutes: (prev?.minutes ?? 0) + r.minutes
		});
	}
	const learned = learn([...perTask.values()]);

	return {
		apply<T extends Timeable>(tasks: T[]): (T & TaskTiming)[] {
			return tasks.map((t) => {
				const runs = rows
					.filter((r) => r.task_id === t.id)
					.map((r) => ({ id: r.id, minutes: Math.round(r.minutes), check: r.minutes > MAX_SANE_RUN_MINUTES }));
				return {
					...t,
					estimate: estimateFor(t, learned),
					worked: runs.filter((r) => !r.check).reduce((a, r) => a + r.minutes, 0),
					runs
				};
			});
		}
	};
}

/** Finished habit runs that started on or after `fromIso` (filter to a day with habitMinutesOn). */
export async function habitRunsSince(supabase: SupabaseClient, fromIso: string) {
	const { data } = await supabase
		.from('time_logs')
		.select('habit_id, minutes, started_at')
		.not('habit_id', 'is', null)
		.not('ended_at', 'is', null)
		.gte('started_at', fromIso);
	return (data ?? []).map((r) => ({ habit_id: r.habit_id as string, minutes: Number(r.minutes), started_at: r.started_at as string }));
}

/** Minutes timed per habit on `day`, counting runs that started on that day where the person lives. */
export function habitMinutesOn(
	runs: { habit_id: string; minutes: number; started_at: string }[],
	day: string,
	timeZone: string
): Record<string, number> {
	const fmt = new Intl.DateTimeFormat('en-CA', { timeZone, year: 'numeric', month: '2-digit', day: '2-digit' });
	const out: Record<string, number> = {};
	for (const r of runs) {
		if (r.minutes > MAX_SANE_RUN_MINUTES || fmt.format(new Date(r.started_at)) !== day) continue;
		out[r.habit_id] = Math.round((out[r.habit_id] ?? 0) + r.minutes);
	}
	return out;
}
