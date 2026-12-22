// Weekly review and nightly check-in: loading, saving, and acting on suggestions.
// The person's own data and clicks; row-level security limits everything to their rows.
import type { SupabaseClient } from '@supabase/supabase-js';
import { addDays } from '../recurrence.ts';
import { bankProblems, feedProblem } from '../money.ts';
import { balance, findDuplicates, findHabitPatterns, isMonthlyCheckWeek, monthlyCheck, reviewWeek } from '../review.ts';
import { budget } from './ai/claude.ts';
import { goalStatus } from '../goals.ts';
import { todayFor } from './tasks.ts';
import { backupStatus } from './backup/status.ts';
import { addHabit } from './habits.ts';
import { listInvoices } from './invoices.ts';
import { overdueDays, owingOn } from '../invoices.ts';
import { DATE, UUID } from '../checks.ts';
import { no, ok, type Result } from './result.ts';
import { weekVitaminNote } from '#lib/nutrients.ts';
import { weekSoFar } from '../week-so-far.ts';
import { DEFAULT_DAY_END, DEFAULT_TIME_ZONE, todayIn } from '../days.ts';

const rating = (v: unknown) => {
	const n = Number(v);
	return Number.isInteger(n) && n >= 1 && n <= 5 ? n : null;
};

/** Nightly check-in: mood, energy, sleep. One per day; saving again replaces it. */
export async function saveCheckin(supabase: SupabaseClient, f: { mood?: unknown; energy?: unknown; sleep_hours?: unknown; sleep_quality?: unknown }): Promise<Result> {
	const day = await todayFor(supabase);
	const hoursRaw = String(f.sleep_hours ?? '').trim();
	const hours = hoursRaw ? Number(hoursRaw) : null;
	if (hours !== null && !(Number.isFinite(hours) && hours >= 0 && hours <= 24)) return no('Sleep hours must be between 0 and 24.');
	const row = { day, mood: rating(f.mood), energy: rating(f.energy), sleep_hours: hours, sleep_quality: rating(f.sleep_quality) };
	const changed = await supabase.from('checkins').update(row).eq('day', day).select('day');
	if (changed.error) return no('Could not save the check-in.');
	if ((changed.data ?? []).length === 0) {
		const { error } = await supabase.from('checkins').insert(row);
		if (error) return no('Could not save the check-in.');
	}
	return ok('Check-in saved.');
}

export async function todaysCheckin(supabase: SupabaseClient) {
	const day = await todayFor(supabase);
	const { data } = await supabase.from('checkins').select('mood, energy, sleep_hours, sleep_quality').eq('day', day).maybeSingle();
	return data;
}

/** The words of the week's meals: logged meal notes, and the planned recipes' titles and ingredients. */
export async function weekMealTexts(supabase: SupabaseClient, start: string, end: string): Promise<string[]> {
	const [meals, plan] = await Promise.all([
		supabase.from('meals').select('note').gte('day', start).lte('day', end),
		supabase.from('meal_plan').select('recipe:recipes(title, ingredients:recipe_ingredients(name))').gte('day', start).lte('day', end)
	]);
	const recipes = (plan.data ?? []).map((p) => p.recipe as unknown as { title: string; ingredients: { name: string }[] } | null).filter((r) => !!r);
	return [...(meals.data ?? []).map((m) => m.note as string), ...recipes.flatMap((r) => [r.title, ...r.ingredients.map((i) => i.name)])].filter((t) => t.trim());
}

