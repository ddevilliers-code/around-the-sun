// Batch M-0: Apply and Undo all for Ask's changes outside tasks (life-editor.ts).
// Apply runs ONLY the changes you ticked, each through the safety gate as its own area's
// agent (food, habits, planner, invoices: kill switch, the locked permission list, the
// activity log). Before each one it notes how things were, so Undo all can put them back.
// Undo all is your own click, so (like every Undo button) it goes straight to your own rows.
import type { SupabaseClient } from '@supabase/supabase-js';
import { createGate } from '../safety/gate.ts';
import type { AgentId } from '../safety/registry.ts';
import { UUID } from '../../checks.ts';
import { isLifeKind, type LifeKind } from './life-editor.ts';
import { formOf, changeEvent, removePayment, undoRemoveEvent } from '../life-actions.ts';
import { setBought, setPantryLevel } from '../food.ts';

const ACTION: Record<LifeKind, { agent: AgentId; action: string }> = {
	pantry_level: { agent: 'food', action: 'food.set_pantry_level' },
	shopping_add: { agent: 'food', action: 'food.add_shopping' },
	shopping_bought: { agent: 'food', action: 'food.tick_shopping' },
	meal_log: { agent: 'food', action: 'food.log_meal' },
	habit_tick: { agent: 'habits', action: 'habits.tick' },
	habit_untick: { agent: 'habits', action: 'habits.untick' },
	workout_log: { agent: 'habits', action: 'habits.log_workout' },
	event_move: { agent: 'planner', action: 'planner.change_event' },
	event_rename: { agent: 'planner', action: 'planner.change_event' },
	event_delete: { agent: 'planner', action: 'planner.delete_event' },
	block_move: { agent: 'planner', action: 'planner.change_block' },
	block_rename: { agent: 'planner', action: 'planner.change_block' },
	block_delete: { agent: 'planner', action: 'planner.delete_block' },
	invoice_paid: { agent: 'invoices', action: 'invoices.mark_paid' },
	invoice_payment: { agent: 'invoices', action: 'invoices.add_payment' }
};

/** Only these fields may travel with a ticked change. */
const PARAM_KEYS = ['level', 'name', 'day', 'slot', 'score', 'note', 'type', 'minutes', 'starts', 'ends', 'title', 'amount_cents'] as const;

export interface TickedLife {
	kind: LifeKind;
	id: string | null;
	params: Record<string, string | number | null>;
}

type Before = Record<string, string | number | null>;
export interface LifeUndo {
	kind: LifeKind;
	id: string | null;
	/** What Apply made (a shopping item, a workout, a payment), to take away again. */
	created: string | null;
	before: Before;
}

function list(raw: unknown): unknown[] {
	try {
		const l = typeof raw === 'string' ? JSON.parse(raw) : raw;
		return Array.isArray(l) ? l.slice(0, 40) : [];
	} catch {
		return [];
	}
}

const plain = (v: unknown): string | number | null => (typeof v === 'string' ? v.slice(0, 300) : typeof v === 'number' && Number.isFinite(v) ? v : null);

function cleanRecord(src: unknown, keys: readonly string[]): Before {
	const out: Before = {};
	const o = (src && typeof src === 'object' ? src : {}) as Record<string, unknown>;
	for (const k of keys) if (k in o) out[k] = plain(o[k]);
	return out;
}

/** Reads the ticked changes sent back from the review list. Anything in the wrong shape is dropped. */
export function readTickedLife(raw: unknown): TickedLife[] {
	const out: TickedLife[] = [];
	for (const e of list(raw)) {
		if (!e || typeof e !== 'object') continue;
		const r = e as Record<string, unknown>;
		if (!isLifeKind(r.kind)) continue;
		const id = typeof r.id === 'string' && UUID.test(r.id) ? r.id : null;
		const adds = r.kind === 'shopping_add' || r.kind === 'meal_log' || r.kind === 'workout_log';
		if (!adds && !id) continue;
		out.push({ kind: r.kind, id, params: cleanRecord(r.params, PARAM_KEYS) });
	}
	return out;
}

