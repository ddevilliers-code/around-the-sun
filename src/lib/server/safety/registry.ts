// The locked list of agents and the actions each one may take.
// This list is the ONLY source of permissions. It is frozen when the app starts,
// so no agent can add actions, change a risk level or hand powers to another.
//
// Risk levels:
//   read         runs straight away (summarise, suggest). Changes nothing.
//   in_app       runs straight away, logged: changes ONLY the person's own data
//                inside the app and can be undone (e.g. add to the Dump, add a
//                fixed-time event from the voice dump). Approved by Dave, Phase 4.
//   change       needs the user's OK once before it runs.
//   destructive  deleting, disconnecting or money: needs two separate OKs.
// Anything that reaches OUTSIDE the app is 'change' or 'destructive', never 'in_app'.
import type { SupabaseClient } from '@supabase/supabase-js';
import { cleanTitle, planFor, remove, tick, updateTask } from '../tasks.ts';
import { addEvent } from '../plan.ts';
import { isRank } from '../../ranking.ts';
import { UUID } from '../../checks.ts';
import { googleConfig } from '../google/client.ts';
import * as gsync from '../google/sync.ts';
import * as life from '../life-actions.ts';
import * as money from '../money/money.ts';
import * as bank from '../money/bank.ts';

async function needGoogle() {
	const c = await googleConfig();
	if (!c) throw new Error('Google is not set up on the server yet.');
	return c;
}

/**
 * read: runs straight away · in_app: undoable, inside the app only · change: waits for one OK ·
 * destructive: waits for two OKs · standing: a repeating job you approved once; runs only while
 * that approval covers exactly what it touches now (CLAUDE.md §3), checked every time by `standing`.
 */
export type Risk = 'read' | 'in_app' | 'change' | 'destructive' | 'standing';

/** What an action may use: only the person's own database connection (row-level security applies). */
export interface ActionContext {
	supabase: SupabaseClient;
}

/** A short note for the activity log, plus the id of anything created (for Undo). */
export type ActionOutcome = string | { note: string; id?: string };

export interface ActionDef {
	/** The only agent allowed to take this action. */
	agent: string;
	risk: Risk;
	/** Plain-language description shown to the user. */
	describe: string;
	/** For "standing" actions: why it may NOT run right now (null = your approval covers it). */
	standing?: (params: Record<string, unknown>, ctx: ActionContext) => Promise<string | null>;
	/** Does the work. Returns a short note for the activity log. */
	run: (params: Record<string, unknown>, ctx: ActionContext) => Promise<ActionOutcome>;
}

function deepFreeze<T>(obj: T): T {
	for (const value of Object.values(obj as object)) {
		if (value && typeof value === 'object' && !Object.isFrozen(value)) deepFreeze(value);
	}
	return Object.freeze(obj);
}

// Phase 2 has no real agents yet. The two "practice" agents let us prove the
// safety rules work. Their actions do nothing real.
// Phase 4: the dump agent turns a voice dump or pasted text into items. It can
// ONLY add to the person's own Dump or in-app calendar. It has no delete, send,
// email or money actions, so nothing it reads can make it do those.
// Batch M-0 (approved by Dave, 7 Dec 2026): Ask can change things in Food, Habits, the in-app
// calendar and Invoices. Each area has its own agent that can only touch its own area; every
// action is in_app (your own data, undoable, logged) and runs only for a change you ticked
// and confirmed with Apply. None of them reach outside the app or move money.
export const AGENTS = deepFreeze(['practice', 'practice_neighbour', 'dump', 'calendar', 'food', 'habits', 'planner', 'invoices', 'money'] as const);
export type AgentId = (typeof AGENTS)[number];

