// The Plan screen and nightly review: events, awake hours, leftovers, confirm.
// The person's own manual edits; row-level security limits them to their own rows.
import type { SupabaseClient } from '@supabase/supabase-js';
import { addDays } from '../recurrence.ts';
import { cleanTitle, todayFor, type TaskResult } from './tasks.ts';

import type { Tracker } from './load.ts';
const ok = (message: string, undo?: { kind: 'event'; id: string }): TaskResult => ({ ok: true, message, undo });
const no = (message: string): TaskResult => ({ ok: false, message });
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const DATE = /^\d{4}-\d{2}-\d{2}$/;
const TIME = /^([01]\d|2[0-3]):[0-5]\d(:[0-5]\d)?$/;

export interface EventRow {
	id: string;
	title: string;
	category_id: string;
	day: string;
	starts: string;
	ends: string;
}
export const EVENT_COLUMNS = 'id, title, category_id, day, starts, ends';

/** Today and tomorrow for this person. */
export async function todayAndTomorrow(supabase: SupabaseClient) {
	const today = await todayFor(supabase);
	return { today, tomorrow: addDays(today, 1) };
}

// ---- awake hours ---------------------------------------------------------------

export interface DayInfo {
	wake: string;
	sleep: string;
	/** True when this day's hours were changed from the usual. */
	changed: boolean;
	usualWake: string;
	usualSleep: string;
	confirmedAt: string | null;
}

export async function dayInfo(supabase: SupabaseClient, day: string): Promise<DayInfo> {
	const [profile, plan] = await Promise.all([
		supabase.from('profiles').select('usual_wake, usual_sleep').maybeSingle(),
		supabase.from('day_plans').select('wake, sleep, confirmed_at').eq('day', day).maybeSingle()
	]);
	const usualWake = (profile.data?.usual_wake ?? '07:00').slice(0, 5);
	const usualSleep = (profile.data?.usual_sleep ?? '22:00').slice(0, 5);
	const changed = !!plan.data?.wake;
	return {
		wake: changed ? plan.data!.wake.slice(0, 5) : usualWake,
		sleep: changed ? plan.data!.sleep.slice(0, 5) : usualSleep,
		changed,
		usualWake,
		usualSleep,
		confirmedAt: plan.data?.confirmed_at ?? null
	};
}

/** Saves a day_plans field set: change it if the row exists, otherwise add it. */
async function saveDayPlan(supabase: SupabaseClient, day: string, fields: Record<string, unknown>) {
	const changed = await supabase.from('day_plans').update(fields).eq('day', day).select('day');
	if (changed.error) return changed.error;
	if ((changed.data ?? []).length === 1) return null;
	const added = await supabase.from('day_plans').insert({ day, ...fields });
	return added.error;
}

/** Changes one day's awake hours, or (makeUsual) your usual hours for every day. */
export async function setAwake(
	supabase: SupabaseClient,
	day: string,
	wake: unknown,
	sleep: unknown,
	makeUsual: boolean
): Promise<TaskResult> {
	const w = String(wake ?? '');
	const s = String(sleep ?? '');
	if (!DATE.test(day) || !TIME.test(w) || !TIME.test(s)) return no('Those times don’t look right.');
	if (s <= w) return no('Bedtime must be after waking time.');

	if (makeUsual) {
		const { data } = await supabase.from('profiles').update({ usual_wake: w, usual_sleep: s }).not('id', 'is', null).select('id');
		if (!data || data.length !== 1) return no('Could not save your usual hours.');
		// This day now simply follows the usual hours.
		await saveDayPlan(supabase, day, { wake: null, sleep: null });
		return ok(`Your usual awake hours are now ${w}–${s}.`);
	}
	const error = await saveDayPlan(supabase, day, { wake: w, sleep: s });
	return error ? no('Could not save that.') : ok(`Awake ${w}–${s} for this day.`);
}