/** How things are before a change, for Undo all. */
async function noteBefore(db: SupabaseClient, c: TickedLife): Promise<Before | null> {
	const one = async (table: string, cols: string, eq: Record<string, string>) => {
		let q = db.from(table).select(cols);
		for (const [k, v] of Object.entries(eq)) q = q.eq(k, v);
		const { data, error } = await q.maybeSingle();
		if (error) return undefined;
		return (data as unknown as Before | null) ?? null;
	};
	switch (c.kind) {
		case 'pantry_level':
			return (await one('pantry_items', 'level', { id: c.id! })) ?? null;
		case 'shopping_bought': {
			const s = await one('shopping_items', 'pantry_item_id', { id: c.id! });
			if (!s) return null;
			const pantry = s.pantry_item_id ? await one('pantry_items', 'level', { id: String(s.pantry_item_id) }) : null;
			return { pantry_item_id: s.pantry_item_id ?? null, level: pantry?.level ?? null };
		}
		case 'meal_log': {
			const m = await one('meals', 'score, note', { day: String(c.params.day), slot: String(c.params.slot) });
			return m === undefined ? null : { existed: m ? 1 : 0, score: m?.score ?? null, note: m?.note ?? null, day: String(c.params.day), slot: String(c.params.slot) };
		}
		case 'habit_tick':
		case 'habit_untick': {
			const t = await one('habit_ticks', 'rating', { habit_id: c.id!, day: String(c.params.day) });
			if (t === undefined) return null;
			// Unticking something that isn't ticked changes nothing.
			if (c.kind === 'habit_untick' && !t) return null;
			return { rating: t?.rating ?? null, day: String(c.params.day) };
		}
		case 'workout_log': {
			const target = await one('workout_targets', 'habit_id', { type: String(c.params.type) });
			const habit = target?.habit_id ? String(target.habit_id) : null;
			const tick = habit ? await one('habit_ticks', 'rating', { habit_id: habit, day: String(c.params.day) }) : null;
			return { habit_id: habit, ticked: tick ? 1 : 0, day: String(c.params.day) };
		}
		case 'event_move':
		case 'event_rename':
			return (await one('events', 'title, day, starts, ends', { id: c.id! })) ?? null;
		case 'block_move':
		case 'block_rename':
			return (await one('work_blocks', 'title, day, starts, ends', { id: c.id! })) ?? null;
		case 'invoice_paid':
			return (await one('invoices', 'status, paid_on', { id: c.id! })) ?? null;
		default:
			return {};
	}
}

/** What each ticked change asks its action to do. */
function paramsFor(c: TickedLife): Record<string, unknown> {
	const p = c.params;
	switch (c.kind) {
		case 'event_rename':
		case 'block_rename':
			return { id: c.id, title: p.title };
		case 'event_move':
		case 'block_move':
			return p.starts ? { id: c.id, day: p.day, starts: p.starts, ends: p.ends } : { id: c.id, day: p.day };
		default:
			return { id: c.id, ...p };
	}
}

export async function applyLife(db: SupabaseClient, ticked: TickedLife[]) {
	const undo: LifeUndo[] = [];
	const problems: string[] = [];
	let changed = 0;
	for (const c of ticked) {
		const before = await noteBefore(db, c);
		if (before === null) {
			problems.push('Something was already changed, gone or not yours, so it was skipped.');
			continue;
		}
		const { agent, action } = ACTION[c.kind];
		const r = await createGate(db, agent).run(action, paramsFor(c));
		if (r.status !== 'done') {
			problems.push(r.status === 'blocked' || r.status === 'failed' ? r.reason : 'Not changed.');
			continue;
		}
		changed++;
		const created = c.kind === 'shopping_add' || c.kind === 'workout_log' || c.kind === 'invoice_payment' ? (r.id ?? null) : null;
		undo.push({ kind: c.kind, id: c.id, created, before });
	}
	return { changed, failed: ticked.length - changed, problems: [...new Set(problems)], undo };
}

export const lifeMessage = (r: { changed: number; failed: number; problems: string[] }) =>
	`${r.changed} change${r.changed === 1 ? '' : 's'} made.${r.failed ? ` ${r.failed} not made: ${r.problems.join(' ')}` : ''}`;

