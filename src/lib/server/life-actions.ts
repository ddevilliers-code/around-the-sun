// Batch M-0: the changes Ask can make outside tasks, one small function each. They run only
// through the safety gate (registry.ts: the food, habits, planner and invoices agents), only
// for a change you ticked and confirmed with Apply, on your own rows (row-level security),
// and each one can be undone (Undo all → undoLife). Every input is checked again here:
// nothing is trusted just because it came back from the review list.
import type { SupabaseClient } from '@supabase/supabase-js';
import { isMealSlot, isPantryLevel } from '../food.ts';
import { isWorkoutType } from '../workouts.ts';
import { UUID, isIsoDate } from '../checks.ts';
import { addDays } from '../recurrence.ts';
import { todayFor } from './tasks.ts';
import { removeEvent, undoRemoveEvent, updateEvent } from './plan.ts';
import { deleteBlock } from './work.ts';
import { saveMeal, setBought, setPantryLevel } from './food.ts';
import { addPayment, removePayment, setStatus } from './invoices.ts';
import { BACK_DAYS } from './ai/life-editor.ts';

const TIME = /^([01]\d|2[0-3]):[0-5]\d$/;

/** A FormData from plain values (the existing screen functions read forms). */
export function formOf(values: Record<string, string | number | null | undefined>): FormData {
	const f = new FormData();
	for (const [k, v] of Object.entries(values)) if (v !== null && v !== undefined) f.set(k, String(v));
	return f;
}

const id = (v: unknown) => {
	const s = String(v ?? '');
	if (!UUID.test(s)) throw new Error('Not found.');
	return s;
};

/** A day from the last BACK_DAYS days up to today. */
async function pastDay(db: SupabaseClient, v: unknown): Promise<string> {
	const today = await todayFor(db);
	const d = String(v ?? '') || today;
	if (!isIsoDate(d) || d > today || d < addDays(today, -BACK_DAYS)) throw new Error('Pick a day from the last month, up to today.');
	return d;
}

const must = (r: { ok: boolean; message?: string }) => {
	if (!r.ok) throw new Error(r.message || 'Could not do that.');
};

// ---- food -------------------------------------------------------------------------

export async function pantryLevel(db: SupabaseClient, p: Record<string, unknown>) {
	if (!isPantryLevel(p.level)) throw new Error('Pick plenty, low or out.');
	must(await setPantryLevel(db, formOf({ id: id(p.id), level: String(p.level) })));
	return { note: `Pantry item set to ${p.level}.`, id: String(p.id) };
}

export async function addShoppingItem(db: SupabaseClient, p: Record<string, unknown>) {
	const name = String(p.name ?? '').trim().replace(/\s+/g, ' ').slice(0, 80);
	if (!name) throw new Error('What to buy?');
	const { data, error } = await db.from('shopping_items').insert({ name, aisle: 'other' }).select('id').single();
	if (error?.code === '23505') throw new Error(`${name} is already on the list.`);
	if (error || !data) throw new Error('Could not add that.');
	return { note: `Added “${name}” to the shopping list.`, id: data.id as string };
}

export async function tickShopping(db: SupabaseClient, p: Record<string, unknown>) {
	must(await setBought(db, formOf({ id: id(p.id), bought: 'true' })));
	return { note: 'Ticked a shopping item as bought.', id: String(p.id) };
}

export async function logMeal(db: SupabaseClient, p: Record<string, unknown>) {
	const day = await pastDay(db, p.day);
	if (!isMealSlot(p.slot)) throw new Error('Pick breakfast, lunch or dinner.');
	must(await saveMeal(db, formOf({ day, slot: String(p.slot), score: Number(p.score), note: String(p.note ?? '') })));
	return { note: `Logged ${p.slot} for ${day}.` };
}

// ---- habits and workouts ------------------------------------------------------------

export async function tickHabitOn(db: SupabaseClient, p: Record<string, unknown>) {
	const habit = id(p.id);
	const day = await pastDay(db, p.day);
	const { error } = await db.from('habit_ticks').insert({ habit_id: habit, day, rating: 3 });
	if (error && error.code !== '23505') throw new Error('Could not tick that habit.');
	return { note: `Ticked a habit for ${day}.`, id: habit };
}

export async function untickHabitOn(db: SupabaseClient, p: Record<string, unknown>) {
	const habit = id(p.id);
	const day = await pastDay(db, p.day);
	const { error } = await db.from('habit_ticks').delete().eq('habit_id', habit).eq('day', day);
	if (error) throw new Error('Could not untick that habit.');
	return { note: `Unticked a habit for ${day}.`, id: habit };
}