export async function resetAwake(supabase: SupabaseClient, day: string): Promise<TaskResult> {
	if (!DATE.test(day)) return no('Could not reset that.');
	const error = await saveDayPlan(supabase, day, { wake: null, sleep: null });
	return error ? no('Could not reset that.') : ok('Back to your usual hours.');
}

/** Nightly review, last step: "tomorrow is planned". Only tomorrow (or today) can be confirmed. */
export async function confirmDay(supabase: SupabaseClient, day: string): Promise<TaskResult> {
	const { today, tomorrow } = await todayAndTomorrow(supabase);
	if (day !== today && day !== tomorrow) return no('Only today or tomorrow can be confirmed.');
	const existing = await supabase.from('day_plans').select('confirmed_at').eq('day', day).maybeSingle();
	if (existing.data?.confirmed_at) return ok('Already confirmed.');
	const error = await saveDayPlan(supabase, day, { confirmed_at: new Date().toISOString() });
	return error ? no('Could not confirm.') : ok('Day confirmed. Sleep well.');
}

// ---- events ----------------------------------------------------------------------

interface EventFields {
	title?: unknown;
	category_id?: unknown;
	day?: unknown;
	starts?: unknown;
	ends?: unknown;
}

function cleanEvent(f: EventFields): { error: string } | { values: Record<string, string> } {
	const title = cleanTitle(f.title);
	if (!title || title.length > 120) return { error: 'An event needs a title (up to 120 characters).' };
	const category_id = String(f.category_id ?? '');
	if (!UUID.test(category_id)) return { error: 'Pick a category.' };
	const day = String(f.day ?? '');
	if (!DATE.test(day)) return { error: 'Pick a date.' };
	const starts = String(f.starts ?? '');
	const ends = String(f.ends ?? '');
	if (!TIME.test(starts) || !TIME.test(ends)) return { error: 'Pick a start and end time.' };
	if (ends <= starts) return { error: 'The end has to be after the start.' };
	return { values: { title, category_id, day, starts, ends } };
}

export async function addEvent(supabase: SupabaseClient, f: EventFields): Promise<TaskResult> {
	const clean = cleanEvent(f);
	if ('error' in clean) return no(clean.error);
	const { error } = await supabase.from('events').insert(clean.values);
	return error ? no('Could not add it. Is that one of your categories?') : ok(`Added “${clean.values.title}”.`);
}

export async function updateEvent(supabase: SupabaseClient, id: string, f: EventFields): Promise<TaskResult> {
	if (!UUID.test(id)) return no('Event not found.');
	const clean = cleanEvent(f);
	if ('error' in clean) return no(clean.error);
	const { data, error } = await supabase.from('events').update(clean.values).eq('id', id).is('deleted_at', null).select('id');
	if (error) return no('Could not save. Is that one of your categories?');
	return (data ?? []).length === 1 ? ok('Saved.') : no('Event not found.');
}

export async function removeEvent(supabase: SupabaseClient, id: string): Promise<TaskResult> {
	if (!UUID.test(id)) return no('Event not found.');
	const { data } = await supabase
		.from('events')
		.update({ deleted_at: new Date().toISOString() })
		.eq('id', id)
		.is('deleted_at', null)
		.select('id');
	return (data ?? []).length === 1 ? ok('Event deleted.', { kind: 'event', id }) : no('Event not found.');
}

export async function undoRemoveEvent(supabase: SupabaseClient, id: string): Promise<TaskResult> {
	if (!UUID.test(id)) return no('Could not undo.');
	const { data } = await supabase.from('events').update({ deleted_at: null }).eq('id', id).select('id');
	return (data ?? []).length === 1 ? ok('Event brought back.') : no('Could not undo.');
}

export async function eventsOn(supabase: SupabaseClient, day: string, track?: Tracker): Promise<EventRow[]> {
	const { data, error } = await supabase
		.from('events')
		.select(EVENT_COLUMNS)
		.eq('day', day)
		.is('deleted_at', null)
		.order('starts')
		.returns<EventRow[]>();
	if (track) return track.rows({ data, error }, 'events');
	return data ?? [];
}