export const ACTIONS: Readonly<Record<string, Readonly<ActionDef>>> = deepFreeze({
	'practice.say_hello': {
		agent: 'practice',
		risk: 'read',
		describe: 'Say hello (practice, changes nothing)',
		run: async () => 'Said hello. Nothing real was changed.'
	},
	'practice.pretend_change': {
		agent: 'practice',
		risk: 'change',
		describe: 'Pretend to change something (practice, changes nothing)',
		run: async () => 'Pretend change done. Nothing real was changed.'
	},
	'practice.pretend_delete': {
		agent: 'practice',
		risk: 'destructive',
		describe: 'Pretend to delete something (practice, deletes nothing)',
		run: async () => 'Pretend delete done. Nothing real was deleted.'
	},
	'practice_neighbour.say_hello': {
		agent: 'practice_neighbour',
		risk: 'read',
		describe: "The neighbour agent's hello (practice, changes nothing)",
		run: async () => 'Neighbour said hello. Nothing real was changed.'
	},
	// Batch C part 2: the calendar agent syncs with Google Calendar (TEST account until the
	// Gate). It reads only the calendars you approved and writes only into its own
	// "Around the Sun" calendar. It has no access to tasks, email, money or anything else.
	'calendar.list': {
		agent: 'calendar',
		risk: 'read',
		describe: 'Look up which Google calendars you can choose from',
		run: async (_p, { supabase }) => gsync.refreshCalendars(supabase, await needGoogle())
	},
	'calendar.approve': {
		agent: 'calendar',
		risk: 'change',
		describe: 'Start syncing with Google: read events from the calendars you ticked, and write your work blocks and app events into a calendar called “Around the Sun” (made by this app). Nothing else.',
		run: async (p, { supabase }) => gsync.approveSync(supabase, await needGoogle(), p.calendars)
	},
	'calendar.pull': {
		agent: 'calendar',
		risk: 'read',
		describe: 'Copy events in from the Google calendars you approved',
		run: async (_p, { supabase }) => gsync.pull(supabase, await needGoogle())
	},
	'calendar.push': {
		agent: 'calendar',
		risk: 'standing',
		describe: 'Write your work blocks and app events into the “Around the Sun” Google calendar',
		standing: async (_p, { supabase }) => gsync.standingApproval(await gsync.getConnection(supabase)),
		run: async (_p, { supabase }) => gsync.push(supabase, await needGoogle())
	},
	'calendar.disconnect': {
		agent: 'calendar',
		risk: 'destructive',
		describe: 'Disconnect Google Calendar: cancel the app’s access, forget the key and the copied events',
		run: async (_p, { supabase }) => gsync.disconnect(supabase, await needGoogle())
	},
	'dump.add_to_sort': {
		agent: 'dump',
		risk: 'in_app',
		describe: 'Add an item to your Dump (what you said is filled in; guesses are suggestions you confirm)',
		run: async (params, { supabase }) => {
			const title = cleanTitle(params.title);
			if (!title) throw new Error('No title.');
			const source = params.source === 'paste' ? 'paste' : 'voice';
			const guess = Number(params.ai_estimate_minutes);
			// Fields the person said themselves (voice/typed only; apply.ts never sends these for a paste).
			// Each one is checked; the database also refuses a category that isn't the person's own.
			const set = (params.set && typeof params.set === 'object' ? params.set : {}) as Record<string, unknown>;
			const said: Record<string, unknown> = {};
			if (source === 'voice') {
				if (typeof set.category_id === 'string' && UUID.test(set.category_id)) said.category_id = set.category_id;
				if (isRank(set.rank)) said.rank = set.rank;
				if (typeof set.due_date === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(set.due_date)) said.due_date = set.due_date;
				const est = Number(set.estimate_minutes);
				if (Number.isInteger(est) && est >= 1 && est <= 1440) said.estimate_minutes = est;
			}
			const { data, error } = await supabase
				.from('tasks')
				.insert({
					title,
					source,
					...said,
					ai_suggestion: params.ai_suggestion ?? null,
					ai_estimate_minutes: Number.isInteger(guess) && guess >= 1 && guess <= 1440 ? guess : null
				})
				.select('id')
				.single();
			if (error || !data) throw new Error('Could not add it.');
			return { note: `Added “${title}” to To sort.`, id: data.id };
		}
	},
	// Batch G-0 (approved by Dave, 2 Dec 2026): "Change my tasks" by voice. These run only
	// for changes YOU ticked on the review list and confirmed with Apply (that tap is the
	// OK). Your own tasks only (row-level security), all undoable, all logged. Never from
	// a paste: only the voice/typed "Change my tasks" screen calls them.
	'dump.edit_task': {
		agent: 'dump',
		risk: 'in_app',
		describe: 'Change one of your tasks as you asked by voice and confirmed (title, category, rank, due date, time needed, planned day)',
		run: async (params, { supabase }) => {
			const id = String(params.id ?? '');
			if (!UUID.test(id)) throw new Error('Task not found.');
			const set = (params.set && typeof params.set === 'object' ? params.set : {}) as Record<string, unknown>;
			const fields: Parameters<typeof updateTask>[2] = {};
			if (set.title !== undefined) fields.title = set.title;
			if (set.category_id !== undefined) fields.category_id = set.category_id;
			if (set.rank !== undefined) fields.rank = set.rank;
			if (set.due_date !== undefined) fields.due_date = set.due_date ?? '';
			if (set.estimate_minutes !== undefined) fields.estimate_minutes = set.estimate_minutes ?? '';
			if (Object.keys(fields).length) {
				const r = await updateTask(supabase, id, fields);
				if (!r.ok) throw new Error(r.message);
			}
			if (set.planned_for !== undefined) {
				const r = await planFor(supabase, id, typeof set.planned_for === 'string' ? set.planned_for : null);
				if (!r.ok) throw new Error(r.message);
			}
			return { note: `Changed a task (${Object.keys(set).join(', ') || 'nothing'}).`, id };
		}
	},
	'dump.tick_task': {
		agent: 'dump',
		risk: 'in_app',
		describe: 'Mark one of your tasks done, as you said and confirmed (undoable)',
		run: async (params, { supabase }) => {
			const r = await tick(supabase, String(params.id ?? ''));
			if (!r.ok) throw new Error(r.message);
			return { note: 'Marked a task done.', id: String(params.id) };
		}
	},
	'dump.delete_task': {
		agent: 'dump',
		risk: 'in_app',
		describe: 'Delete one of your tasks, as you said and confirmed (it can be brought back)',
		run: async (params, { supabase }) => {
			const r = await remove(supabase, String(params.id ?? ''));
			if (!r.ok) throw new Error(r.message);
			return { note: 'Deleted a task (undoable).', id: String(params.id) };
		}
	},
	'dump.add_event': {
		agent: 'dump',
		risk: 'in_app',
		describe: 'Add a fixed-time item from the voice dump to your in-app calendar (you delete any that are wrong)',
		run: async (params, { supabase }) => {
			const r = await addEvent(supabase, {
				title: params.title,
				category_id: params.category_id,
				day: params.day,
				starts: params.starts,
				ends: params.ends
			});
			if (!r.ok) throw new Error(r.message);
			const { data } = await supabase
				.from('events')
				.select('id')
				.eq('title', String(params.title))
				.eq('day', String(params.day))
				.order('created_at', { ascending: false })
				.limit(1)
				.maybeSingle();
			return { note: `Added event “${params.title}” on ${params.day}.`, id: data?.id };
		}
	},
	// ---- Batch M-0: Ask changes things outside tasks (each confirmed by your Apply) ----
	'food.set_pantry_level': { agent: 'food', risk: 'in_app', describe: 'Set a pantry item to plenty, low or out, as you asked and confirmed (undoable)', run: (p, { supabase }) => life.pantryLevel(supabase, p) },
	'food.add_shopping': { agent: 'food', risk: 'in_app', describe: 'Add something to your shopping list, as you asked and confirmed (undoable)', run: (p, { supabase }) => life.addShoppingItem(supabase, p) },
	'food.tick_shopping': { agent: 'food', risk: 'in_app', describe: 'Tick a shopping list item as bought, as you said and confirmed (undoable)', run: (p, { supabase }) => life.tickShopping(supabase, p) },
	'food.log_meal': { agent: 'food', risk: 'in_app', describe: 'Log a meal, as you said and confirmed (undoable)', run: (p, { supabase }) => life.logMeal(supabase, p) },
	'habits.tick': { agent: 'habits', risk: 'in_app', describe: 'Tick a habit for a day, as you said and confirmed (undoable)', run: (p, { supabase }) => life.tickHabitOn(supabase, p) },
	'habits.untick': { agent: 'habits', risk: 'in_app', describe: 'Untick a habit for a day, as you said and confirmed (undoable)', run: (p, { supabase }) => life.untickHabitOn(supabase, p) },
	'habits.log_workout': { agent: 'habits', risk: 'in_app', describe: 'Log a workout (and tick its linked habit), as you said and confirmed (undoable)', run: (p, { supabase }) => life.logWorkoutFor(supabase, p) },
	'planner.change_event': { agent: 'planner', risk: 'in_app', describe: 'Move or rename one of your in-app calendar events, as you asked and confirmed (undoable; Google Calendar is not touched)', run: (p, { supabase }) => life.changeEvent(supabase, p) },
	'planner.delete_event': { agent: 'planner', risk: 'in_app', describe: 'Delete one of your in-app calendar events, as you asked and confirmed (it can be brought back)', run: (p, { supabase }) => life.deleteEventById(supabase, p) },
	'planner.change_block': { agent: 'planner', risk: 'in_app', describe: 'Move or rename one work block, as you asked and confirmed (undoable)', run: (p, { supabase }) => life.changeBlock(supabase, p) },
	'planner.delete_block': { agent: 'planner', risk: 'in_app', describe: 'Delete one day’s work block, as you asked and confirmed (it can be brought back)', run: (p, { supabase }) => life.deleteBlockById(supabase, p) },
	'invoices.mark_paid': { agent: 'invoices', risk: 'in_app', describe: 'Record that a sent invoice was paid, as you said and confirmed (records only: no money moves; undoable)', run: (p, { supabase }) => life.markInvoicePaid(supabase, p) },
	'invoices.add_payment': { agent: 'invoices', risk: 'in_app', describe: 'Record a part-payment on a sent invoice, as you said and confirmed (records only: no money moves; undoable)', run: (p, { supabase }) => life.addInvoicePayment(supabase, p) },
	// ---- Batch D-1 (Dave's plan v2, 9 Dec 2026): the money agent ----
	// It RECORDS and SORTS your money inside the app. It has NO action that moves money, pays,
	// transfers or buys anything (AUD 0 autonomous spending): tests/money-agent.test.ts checks
	// every action on this list. Reading the bank is read-only (a banks:read key).
	'money.categorise': { agent: 'money', risk: 'in_app', describe: 'Put a transaction in a category (records only: no money moves; undoable)', run: (p, { supabase }) => money.categorise(supabase, p) },
	'money.set_transfer': { agent: 'money', risk: 'in_app', describe: 'Mark a transaction as a transfer between your own accounts, or not (records only; undoable)', run: (p, { supabase }) => money.setTransfer(supabase, p) },
	'money.set_income_type': { agent: 'money', risk: 'in_app', describe: 'Tag income as employee wages, sole trader, social security or other income (records only; undoable)', run: (p, { supabase }) => money.setIncomeType(supabase, p) },
	'money.split': { agent: 'money', risk: 'in_app', describe: 'Split a transaction across categories (records only; undoable)', run: (p, { supabase }) => money.splitTransaction(supabase, p) },
	'money.add_rule': { agent: 'money', risk: 'in_app', describe: 'Save (or change) a category rule, or a “counts as a transfer” rule, and apply it to the transactions it matches (records only; undoable)', run: (p, { supabase }) => money.addRule(supabase, p) },
	'money.edit_rule': { agent: 'money', risk: 'in_app', describe: 'Change a category rule; what it sorted moves with it (records only; undoable)', run: (p, { supabase }) => money.editRule(supabase, p) },
	'money.undo_rule': { agent: 'money', risk: 'in_app', describe: 'Take back a rule and put back what it sorted or marked as a transfer (records only)', run: (p, { supabase }) => money.undoRule(supabase, p) },
	'money.tidy_up': { agent: 'money', risk: 'in_app', describe: 'Run your category rules over everything not sorted by hand (records only)', run: (_p, { supabase }) => money.tidyUp(supabase) },
	'money.merge_category': { agent: 'money', risk: 'in_app', describe: 'Move everything filed under one category into another, after you confirm (records only)', run: (p, { supabase }) => money.moveCategory(supabase, p) },
	'money.import': { agent: 'money', risk: 'in_app', describe: 'Add transactions from a statement file or typed in, skipping any already there (records only)', run: (p, { supabase }) => money.importAction(supabase, p) },
	'money.add_bill': { agent: 'money', risk: 'in_app', describe: 'Add a bill you said yes to (records only: it pays nothing; undoable)', run: (p, { supabase }) => money.addBillAction(supabase, p) },
	// Batch N-0 (Dave, 10 Dec 2026): the budget word dump. You tell the AI about income and costs,
	// it suggests lines, and each one is added only when you press OK. Undo takes back only one line.
	'money.add_budget_line': { agent: 'money', risk: 'in_app', describe: 'Add a budget line you OK’d from the word dump (records only; undoable)', run: (p, { supabase }) => money.addLineAction(supabase, p) },
	'money.undo_budget_line': { agent: 'money', risk: 'in_app', describe: 'Take back a budget line the word dump added (Undo; records only)', run: (p, { supabase }) => money.undoLineAction(supabase, p) },
	'money.refresh_brackets': { agent: 'money', risk: 'in_app', describe: 'Read this year’s tax brackets from the ATO page; they wait for your OK before they’re used', run: (_p, { supabase }) => bank.refreshBrackets(supabase) },
	'money.connect': { agent: 'money', risk: 'change', describe: 'Start reading your bank accounts and transactions once a day (read only: it can’t move money or change anything at the bank)', run: (p, { supabase }) => bank.approveConnection(supabase, p) },
	'money.sync': {
		agent: 'money',
		risk: 'standing',
		describe: 'Read your bank accounts and transactions (the daily read you approved; read only)',
		standing: (p, { supabase }) => bank.standingApproval(supabase, p),
		run: (_p, { supabase }) => bank.syncAction(supabase, process.env)
	},
	'money.disconnect': { agent: 'money', risk: 'destructive', describe: 'Disconnect the bank feed: stop reading and forget which bank accounts are linked (transactions already here stay)', run: (_p, { supabase }) => bank.disconnect(supabase) }
});

/** Looks up an action. Only the action's own listed names count (no tricks like "toString"). */
export function findAction(name: string): Readonly<ActionDef> | null {
	return Object.hasOwn(ACTIONS, name) ? ACTIONS[name] : null;
}

/** How many separate OKs an action needs before it may run. */
export function confirmationsNeeded(risk: Risk): 0 | 1 | 2 {
	return risk === 'read' || risk === 'in_app' || risk === 'standing' ? 0 : risk === 'change' ? 1 : 2;
}