export async function loadWeeklyReview(supabase: SupabaseClient) {
	const today = await todayFor(supabase);
	const week = reviewWeek(today);
	const from = `${week.start}T00:00:00Z`;
	const to = `${addDays(week.end, 1)}T00:00:00Z`;
	const fourWeeksAgo = `${addDays(today, -28)}T00:00:00Z`;

	const [cats, done, ticks, runs, ratings, review, open, doneRecent, habits, dismissed, goals, checkins, mealDays, profile] = await Promise.all([
		supabase.from('categories').select('id, name, hidden').order('position'),
		supabase.from('tasks').select('category_id, done_at').is('deleted_at', null).gte('done_at', `${addDays(week.start, -1)}T00:00:00Z`).lt('done_at', `${addDays(week.end, 2)}T00:00:00Z`),
		supabase.from('habit_ticks').select('day, habit:habits(category_id)').gte('day', week.start).lte('day', week.end),
		supabase.from('time_logs').select('minutes, task:tasks(category_id), habit:habits(category_id)').not('ended_at', 'is', null).gte('started_at', from).lt('started_at', to),
		supabase.from('balance_ratings').select('category_id, rating').eq('week_start', week.start),
		supabase.from('weekly_reviews').select('weight_kg, note, done_at').eq('week_start', week.start).maybeSingle(),
		supabase.from('tasks').select('id, title').is('deleted_at', null).is('done_at', null),
		supabase.from('tasks').select('title, repeat_kind').is('deleted_at', null).gte('done_at', fourWeeksAgo),
		supabase.from('habits').select('name'),
		supabase.from('suggestion_dismissals').select('kind, key'),
		supabase.from('goals').select('id, title, target_date, achieved_at, dropped_at'),
		supabase.from('checkins').select('day, mood, energy, sleep_hours, sleep_quality').gte('day', week.start).lte('day', week.end).order('day'),
		supabase.from('meals').select('day').gte('day', week.start).lte('day', week.end),
		supabase.from('profiles').select('time_zone, day_ends_at').maybeSingle()
	]);
	// Each finished task's own day, in your time zone (the week's edges are days, not UTC).
	const dayOfDone = (at: string) => todayIn(profile.data?.time_zone ?? DEFAULT_TIME_ZONE, new Date(at), profile.data?.day_ends_at ?? DEFAULT_DAY_END);
	const doneRows = (done.data ?? []).map((t) => ({ category_id: t.category_id as string | null, day: dayOfDone(String(t.done_at)) })).filter((t) => t.day >= week.start && t.day <= week.end);
	const catOf = (x: unknown) => ((x as { category_id: string | null } | null)?.category_id ?? null);
	const dis = (kind: string) => (dismissed.data ?? []).filter((d) => d.kind === kind).map((d) => d.key);

	// Why a goal was missed (the spec's "later" feature): what was linked and not done.
	const missedGoals = (goals.data ?? []).filter((g) => goalStatus(g, today) === 'missed');
	const missedWhy = await Promise.all(
		missedGoals.map(async (g) => {
			const [tasks, linkedHabits, misses] = await Promise.all([
				supabase.from('tasks').select('title, done_at, created_at, planned_for').eq('goal_id', g.id).is('deleted_at', null),
				supabase.from('habits').select('name, active').eq('goal_id', g.id),
				supabase.from('goal_misses').select('due_date').eq('goal_id', g.id)
			]);
			const unfinished = (tasks.data ?? []).filter((t) => !t.done_at);
			return {
				id: g.id,
				title: g.title,
				due: g.target_date,
				unfinished: unfinished.map((t) => t.title),
				// "Postponed": still open a fortnight or more after it was added.
				postponed: unfinished.filter((t) => Date.parse(t.created_at) < Date.parse(`${addDays(today, -14)}T00:00:00Z`)).map((t) => t.title),
				habitsOff: (linkedHabits.data ?? []).filter((h) => !h.active).map((h) => h.name),
				timesMissed: (misses.data ?? []).length + 1
			};
		})
	);

	const backup = await backupStatus(supabase);
	// Batch M-0: one light line if the week's meals had nothing rich in B1 or B12 (AFCD figures).
	const vitamins = weekVitaminNote(await weekMealTexts(supabase, week.start, week.end));
	// Batch F-1: one quiet line about overdue invoices (no alerts: the silent-app rule).
	const late = (await listInvoices(supabase)).filter((i) => overdueDays(i, today) > 0);
	const overdueInvoices = { count: late.length, cents: late.reduce((a, i) => a + owingOn(i), 0) };
	// Batch D-1: one quiet line for the bank feed, only if it's approved.
	const { data: bc } = await supabase.from('bank_connections').select('approved_at, last_sync_at, last_result, found').maybeSingle();
	const feedIssue = feedProblem(bc as { approved_at: string | null; last_sync_at: string | null; last_result: string } | null, Date.now());
	const bankLine = !bc?.approved_at ? '' : feedIssue ? ` · Bank feed: stopped (${feedIssue})` : ` · Bank feed: last read ${String(bc.last_sync_at ?? '').slice(0, 10)}`;
	// Batch V-1: banks the last read found flagged or not sending fresh data.
	const unwell = bc?.approved_at ? bankProblems(bc.found as Parameters<typeof bankProblems>[0], Date.now()) : [];
	const banksLine = unwell.length ? ` · Banks needing attention: ${unwell.map((p) => `${p.name} (${p.short})`).join(', ')}` : '';
	// One quiet line for Google Calendar, only if it's connected.
	const { data: gc } = await supabase.from('connections').select('approved_at, last_sync_at, last_error').eq('provider', 'google').maybeSingle();
	const googleLine = !gc
		? ''
		: gc.last_error
			? ` · Google Calendar: problem (${gc.last_error})`
			: !gc.approved_at
				? ' · Google Calendar: connected, not approved yet'
				: ` · Google Calendar: last synced ${gc.last_sync_at ? gc.last_sync_at.slice(0, 16).replace('T', ' ') + ' UTC' : 'not yet'}`;
	// Batch L-1: the monthly check (first weekly review of each month), from live figures.
	let monthly = null;
	if (isMonthlyCheckWeek(week.end)) {
		const b = await budget(supabase);
		monthly = monthlyCheck({
			spentUsd: b.spentUsd,
			capUsd: b.capUsd,
			readable: b.readable,
			lastBackupOk: backup.lastOk,
			google: gc ? { approved: !!gc.approved_at, lastError: gc.last_error } : null
		});
	}
	return {
		today,
		week,
		monthly,
		isSunday: new Date(`${today}T00:00:00Z`).getUTCDay() === 0,
		balance: balance({
			categories: cats.data ?? [],
			doneTasks: (done.data ?? []).filter((t) => Date.parse(String(t.done_at)) >= Date.parse(from) && Date.parse(String(t.done_at)) < Date.parse(to)).map((t) => ({ category_id: t.category_id as string | null })),
			habitTicks: (ticks.data ?? []).map((t) => ({ category_id: catOf(t.habit) as string })).filter((t) => t.category_id),
			timed: (runs.data ?? []).map((r) => ({ category_id: catOf(r.task) ?? catOf(r.habit), minutes: Number(r.minutes) })),
			ratings: ratings.data ?? []
		}),
		review: review.data ?? null,
		checkins: checkins.data ?? [],
		// Batch Q-1: the week so far, from what each day already recorded. Read-only.
		soFar: weekSoFar(week.start, week.end, today, {
			doneDays: doneRows.map((t) => t.day),
			tickDays: (ticks.data ?? []).map((t) => String(t.day)),
			mealDays: (mealDays.data ?? []).map((m) => String(m.day)),
			checkinDays: (checkins.data ?? []).map((c) => String(c.day))
		}),
		health: backup.detail + googleLine + bankLine + banksLine,
		overdueInvoices,
		vitamins,
		duplicates: findDuplicates(open.data ?? [], dis('duplicate')),
		patterns: findHabitPatterns(doneRecent.data ?? [], (habits.data ?? []).map((h) => h.name), dis('habit_pattern')),
		missed: missedWhy
	};
}

