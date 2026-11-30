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
import { cleanTitle } from '../tasks.ts';
import { addEvent } from '../plan.ts';
import { isRank } from '../../ranking.ts';

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export type Risk = 'read' | 'in_app' | 'change' | 'destructive';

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
export const AGENTS = deepFreeze(['practice', 'practice_neighbour', 'dump'] as const);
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
	}
});

/** Looks up an action. Only the action's own listed names count (no tricks like "toString"). */
export function findAction(name: string): Readonly<ActionDef> | null {
	return Object.hasOwn(ACTIONS, name) ? ACTIONS[name] : null;
}

/** How many separate OKs an action needs before it may run. */
export function confirmationsNeeded(risk: Risk): 0 | 1 | 2 {
	return risk === 'read' || risk === 'in_app' ? 0 : risk === 'change' ? 1 : 2;
}