/** Logs a workout; like the Habits screen, its linked habit is ticked for the day too. */
export async function logWorkoutFor(db: SupabaseClient, p: Record<string, unknown>) {
	const day = await pastDay(db, p.day);
	if (!isWorkoutType(p.type)) throw new Error('Pick a workout type.');
	const minutes = p.minutes === null || p.minutes === undefined || p.minutes === '' ? null : Number(p.minutes);
	if (minutes !== null && (!Number.isInteger(minutes) || minutes < 1 || minutes > 600)) throw new Error('Minutes should be 1 to 600.');
	const { data, error } = await db.from('workouts').insert({ day, type: p.type, minutes, note: String(p.note ?? '').slice(0, 300) }).select('id').single();
	if (error || !data) throw new Error('Could not save the workout.');
	const { data: target } = await db.from('workout_targets').select('habit_id').eq('type', p.type).maybeSingle();
	if (target?.habit_id) await db.from('habit_ticks').insert({ habit_id: target.habit_id, day, rating: 3 });
	return { note: `Logged a ${p.type} workout for ${day}.`, id: data.id as string };
}

// ---- in-app calendar: events and work blocks -----------------------------------------

async function eventNow(db: SupabaseClient, eventId: string) {
	const { data } = await db.from('events').select('id, title, category_id, day, starts, ends').eq('id', eventId).is('deleted_at', null).maybeSingle();
	if (!data) throw new Error('Event not found.');
	return data as { id: string; title: string; category_id: string; day: string; starts: string; ends: string };
}

export async function changeEvent(db: SupabaseClient, p: Record<string, unknown>) {
	const e = await eventNow(db, id(p.id));
	const next = {
		title: p.title !== undefined ? p.title : e.title,
		category_id: e.category_id,
		day: p.day !== undefined ? p.day : e.day,
		starts: p.starts !== undefined ? p.starts : e.starts.slice(0, 5),
		ends: p.ends !== undefined ? p.ends : e.ends.slice(0, 5)
	};
	must(await updateEvent(db, e.id, next));
	return { note: `Changed event “${e.title}”.`, id: e.id };
}

export async function deleteEventById(db: SupabaseClient, p: Record<string, unknown>) {
	must(await removeEvent(db, id(p.id)));
	return { note: 'Deleted an event (undoable).', id: String(p.id) };
}

export async function changeBlock(db: SupabaseClient, p: Record<string, unknown>) {
	const blockId = id(p.id);
	const { data: b } = await db.from('work_blocks').select('id, title, day, starts, ends').eq('id', blockId).is('deleted_at', null).maybeSingle();
	if (!b) throw new Error('Block not found.');
	const set: Record<string, unknown> = {};
	if (p.title !== undefined) {
		const title = String(p.title).trim().replace(/\s+/g, ' ');
		if (!title || title.length > 60) throw new Error('Keep the title under 60 characters.');
		set.title = title;
	}
	if (p.day !== undefined) {
		if (!isIsoDate(String(p.day))) throw new Error('Which day?');
		set.day = p.day;
	}
	if (p.starts !== undefined && p.starts !== null) {
		if (!b.starts || !TIME.test(String(p.starts)) || !TIME.test(String(p.ends)) || String(p.ends) <= String(p.starts)) throw new Error('Pick a start and end time.');
		set.starts = p.starts;
		set.ends = p.ends;
	}
	if (!Object.keys(set).length) throw new Error('Nothing to change.');
	const { data, error } = await db.from('work_blocks').update(set).eq('id', blockId).is('deleted_at', null).select('id');
	if (error || (data ?? []).length !== 1) throw new Error('Could not change that block.');
	if (set.day && set.day !== b.day) await db.from('tasks').update({ block_id: null }).eq('block_id', blockId);
	return { note: `Changed work block “${b.title}”.`, id: blockId };
}

export async function deleteBlockById(db: SupabaseClient, p: Record<string, unknown>) {
	must(await deleteBlock(db, id(p.id), 'one'));
	return { note: 'Deleted a work block (undoable).', id: String(p.id) };
}

// ---- invoices (records only: the app never moves money) --------------------------------

export async function markInvoicePaid(db: SupabaseClient, p: Record<string, unknown>) {
	const inv = id(p.id);
	const day = await pastDay(db, p.day);
	const { data } = await db.from('invoices').select('status').eq('id', inv).maybeSingle();
	if (data?.status !== 'sent') throw new Error('Only a sent invoice can be marked paid.');
	must(await setStatus(db, formOf({ id: inv, status: 'paid', paid_on: day })));
	return { note: `Marked an invoice paid (${day}).`, id: inv };
}

export async function addInvoicePayment(db: SupabaseClient, p: Record<string, unknown>) {
	const inv = id(p.id);
	const day = await pastDay(db, p.day);
	const cents = Number(p.amount_cents);
	if (!Number.isInteger(cents) || cents < 1) throw new Error('How much arrived?');
	must(await addPayment(db, formOf({ id: inv, amount: (cents / 100).toFixed(2), paid_on: day, note: 'Recorded from Ask' })));
	const { data } = await db.from('invoice_payments').select('id').eq('invoice_id', inv).order('created_at', { ascending: false }).limit(1).maybeSingle();
	return { note: `Recorded a part-payment of $${(cents / 100).toFixed(2)}.`, id: (data?.id as string | undefined) ?? inv };
}

export { undoRemoveEvent, removePayment };