export async function saveBalance(supabase: SupabaseClient, weekStartDay: string, ratings: Record<string, unknown>): Promise<Result> {
	if (!DATE.test(weekStartDay)) return no('Week not found.');
	for (const [categoryId, value] of Object.entries(ratings)) {
		const r = rating(value);
		if (!UUID.test(categoryId) || r === null) continue;
		const changed = await supabase.from('balance_ratings').update({ rating: r }).eq('week_start', weekStartDay).eq('category_id', categoryId).select('rating');
		if ((changed.data ?? []).length === 0) {
			const { error } = await supabase.from('balance_ratings').insert({ week_start: weekStartDay, category_id: categoryId, rating: r });
			if (error) return no('Could not save the ratings. Are those your categories?');
		}
	}
	return ok('Balance saved.');
}

export async function finishWeek(supabase: SupabaseClient, weekStartDay: string, f: { weight_kg?: unknown; note?: unknown }): Promise<Result> {
	if (!DATE.test(weekStartDay)) return no('Week not found.');
	const w = String(f.weight_kg ?? '').trim();
	const weight = w ? Number(w) : null;
	if (weight !== null && !(Number.isFinite(weight) && weight >= 20 && weight <= 400)) return no('That weight doesn’t look right (kg).');
	const row = { weight_kg: weight, note: String(f.note ?? '').trim().slice(0, 1000) || null, done_at: new Date().toISOString() };
	const changed = await supabase.from('weekly_reviews').update(row).eq('week_start', weekStartDay).select('week_start');
	if ((changed.data ?? []).length === 0) {
		const { error } = await supabase.from('weekly_reviews').insert({ week_start: weekStartDay, ...row });
		if (error) return no('Could not save the week.');
	}
	return ok('Week reviewed. Nice work.');
}

/** "No thanks" to a suggestion: it won't be suggested again. */
export async function dismissSuggestion(supabase: SupabaseClient, kind: unknown, key: unknown): Promise<Result> {
	if (kind !== 'habit_pattern' && kind !== 'duplicate') return no('Unknown suggestion.');
	const k = String(key ?? '').slice(0, 300);
	if (!k) return no('Unknown suggestion.');
	const { error } = await supabase.from('suggestion_dismissals').insert({ kind, key: k });
	return error && error.code !== '23505' ? no('Could not save that.') : ok('Got it. Won’t suggest that again.');
}

/** "Yes, make it a habit": your OK creates it (never automatic). Daily, morning, its usual category. */
export async function habitFromPattern(supabase: SupabaseClient, title: unknown): Promise<Result> {
	const name = String(title ?? '').trim().slice(0, 60);
	if (!name) return no('Nothing to turn into a habit.');
	const { data } = await supabase.from('tasks').select('category_id').ilike('title', name).not('category_id', 'is', null).limit(1);
	const category_id = data?.[0]?.category_id ?? (await supabase.from('categories').select('id').eq('name', 'Admin').maybeSingle()).data?.id;
	const r = await addHabit(supabase, { name, category_id, routine: 'morning', repeat_kind: 'daily' });
	return r.ok ? ok(`“${name}” is now a daily habit. You can change it on the Habits screen.`) : r;
}