/** Reads the Undo all list sent back from the page. */
export function readLifeUndo(raw: unknown): LifeUndo[] {
	return list(raw).flatMap((u) => {
		if (!u || typeof u !== 'object') return [];
		const r = u as Record<string, unknown>;
		if (!isLifeKind(r.kind)) return [];
		const id = typeof r.id === 'string' && UUID.test(r.id) ? r.id : null;
		const created = typeof r.created === 'string' && UUID.test(r.created) ? r.created : null;
		const before = cleanRecord(r.before, ['level', 'pantry_item_id', 'existed', 'score', 'note', 'rating', 'habit_id', 'ticked', 'day', 'slot', 'title', 'starts', 'ends', 'status', 'paid_on']);
		return [{ kind: r.kind, id, created, before }];
	});
}

/** Undo all, newest change first. */
export async function undoLife(db: SupabaseClient, items: LifeUndo[]) {
	let undone = 0;
	for (const u of [...items].reverse()) {
		const b = u.before;
		let ok = true;
		try {
			switch (u.kind) {
				case 'pantry_level':
					ok = !!u.id && typeof b.level === 'string' && (await setPantryLevel(db, formOf({ id: u.id, level: b.level }))).ok;
					break;
				case 'shopping_add':
					ok = !!u.created && !(await db.from('shopping_items').delete().eq('id', u.created)).error;
					break;
				case 'shopping_bought':
					ok = !!u.id && (await setBought(db, formOf({ id: u.id, bought: 'false' }))).ok;
					if (ok && typeof b.pantry_item_id === 'string' && UUID.test(b.pantry_item_id) && typeof b.level === 'string') {
						await db.from('pantry_items').update({ level: b.level }).eq('id', b.pantry_item_id);
					}
					break;
				case 'meal_log': {
					const day = String(b.day ?? '');
					const slot = String(b.slot ?? '');
					const meal = db.from('meals');
					ok = b.existed
						? !(await meal.update({ score: b.score, note: b.note ?? '' }).eq('day', day).eq('slot', slot)).error
						: !(await meal.delete().eq('day', day).eq('slot', slot)).error;
					break;
				}
				case 'habit_tick':
					if (b.rating === null) ok = !!u.id && !(await db.from('habit_ticks').delete().eq('habit_id', u.id).eq('day', String(b.day))).error;
					else ok = !!u.id && !(await db.from('habit_ticks').update({ rating: b.rating }).eq('habit_id', u.id).eq('day', String(b.day))).error;
					break;
				case 'habit_untick':
					ok = !!u.id && b.rating !== null && !(await db.from('habit_ticks').insert({ habit_id: u.id, day: String(b.day), rating: Number(b.rating) })).error;
					break;
				case 'workout_log':
					ok = !!u.created && !(await db.from('workouts').delete().eq('id', u.created)).error;
					if (ok && !b.ticked && typeof b.habit_id === 'string' && UUID.test(b.habit_id)) await db.from('habit_ticks').delete().eq('habit_id', b.habit_id).eq('day', String(b.day));
					break;
				case 'event_move':
				case 'event_rename':
					ok = !!u.id && (await changeEvent(db, { id: u.id, title: b.title, day: b.day, starts: String(b.starts ?? '').slice(0, 5), ends: String(b.ends ?? '').slice(0, 5) }).then(() => true).catch(() => false));
					break;
				case 'event_delete':
					ok = !!u.id && (await undoRemoveEvent(db, u.id)).ok;
					break;
				case 'block_move':
				case 'block_rename':
					ok = !!u.id && !(await db.from('work_blocks').update({ title: b.title, day: b.day, starts: b.starts, ends: b.ends }).eq('id', u.id)).error;
					break;
				case 'block_delete':
					ok = !!u.id && !(await db.from('work_blocks').update({ deleted_at: null }).eq('id', u.id)).error;
					break;
				case 'invoice_paid':
					ok = !!u.id && !(await db.from('invoices').update({ status: b.status ?? 'sent', paid_on: b.paid_on ?? null }).eq('id', u.id).eq('status', 'paid')).error;
					break;
				case 'invoice_payment':
					ok = !!u.id && !!u.created && (await removePayment(db, formOf({ id: u.id, payment: u.created }))).ok;
					break;
			}
		} catch {
			ok = false;
		}
		if (ok) undone++;
	}
	return { undone, failed: items.length - undone };
}
