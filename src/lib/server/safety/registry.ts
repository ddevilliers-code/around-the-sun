// The locked list of agents and the actions each one may take.
// This list is the ONLY source of permissions. It is frozen when the app starts,
// so no agent can add actions, change a risk level or hand powers to another.
//
// Risk levels:
//   read         runs straight away (summarise, suggest). Changes nothing.
//   change       needs the user's OK once before it runs.
//   destructive  deleting, disconnecting or money: needs two separate OKs.

export type Risk = 'read' | 'change' | 'destructive';

export interface ActionDef {
	/** The only agent allowed to take this action. */
	agent: string;
	risk: Risk;
	/** Plain-language description shown to the user. */
	describe: string;
	/** Does the work. Returns a short note for the activity log. */
	run: (params: Record<string, unknown>) => Promise<string>;
}

function deepFreeze<T>(obj: T): T {
	for (const value of Object.values(obj as object)) {
		if (value && typeof value === 'object' && !Object.isFrozen(value)) deepFreeze(value);
	}
	return Object.freeze(obj);
}

// Phase 2 has no real agents yet. The two "practice" agents let us prove the
// safety rules work. Their actions do nothing real.
export const AGENTS = deepFreeze(['practice', 'practice_neighbour'] as const);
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
	}
});

/** Looks up an action. Only the action's own listed names count (no tricks like "toString"). */
export function findAction(name: string): Readonly<ActionDef> | null {
	return Object.hasOwn(ACTIONS, name) ? ACTIONS[name] : null;
}

/** How many separate OKs an action needs before it may run. */
export function confirmationsNeeded(risk: Risk): 0 | 1 | 2 {
	return risk === 'read' ? 0 : risk === 'change' ? 1 : 2;
}
